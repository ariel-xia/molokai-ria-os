// ─────────────────────────────────────────────────────────────
// src/agents/base-agent.ts
// Abstract base class — all agents extend this.
// Provides: compliance logging, usage tracking, PII sanitization,
// draft-and-approve workflow, output safety rails.
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import { AgentType, AgentResponse, TaskContext, AgentMessage, AgentSession } from '../types/agent';
import { getLLMClient, LLMCallParams, StreamCallResult } from '../lib/llm';
import { sanitize } from '../lib/pii-sanitizer';
import { scanForComplianceIssues, persistComplianceFlags } from '../lib/compliance-logger';
import { getCosmosService } from '../lib/cosmos';
import { ModelTier } from '../config/models';
import logger from '../lib/logger';
import { getConfig } from '../config';

// Actions that ALWAYS require advisor approval before delivery
const APPROVAL_REQUIRED_ACTIONS = new Set([
  'SEND_EMAIL',
  'UPDATE_CRM',
  'DRAFT_CORRESPONDENCE',
  'TRADE_SUGGESTION',
  'PORTFOLIO_CHANGE',
  'EXTERNAL_COMMUNICATION',
]);

// Output patterns that trigger mandatory approval
const SAFETY_RAIL_PATTERNS = [
  /\byou should (buy|sell|invest|move|reallocate)/i,
  /\bi recommend (buying|selling|a position|this stock)/i,
  /\bguaranteed?\s+(return|income|profit)/i,
  /\bno[\s-]risk\b/i,
];

export interface AgentOutput {
  output: string;
  requiresApproval: boolean;
  approvalRequestId?: string;
  complianceFlags: string[];
  tokensUsed: number;
  cost: number;
  modelUsed: string;
  sessionId: string;
  actionId: string;
}

export interface StreamOutput {
  streamResult: StreamCallResult;
}

export abstract class BaseAgent {
  protected agentType: AgentType;
  protected repId: string;
  protected firmId: string;

  constructor(agentType: AgentType, repId: string) {
    this.agentType = agentType;
    this.repId = repId;
    this.firmId = getConfig().app.firmId;
  }

  /**
   * Abstract — each agent implements its own processing logic.
   */
  abstract processRequest(input: string, context: TaskContext, ...args: unknown[]): Promise<AgentResponse>;

  // ── Core LLM call wrapper ─────────────────────────────────

  protected async callLLM(params: {
    messages: LLMCallParams['messages'];
    context: TaskContext;
    tier?: ModelTier;
    maxTokens?: number;
    temperature?: number;
    action?: string;
    forceApproval?: boolean;
  }): Promise<AgentOutput> {
    const llm = getLLMClient();
    const actionId = uuidv4();

    const result = await llm.chat({
      messages: params.messages,
      agentType: this.agentType,
      repId: this.repId,
      firmId: this.firmId,
      sessionId: params.context.sessionId,
      clientId: params.context.clientId,
      tier: params.tier,
      maxTokens: params.maxTokens,
      temperature: params.temperature,
      action: params.action ?? `${this.agentType}_request`,
    });

    // Safety rail scan on output
    const safetyIssues = this.runSafetyRails(result.content);
    const requiresApproval = params.forceApproval ||
      result.contentPolicyTriggered ||
      safetyIssues.length > 0 ||
      APPROVAL_REQUIRED_ACTIONS.has(params.action ?? '');

    let approvalRequestId = result.approvalRequestId;

    if (requiresApproval && !result.approvalRequestId) {
      approvalRequestId = await this.createApprovalRequest(
        params.context,
        result.content,
        params.action ?? 'output',
        safetyIssues.join('; ') || 'requires advisor review',
      );
    }

    // Additional compliance scan
    const complianceScan = scanForComplianceIssues(
      result.content,
      params.messages.map((m) => m.content).join('\n'),
      this.repId,
      params.context.clientId,
      this.agentType,
    );

    if (complianceScan.flags.length > 0) {
      await persistComplianceFlags(complianceScan.flags);
    }

    const allFlagIds = [
      ...result.complianceFlagIds,
      ...complianceScan.flags.map((f) => f.flagId),
    ];

    return {
      output: requiresApproval && !params.forceApproval
        ? `[Pending advisor approval — request ID: ${approvalRequestId}]`
        : result.content,
      requiresApproval,
      approvalRequestId,
      complianceFlags: allFlagIds,
      tokensUsed: result.totalTokens,
      cost: result.estimatedCost,
      modelUsed: result.modelUsed,
      sessionId: params.context.sessionId,
      actionId,
    };
  }

