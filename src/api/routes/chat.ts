// ─────────────────────────────────────────────────────────────
// src/api/routes/chat.ts
// Client-facing chat API — streaming, history, escalation
// ─────────────────────────────────────────────────────────────

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { chatRateLimit, requirePermissions } from '../middleware/auth';
import { getCosmosService } from '../../lib/cosmos';
import logger from '../../lib/logger';
import { AgentType, AgentMessage } from '../../types/agent';
import { ClientConciergeAgent } from '../../agents/client-facing/concierge';

const router = Router();

// ── POST /api/chat/message ────────────────────────────────────
router.post(
  '/message',
  chatRateLimit,
  requirePermissions('chat:client_agent'),
  async (req: Request, res: Response): Promise<void> => {
    const { message, sessionId: existingSessionId, stream = false } = req.body as {
      message: string;
      sessionId?: string;
      stream?: boolean;
    };

    if (!message?.trim()) {
      res.status(400).json({ error: 'message is required' });
      return;
    }

    const user = req.user!;
    const clientId = user.id; // For CLIENT role, they are the client
    const sessionId = existingSessionId ?? uuidv4();
    const repId = user.repId ?? user.id;

    const agent = new ClientConciergeAgent(repId, clientId);

    if (stream) {
      // Streaming response via SSE
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Session-Id', sessionId);
      res.flushHeaders();

      try {
        const { streamResult } = await agent.processStream(
          message,
          { sessionId, repId, clientId, conversationHistory: [] },
        );

        for await (const chunk of streamResult.stream) {
          res.write(`data: ${JSON.stringify({ type: 'chunk', content: chunk })}\n\n`);
        }

        const metadata = await streamResult.metadata;
        res.write(`data: ${JSON.stringify({ type: 'done', metadata })}\n\n`);
        res.end();
      } catch (err) {
        res.write(`data: ${JSON.stringify({ type: 'error', message: (err as Error).message })}\n\n`);
        res.end();
      }
      return;
    }

    // Non-streaming response
    try {
      const result = await agent.processRequest(
        message,
        { sessionId, repId, clientId, conversationHistory: [] },
      );

      res.json({
        sessionId,
        message: result.output,
        approvalRequired: result.approvalRequired,
        approvalRequestId: result.approvalRequestId,
        complianceFlagCount: result.complianceFlags.length,
        tokensUsed: result.tokensUsed,
        cost: result.cost,
      });
    } catch (err) {
      logger.error('[Chat] Error processing message', { error: (err as Error).message, userId: user.id });
      res.status(500).json({ error: 'Failed to process message' });
    }
  },
);

// ── GET /api/chat/history/:sessionId ─────────────────────────
router.get(
  '/history/:sessionId',
  requirePermissions('chat:client_agent'),
  async (req: Request, res: Response): Promise<void> => {
    const { sessionId } = req.params;
    const user = req.user!;

    try {
      const cosmos = getCosmosService();
      const session = await cosmos.getAgentSession(sessionId, user.repId ?? user.id);

      if (!session) {
        res.status(404).json({ error: 'Session not found' });
        return;
      }

      // Ensure user can only see their own sessions
      if (session.clientId && session.clientId !== user.id &&
          user.role !== 'ADMIN' && user.role !== 'COMPLIANCE_OFFICER') {
        if (user.repId !== session.repId) {
          res.status(403).json({ error: 'Access denied to this session' });
          return;
        }
      }

      res.json({
        sessionId: session.sessionId,
        agentType: session.agentType,
        startTime: session.startTime,
        endTime: session.endTime,
        status: session.status,
        messages: session.messages.map((m: AgentMessage) => ({
          role: m.role,
          content: m.content,
          timestamp: m.timestamp,
        })),
        totalTokens: session.totalTokens,
      });
    } catch (err) {
      logger.error('[Chat] Error fetching history', { error: (err as Error).message });
      res.status(500).json({ error: 'Failed to fetch chat history' });
    }
  },
);

// ── POST /api/chat/escalate ───────────────────────────────────
router.post(
  '/escalate',
  requirePermissions('chat:client_agent'),
  async (req: Request, res: Response): Promise<void> => {
    const { sessionId, reason, message } = req.body as {
      sessionId: string;
      reason: string;
      message?: string;
    };

    if (!sessionId || !reason) {
      res.status(400).json({ error: 'sessionId and reason are required' });
      return;
    }

    const user = req.user!;
    const escalationId = uuidv4();

    try {
      const cosmos = getCosmosService();

      // Create approval request for advisor
      await cosmos.createApprovalRequest({
        requestId: escalationId,
        agentType: AgentType.CLIENT_FACING,
        repId: user.repId ?? user.id,
        clientId: user.id,
        action: 'CLIENT_ESCALATION',
        draftContent: message ?? reason,
        context: `Client escalation from session ${sessionId}. Reason: ${reason}`,
        priority: 'HIGH',
        createdAt: new Date(),
        status: 'PENDING',
      });

      logger.info('[Chat] Client escalation created', {
        escalationId,
        sessionId,
        userId: user.id,
        reason,
      });

      res.json({
        escalationId,
        message: "Your request has been sent to your advisor. They will follow up with you shortly.",
        estimatedResponseTime: "1 business day",
      });
    } catch (err) {
      logger.error('[Chat] Error creating escalation', { error: (err as Error).message });
      res.status(500).json({ error: 'Failed to create escalation request' });
    }
  },
);

export default router;
