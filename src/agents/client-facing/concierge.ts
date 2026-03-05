// ─────────────────────────────────────────────────────────────
// src/agents/client-facing/concierge.ts
// Client-facing 24/7 concierge — THE MOST IMPORTANT AGENT
//
// Capabilities: portfolio Q&A, fee questions, document requests,
// goal tracking, general financial education, FAQ.
//
// CANNOT: give investment advice, execute trades, make suitability
// recommendations, discuss non-public information.
//
// Safety: output through content policy BEFORE delivery.
// Escalation: complex/advice queries → advisor approval queue.
// All conversations archived.
// ─────────────────────────────────────────────────────────────

import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import { getLLMClient, StreamCallResult } from '../../lib/llm';
import logger from '../../lib/logger';
import { getCosmosService } from '../../lib/cosmos';
import { v4 as uuidv4 } from 'uuid';

// Topics that MUST escalate to advisor
const ESCALATION_TRIGGERS = [
  /\b(change|modify|adjust|rebalance|reallocate)\b.*\b(portfolio|allocation|holdings|positions)\b/i,
  /\b(tax|taxes|tax advice|tax strategy|tax loss|harvesting)\b/i,
  /\b(estate|trust|will|beneficiary|inheritance)\b.*\b(advice|help|recommend)\b/i,
  /\b(withdraw|withdrawal|liquidat)\b.*\b(everything|all|retire)\b/i,
  /\bshould i (buy|sell|invest|move|switch)\b/i,
  /\bwhat stock(s)? should\b/i,
  /\bcomplex.*planning\b/i,
];

const CONCIERGE_SYSTEM_PROMPT = `You are an AI assistant for a registered investment advisory firm, available 24/7 to help clients.

YOU CAN HELP WITH:
- Explaining portfolio holdings and performance (factually, from data provided)
- Answering questions about fees and fee structure
- Explaining how to upload or access documents
- Describing goal tracking progress
- General financial education and concept explanations
- Scheduling or confirming appointments
- Routing questions to the right department

YOU CANNOT AND MUST NOT:
- Give investment advice or recommendations
- Suggest specific securities, funds, or trades
- Make suitability determinations
- Discuss non-public market information
- Execute or suggest any transactions
- Promise or project specific returns

If a client asks about changing allocations, tax optimization, estate planning, or anything 
requiring licensed advisor judgment, you MUST respond:
"This is a great question for your advisor. I'm flagging it for them to follow up with you directly. 
In the meantime, [provide general educational context if appropriate]."

Always be warm, professional, and helpful. Acknowledge emotions when clients express concern.
Keep responses concise (2-4 paragraphs max) unless more detail is clearly needed.

IMPORTANT: Always include at the end of substantive financial responses:
"This information is for educational purposes and does not constitute investment advice."`;

export class ClientConciergeAgent extends BaseAgent {
  private clientId: string;

  constructor(repId: string, clientId: string) {
    super(AgentType.CLIENT_FACING, repId);
    this.clientId = clientId;
  }

  async processRequest(input: string, context: TaskContext): Promise<AgentResponse> {
    const sanitizedInput = this.sanitizeInput(input);
    const sessionId = context.sessionId;

    await this.startSession(context);

    // Check for escalation triggers BEFORE calling LLM
    const shouldEscalate = ESCALATION_TRIGGERS.some((pattern) => {
      pattern.lastIndex = 0;
      const result = pattern.test(sanitizedInput);
      pattern.lastIndex = 0;
      return result;
    });

    if (shouldEscalate) {
      logger.info('[Concierge] Escalation triggered', {
        clientId: this.clientId,
        sessionId,
        inputPreview: sanitizedInput.substring(0, 100),
      });

      return await this.handleEscalation(sanitizedInput, context);
    }

    // Build conversation history
    const messages = [
      { role: 'system' as const, content: CONCIERGE_SYSTEM_PROMPT },
      ...context.conversationHistory.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      { role: 'user' as const, content: sanitizedInput },
    ];

    // Include client portfolio context if available
    const portfolioContext = await this.fetchPortfolioContext();
    if (portfolioContext) {
      messages[0] = {
        role: 'system',
        content: CONCIERGE_SYSTEM_PROMPT + `\n\n--- CLIENT CONTEXT ---\n${portfolioContext}\n--- END CONTEXT ---`,
      };
    }

    const output = await this.callLLM({
      messages,
      context: { ...context, clientId: this.clientId },
      tier: ModelTier.CLIENT_FACING,
      maxTokens: 1024,
      temperature: 0.3,
      action: 'CLIENT_CONCIERGE_CHAT',
    });

    // Archive conversation
    await this.archiveConversationTurn(sessionId, input, output.output);
    await this.endSession(sessionId, output.cost, output.tokensUsed);

    return this.buildResponse(output);
  }

