// ─────────────────────────────────────────────────────────────
// src/lib/llm.ts
// THE CRITICAL FILE — centralized LLM client for all agents.
//
// All agent LLM calls MUST flow through this module.
// Handles: model selection, PII scrubbing, cost tracking,
// throttling, content policy, compliance logging,
// retry/backoff, RAG, and streaming.
// ─────────────────────────────────────────────────────────────

import { AzureOpenAI } from '@azure/openai';
import { v4 as uuidv4 } from 'uuid';
import { getConfig } from '../config';
import {
  ModelTier,
  ModelConfig,
  selectModel,
  calculateActualCost,
  getModelConfigs,
} from '../config/models';
import { AgentType } from '../types/agent';
import { sanitize } from './pii-sanitizer';
import { recordUsage, checkThrottle } from './usage-tracker';
import { logAgentAction, scanForComplianceIssues, persistComplianceFlags } from './compliance-logger';
import { getCosmosService } from './cosmos';
import logger from './logger';

// ── Types ─────────────────────────────────────────────────────

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMCallParams {
  messages: LLMMessage[];
  agentType: AgentType;
  repId: string;
  firmId: string;
  sessionId: string;
  clientId?: string;
  tier?: ModelTier;
  maxTokens?: number;
  temperature?: number;
  action?: string;
  stream?: boolean;
  documentIds?: string[];
}

export interface LLMCallResult {
  content: string;
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCost: number;
  sessionId: string;
  actionId: string;
  contentPolicyTriggered: boolean;
  approvalRequestId?: string;
  complianceFlagIds: string[];
  wasDownshifted: boolean;
}

export interface StreamCallResult {
  stream: AsyncIterable<string>;
  metadata: Promise<Omit<LLMCallResult, 'content'>>;
}

// Content policy: these patterns in OUTPUT trigger approval requirement
const OUTPUT_POLICY_PATTERNS = [
  /\b(buy|sell|purchase|short)\s+(these?\s+)?(shares?|stocks?|positions?|etf|fund)\b/i,
  /\byou\s+should\s+(invest|buy|sell|allocate|move)\b/i,
  /\bi\s+recommend\s+(buying|selling|investing|purchasing)\b/i,
  /guaranteed?\s+(return|profit|yield|income)/i,
  /no[\s-]risk\s+(investment|option|opportunity)/i,
];

function assessOutputPolicy(text: string): { triggered: boolean; matchedPattern?: string } {
  for (const pattern of OUTPUT_POLICY_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(text)) {
      return { triggered: true, matchedPattern: pattern.source };
    }
    pattern.lastIndex = 0;
  }
  return { triggered: false };
}

// ── Retry Logic ───────────────────────────────────────────────