  /**
   * Streaming version — returns immediately with stream.
   * Compliance checks happen post-stream via metadata promise.
   */
  protected async streamLLM(params: {
    messages: LLMCallParams['messages'];
    context: TaskContext;
    tier?: ModelTier;
  }): Promise<StreamOutput> {
    const llm = getLLMClient();
    const streamResult = await llm.streamChat({
      messages: params.messages,
      agentType: this.agentType,
      repId: this.repId,
      firmId: this.firmId,
      sessionId: params.context.sessionId,
      clientId: params.context.clientId,
      tier: params.tier,
      action: `${this.agentType}_stream`,
    });
    return { streamResult };
  }

  // ── Safety rails ──────────────────────────────────────────

  protected runSafetyRails(text: string): string[] {
    const issues: string[] = [];
    for (const pattern of SAFETY_RAIL_PATTERNS) {
      pattern.lastIndex = 0;
      const match = text.match(pattern);
      if (match) {
        issues.push(`Safety rail triggered: "${match[0]}"`);
      }
      pattern.lastIndex = 0;
    }
    return issues;
  }

  // ── Session management ────────────────────────────────────

  protected async startSession(context: TaskContext): Promise<AgentSession> {
    const session: AgentSession = {
      sessionId: context.sessionId,
      agentType: this.agentType,
      repId: this.repId,
      clientId: context.clientId,
      startTime: new Date(),
      messages: context.conversationHistory,
      totalTokens: 0,
      totalCost: 0,
      status: 'ACTIVE',
    };

    try {
      await getCosmosService().createAgentSession(session);
    } catch (err) {
      logger.warn('[BaseAgent] Failed to persist session start', { error: String(err) });
    }

    return session;
  }

  protected async endSession(sessionId: string, cost: number, tokens: number): Promise<void> {
    try {
      await getCosmosService().updateAgentSession({
        sessionId,
        repId: this.repId,
        endTime: new Date(),
        totalCost: cost,
        totalTokens: tokens,
        status: 'COMPLETED',
      });
    } catch (err) {
      logger.warn('[BaseAgent] Failed to update session end', { error: String(err) });
    }
  }

  // ── Approval requests ─────────────────────────────────────

  protected async createApprovalRequest(
    context: TaskContext,
    draftContent: string,
    action: string,
    reason: string,
  ): Promise<string> {
    const requestId = uuidv4();
    try {
      await getCosmosService().createApprovalRequest({
        requestId,
        agentType: this.agentType,
        repId: this.repId,
        clientId: context.clientId,
        action,
        draftContent,
        context: reason,
        priority: 'MEDIUM',
        createdAt: new Date(),
        status: 'PENDING',
      });
    } catch (err) {
      logger.error('[BaseAgent] Failed to create approval request', { error: String(err) });
    }
    return requestId;
  }

  // ── Input sanitization ────────────────────────────────────

  protected sanitizeInput(input: string): string {
    return sanitize(input).sanitized;
  }

  // ── Build standard AgentResponse from AgentOutput ─────────

  protected buildResponse(output: AgentOutput): AgentResponse {
    return {
      success: true,
      output: output.output,
      approvalRequired: output.requiresApproval,
      approvalRequestId: output.approvalRequestId,
      complianceFlags: output.complianceFlags,
      tokensUsed: output.tokensUsed,
      cost: output.cost,
      modelUsed: output.modelUsed,
      sessionId: output.sessionId,
    };
  }
}