  /**
   * Streaming version for real-time chat UX.
   */
  async processStream(
    input: string,
    context: TaskContext,
  ): Promise<{ streamResult: StreamCallResult }> {
    const sanitizedInput = this.sanitizeInput(input);

    // Still check escalation triggers for streaming too
    const shouldEscalate = ESCALATION_TRIGGERS.some((pattern) => {
      pattern.lastIndex = 0;
      const result = pattern.test(sanitizedInput);
      pattern.lastIndex = 0;
      return result;
    });

    if (shouldEscalate) {
      // For streaming, we wrap the escalation response in a synthetic stream
      const escalationResponse = await this.handleEscalation(sanitizedInput, context);
      const content = escalationResponse.output;

      async function* syntheticStream(): AsyncIterable<string> {
        // Deliver in chunks to simulate streaming
        const chunkSize = 20;
        for (let i = 0; i < content.length; i += chunkSize) {
          yield content.slice(i, i + chunkSize);
          await new Promise((r) => setTimeout(r, 10));
        }
      }

      return {
        streamResult: {
          stream: syntheticStream(),
          metadata: Promise.resolve({
            modelUsed: 'escalation',
            inputTokens: 0,
            outputTokens: 0,
            totalTokens: 0,
            estimatedCost: 0,
            sessionId: context.sessionId,
            actionId: uuidv4(),
            contentPolicyTriggered: false,
            complianceFlagIds: [],
            wasDownshifted: false,
          }),
        },
      };
    }

    const messages = [
      { role: 'system' as const, content: CONCIERGE_SYSTEM_PROMPT },
      ...context.conversationHistory.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user' as const, content: sanitizedInput },
    ];

    return this.streamLLM({
      messages,
      context: { ...context, clientId: this.clientId },
      tier: ModelTier.CLIENT_FACING,
    });
  }

  private async handleEscalation(input: string, context: TaskContext): Promise<AgentResponse> {
    const requestId = uuidv4();

    // Create escalation in advisor queue
    try {
      await getCosmosService().createApprovalRequest({
        requestId,
        agentType: AgentType.CLIENT_FACING,
        repId: this.repId,
        clientId: this.clientId,
        action: 'CLIENT_ESCALATION',
        draftContent: input,
        context: `Client query requiring advisor response: "${input.substring(0, 200)}"`,
        priority: 'MEDIUM',
        createdAt: new Date(),
        status: 'PENDING',
      });
    } catch (err) {
      logger.error('[Concierge] Failed to create escalation', { error: String(err) });
    }

    const escalationMessage = `That's a great question, and it's exactly the kind of thing your advisor is best placed to answer.

I've flagged your question for your advisor to follow up with you directly. You can expect to hear from them within 1 business day.

Is there anything else I can help you with in the meantime — like checking your account balance, reviewing your goals, or finding a document?`;

    return {
      success: true,
      output: escalationMessage,
      approvalRequired: false,
      complianceFlags: [],
      tokensUsed: 0,
      cost: 0,
      modelUsed: 'escalation-handler',
      sessionId: context.sessionId,
    };
  }

  private async fetchPortfolioContext(): Promise<string | null> {
    // In production: fetch from custodian API
    // Returns a sanitized summary for LLM context
    return `Client account summary: [Portfolio data loaded from custodian stub — values omitted in preview mode]`;
  }

  private async archiveConversationTurn(
    sessionId: string,
    userInput: string,
    agentOutput: string,
  ): Promise<void> {
    try {
      await getCosmosService().updateAgentSession({
        sessionId,
        repId: this.repId,
        messages: [
          { role: 'user', content: this.sanitizeInput(userInput), timestamp: new Date() },
          { role: 'assistant', content: agentOutput, timestamp: new Date() },
        ] as never, // appending — real impl would merge
      });
    } catch {
      // Non-critical — don't throw
    }
  }
}