async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 500,
): Promise<T> {
  let lastError: Error = new Error('Unknown error');
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error(String(err));

      // Don't retry client-side errors (4xx)
      const statusCode = (err as { status?: number })?.status;
      if (statusCode && statusCode >= 400 && statusCode < 500 && statusCode !== 429) {
        throw lastError;
      }

      if (attempt === maxAttempts) break;

      const delay = baseDelayMs * Math.pow(2, attempt - 1) + Math.random() * 200;
      logger.warn(`[LLM] Retry attempt ${attempt}/${maxAttempts - 1} after ${delay.toFixed(0)}ms`, {
        error: lastError.message,
      });
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

// ── Main Client Class ─────────────────────────────────────────

export class MolokaiLLMClient {
  private azureClient: AzureOpenAI;

  constructor() {
    const cfg = getConfig();
    this.azureClient = new AzureOpenAI({
      endpoint: cfg.azure.openaiEndpoint,
      apiKey: cfg.azure.openaiKey,
      apiVersion: '2024-10-21',
    });
  }

  /**
   * Primary method — make a chat completion call.
   * All PII scrubbing, throttle checks, compliance logging happen here.
   */
  async chat(params: LLMCallParams): Promise<LLMCallResult> {
    const actionId = uuidv4();
    const cfg = getConfig();

    // 1. Sanitize ALL user/system messages before sending
    const sanitizedMessages = params.messages.map((msg) => {
      const result = sanitize(msg.content);
      if (result.piiDetected) {
        logger.warn('[LLM] PII detected and scrubbed in message', {
          role: msg.role,
          piiTypes: result.matches.map((m) => m.type),
          sessionId: params.sessionId,
        });
      }
      return { role: msg.role, content: result.sanitized };
    });

    // 2. RAG: inject document context if documentIds provided
    const augmentedMessages = params.documentIds?.length
      ? await this.injectDocumentContext(sanitizedMessages, params.documentIds)
      : sanitizedMessages;

    // 3. Select model based on agent type and tier
    const requestedModelConfig = selectModel(params.agentType, params.tier);
    const cheaperModelConfig = selectModel(params.agentType, ModelTier.ROUTING);

    // 4. Throttle check
    const throttleDecision = await checkThrottle(
      params.repId,
      requestedModelConfig,
      cheaperModelConfig,
    );

    if (throttleDecision.throttled && !throttleDecision.queueRequest) {
      // Hard limit — reject
      throw new Error(throttleDecision.errorMessage ?? 'Usage limit reached');
    }

    // Apply model downshift if throttle says to
    const effectiveModel = throttleDecision.downshift
      ? getModelConfigs()[ModelTier.ROUTING]
      : requestedModelConfig;

    const wasDownshifted = !!throttleDecision.downshift;

    if (wasDownshifted) {
      logger.info('[LLM] Model downshifted due to cost threshold', {
        repId: params.repId,
        from: requestedModelConfig.deploymentName,
        to: effectiveModel.deploymentName,
      });
    }

    // 5. Make the API call with retry
    const maxTokens = params.maxTokens ?? effectiveModel.maxOutputTokens;
    const temperature = params.temperature ?? 0.2;

    const completion = await withRetry(async () => {
      return this.azureClient.chat.completions.create({
        model: effectiveModel.deploymentName,
        messages: augmentedMessages,
        max_tokens: maxTokens,
        temperature,
      });
    });

    const rawContent = completion.choices[0]?.message?.content ?? '';
    const inputTokens = completion.usage?.prompt_tokens ?? 0;
    const outputTokens = completion.usage?.completion_tokens ?? 0;
    const estimatedCost = calculateActualCost(effectiveModel, inputTokens, outputTokens);

    // 6. Content policy check on OUTPUT
    const policyCheck = assessOutputPolicy(rawContent);
    let finalContent = rawContent;
    let contentPolicyTriggered = false;
    let approvalRequestId: string | undefined;

    if (policyCheck.triggered) {
      contentPolicyTriggered = true;
      logger.warn('[LLM] Output content policy triggered', {
        pattern: policyCheck.matchedPattern,
        sessionId: params.sessionId,
        repId: params.repId,
      });

      // Create approval request instead of returning content directly
      approvalRequestId = await this.createApprovalRequest(
        params,
        rawContent,
        policyCheck.matchedPattern ?? 'content policy',
      );

      finalContent = `[This response requires advisor approval before delivery. Approval request ID: ${approvalRequestId}]`;
    }

    // 7. Compliance scan on the output
    const complianceScan = scanForComplianceIssues(
      rawContent,
      augmentedMessages.map((m) => m.content).join('\n'),
      params.repId,
      params.clientId,
      `LLM_${params.agentType}`,
    );

    const complianceFlagIds: string[] = [];
    if (complianceScan.flags.length > 0) {
      await persistComplianceFlags(complianceScan.flags);
      complianceFlagIds.push(...complianceScan.flags.map((f) => f.flagId));
    }

    // 8. Record usage
    await recordUsage({
      repId: params.repId,
      firmId: params.firmId,
      agentType: params.agentType,
      modelUsed: effectiveModel.deploymentName,
      inputTokens,
      outputTokens,
      estimatedCost,
      sessionId: params.sessionId,
      actionId,
    });

    // 9. Log to compliance audit trail (hashes only — not raw content)
    await logAgentAction({
      actor: params.repId,
      actorRole: params.agentType,
      agentType: params.agentType,
      action: params.action ?? 'chat_completion',
      resource: 'llm',
      resourceId: effectiveModel.deploymentName,
      sanitizedInput: augmentedMessages.map((m) => m.content).join('\n---\n'),
      rawOutput: rawContent,
      modelUsed: effectiveModel.deploymentName,
      inputTokens,
      outputTokens,
      estimatedCost,
      sessionId: params.sessionId,
      repId: params.repId,
      clientId: params.clientId,
      approvalStatus: contentPolicyTriggered ? 'PENDING' : 'AUTO',
    });

    return {
      content: finalContent,
      modelUsed: effectiveModel.deploymentName,
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      estimatedCost,
      sessionId: params.sessionId,
      actionId,
      contentPolicyTriggered,
      approvalRequestId,
      complianceFlagIds,
      wasDownshifted,
    };
  }

  /**
   * Streaming chat completion — returns an AsyncIterable<string> of content chunks
   * plus a Promise for metadata that resolves when the stream ends.
   */
  async streamChat(params: LLMCallParams): Promise<StreamCallResult> {
    const actionId = uuidv4();

    // Sanitize messages
    const sanitizedMessages = params.messages.map((msg) => ({
      role: msg.role,
      content: sanitize(msg.content).sanitized,
    }));

    const requestedModel = selectModel(params.agentType, params.tier);
    const throttleDecision = await checkThrottle(params.repId, requestedModel);

    if (throttleDecision.throttled && !throttleDecision.queueRequest) {
      throw new Error(throttleDecision.errorMessage ?? 'Usage limit reached');
    }

    const effectiveModel = throttleDecision.downshift
      ? getModelConfigs()[ModelTier.ROUTING]
      : requestedModel;

    const streamResponse = await withRetry(async () => {
      return this.azureClient.chat.completions.create({
        model: effectiveModel.deploymentName,
        messages: sanitizedMessages,
        max_tokens: params.maxTokens ?? effectiveModel.maxOutputTokens,
        temperature: params.temperature ?? 0.2,
        stream: true,
      });
    });

    let fullContent = '';
    let inputTokens = 0;
    let outputTokens = 0;

    async function* contentStream(): AsyncIterable<string> {
      for await (const chunk of streamResponse) {
        const delta = chunk.choices[0]?.delta?.content ?? '';
        if (delta) {
          fullContent += delta;
          yield delta;
        }
        if (chunk.usage) {
          inputTokens = chunk.usage.prompt_tokens;
          outputTokens = chunk.usage.completion_tokens;
        }
      }
    }

    const metadataPromise: Promise<Omit<LLMCallResult, 'content'>> = (async () => {
      // Wait for stream to complete (contentStream is consumed by caller)
      await new Promise<void>((resolve) => {
        const checkInterval = setInterval(() => {
          // stream ended when fullContent stops growing — use token counts instead
          if (outputTokens > 0) {
            clearInterval(checkInterval);
            resolve();
          }
        }, 100);
        // Safety timeout
        setTimeout(() => { clearInterval(checkInterval); resolve(); }, 60_000);
      });

      const estimatedCost = calculateActualCost(effectiveModel, inputTokens, outputTokens);

      await recordUsage({
        repId: params.repId,
        firmId: params.firmId,
        agentType: params.agentType,
        modelUsed: effectiveModel.deploymentName,
        inputTokens,
        outputTokens,
        estimatedCost,
        sessionId: params.sessionId,
        actionId,
      });

      const policyCheck = assessOutputPolicy(fullContent);
      const complianceScan = scanForComplianceIssues(
        fullContent,
        sanitizedMessages.map((m) => m.content).join('\n'),
        params.repId,
        params.clientId,
        `LLM_${params.agentType}_STREAM`,
      );

      const complianceFlagIds: string[] = [];
      if (complianceScan.flags.length > 0) {
        await persistComplianceFlags(complianceScan.flags);
        complianceFlagIds.push(...complianceScan.flags.map((f) => f.flagId));
      }

      let approvalRequestId: string | undefined;
      if (policyCheck.triggered) {
        approvalRequestId = await this.createApprovalRequest(
          params,
          fullContent,
          policyCheck.matchedPattern ?? 'content policy',
        );
      }

      await logAgentAction({
        actor: params.repId,
        actorRole: params.agentType,
        agentType: params.agentType,
        action: (params.action ?? 'stream_chat') + '_stream',
        resource: 'llm',
        resourceId: effectiveModel.deploymentName,
        sanitizedInput: sanitizedMessages.map((m) => m.content).join('\n---\n'),
        rawOutput: fullContent,
        modelUsed: effectiveModel.deploymentName,
        inputTokens,
        outputTokens,
        estimatedCost,
        sessionId: params.sessionId,
        repId: params.repId,
        clientId: params.clientId,
        approvalStatus: policyCheck.triggered ? 'PENDING' : 'AUTO',
      });

      return {
        modelUsed: effectiveModel.deploymentName,
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
        estimatedCost,
        sessionId: params.sessionId,
        actionId,
        contentPolicyTriggered: policyCheck.triggered,
        approvalRequestId,
        complianceFlagIds,
        wasDownshifted: !!throttleDecision.downshift,
      };
    })();

    return { stream: contentStream(), metadata: metadataPromise };
  }

  /**
   * Generate a response with RAG context.
   * Fetches document content and injects into system prompt.
   */
  async ragChat(params: LLMCallParams & { documentIds: string[] }): Promise<LLMCallResult> {
    return this.chat({ ...params, documentIds: params.documentIds });
  }

  /**
   * Inject document content into messages as additional system context.
   * In production: fetches from SharePoint/Blob via Graph API.
   */
  private async injectDocumentContext(
    messages: LLMMessage[],
    documentIds: string[],
  ): Promise<LLMMessage[]> {
    // Stub: in production, fetch from SharePoint/Blob
    const documentContexts: string[] = [];

    for (const docId of documentIds) {
      try {
        // Placeholder — real implementation calls graphClient.getSharePointFile(docId)
        documentContexts.push(`[Document ${docId}]: Content not available in stub mode.`);
      } catch (err) {
        logger.warn('[LLM] Failed to fetch document for RAG', { docId, error: String(err) });
      }
    }

    if (documentContexts.length === 0) return messages;

    const contextBlock = `\n\n--- REFERENCE DOCUMENTS ---\n${documentContexts.join('\n\n')}\n--- END REFERENCE DOCUMENTS ---`;

    // Inject into first system message, or prepend a system message
    const systemIdx = messages.findIndex((m) => m.role === 'system');
    const augmented = [...messages];

    if (systemIdx >= 0) {
      const sysMsg = augmented[systemIdx]!;
      augmented[systemIdx] = { ...sysMsg, content: sysMsg.content + contextBlock };
    } else {
      augmented.unshift({
        role: 'system',
        content: `You have access to the following reference documents:${contextBlock}`,
      });
    }

    return augmented;
  }

  /**
   * Create an approval request in the queue when content policy triggers.
   */
  private async createApprovalRequest(
    params: LLMCallParams,
    draftContent: string,
    reason: string,
  ): Promise<string> {
    const requestId = uuidv4();

    try {
      const cosmos = getCosmosService();
      await cosmos.createApprovalRequest({
        requestId,
        agentType: params.agentType,
        repId: params.repId,
        clientId: params.clientId,
        action: params.action ?? 'chat_completion',
        draftContent,
        context: `Content policy triggered: ${reason}`,
        priority: 'HIGH',
        createdAt: new Date(),
        status: 'PENDING',
      });

      logger.info('[LLM] Approval request created', { requestId, repId: params.repId, reason });
    } catch (err) {
      logger.error('[LLM] Failed to create approval request', { error: String(err) });
    }

    return requestId;
  }

  /**
   * Simple completion for short, non-conversational tasks (classification, extraction).
   * Uses ROUTING tier unless overridden.
   */
  async complete(
    prompt: string,
    params: Pick<LLMCallParams, 'agentType' | 'repId' | 'firmId' | 'sessionId'> & { tier?: ModelTier },
  ): Promise<string> {
    const result = await this.chat({
      messages: [{ role: 'user', content: prompt }],
      agentType: params.agentType,
      repId: params.repId,
      firmId: params.firmId,
      sessionId: params.sessionId,
      tier: params.tier ?? ModelTier.ROUTING,
      action: 'simple_completion',
    });
    return result.content;
  }
}

// ── Singleton export ──────────────────────────────────────────

let _llmClient: MolokaiLLMClient | null = null;

export function getLLMClient(): MolokaiLLMClient {
  if (!_llmClient) {
    _llmClient = new MolokaiLLMClient();
  }
  return _llmClient;
}

export default getLLMClient;
