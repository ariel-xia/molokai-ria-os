// ─────────────────────────────────────────────────────────────
// src/api/routes/advisor.ts
// Advisor Hub API — clients, meeting prep/summary, approvals, usage
// ─────────────────────────────────────────────────────────────

import { Router, Request, Response } from 'express';
import { requirePermissions, requireRoles } from '../middleware/auth';
import { getHubSpotService } from '../../lib/hubspot';
import { getCosmosService } from '../../lib/cosmos';
import { getRepUsageSummary } from '../../lib/usage-tracker';
import { MeetingPrepAgent } from '../../agents/front-office/meeting-prep';
import { PostMeetingAgent } from '../../agents/front-office/post-meeting';
import { UserRole } from '../../types/auth';
import logger from '../../lib/logger';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

// All advisor routes require ADVISOR or higher role
router.use(requireRoles(UserRole.ADVISOR, UserRole.ADMIN, UserRole.COMPLIANCE_OFFICER));

// ── GET /api/advisor/clients ──────────────────────────────────
router.get('/clients', requirePermissions('read:client_portfolio'), async (req: Request, res: Response): Promise<void> => {
  const user = req.user!;
  const repId = user.repId ?? user.id;

  try {
    const hubspot = getHubSpotService();
    const contacts = await hubspot.listContactsByRep(repId);

    res.json({
      repId,
      clients: contacts.map((c) => ({
        clientId: c.clientId ?? c.id,
        hubspotId: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        email: c.email,
        onboardingStatus: c.onboardingStatus,
        riskProfile: c.riskProfile,
        aum: c.aum,
      })),
      total: contacts.length,
    });
  } catch (err) {
    logger.error('[Advisor] Error listing clients', { repId, error: (err as Error).message });
    res.status(500).json({ error: 'Failed to list clients' });
  }
});

// ── GET /api/advisor/meeting-prep/:clientId ───────────────────
router.get(
  '/meeting-prep/:clientId',
  requirePermissions('chat:advisor_agent'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const { meetingDate } = req.query as { meetingDate?: string };
    const user = req.user!;
    const repId = user.repId ?? user.id;
    const sessionId = uuidv4();

    try {
      const agent = new MeetingPrepAgent(repId);
      const result = await agent.processRequest(
        clientId,
        { sessionId, repId, clientId, conversationHistory: [] },
        meetingDate ? new Date(meetingDate) : new Date(),
      );

      res.json({
        sessionId,
        clientId,
        brief: result.output,
        approvalRequired: result.approvalRequired,
        tokensUsed: result.tokensUsed,
        cost: result.cost,
      });
    } catch (err) {
      logger.error('[Advisor] Meeting prep error', { clientId, error: (err as Error).message });
      res.status(500).json({ error: 'Failed to generate meeting prep' });
    }
  },
);

// ── POST /api/advisor/meeting-summary ────────────────────────
router.post(
  '/meeting-summary',
  requirePermissions('chat:advisor_agent'),
  async (req: Request, res: Response): Promise<void> => {
    const { transcript, clientId, meetingDate, attendees } = req.body as {
      transcript: string;
      clientId: string;
      meetingDate?: string;
      attendees?: string[];
    };

    if (!transcript?.trim() || !clientId) {
      res.status(400).json({ error: 'transcript and clientId are required' });
      return;
    }

    const user = req.user!;
    const repId = user.repId ?? user.id;
    const sessionId = uuidv4();

    try {
      const agent = new PostMeetingAgent(repId);
      const result = await agent.processRequest(
        transcript,
        {
          sessionId,
          repId,
          clientId,
          conversationHistory: [],
          metadata: { meetingDate, attendees },
        },
      );

      res.json({
        sessionId,
        summary: result.output,
        approvalRequired: result.approvalRequired,
        approvalRequestId: result.approvalRequestId,
        message: result.approvalRequired
          ? 'Summary drafted and sent to approval queue. Review before sending.'
          : 'Summary generated.',
        tokensUsed: result.tokensUsed,
        cost: result.cost,
      });
    } catch (err) {
      logger.error('[Advisor] Meeting summary error', { error: (err as Error).message });
      res.status(500).json({ error: 'Failed to generate meeting summary' });
    }
  },
);

// ── GET /api/advisor/approvals ────────────────────────────────
router.get(
  '/approvals',
  requirePermissions('approve:agent_actions'),
  async (req: Request, res: Response): Promise<void> => {
    const user = req.user!;
    const repId = user.repId ?? user.id;

    try {
      const cosmos = getCosmosService();
      const approvals = await cosmos.getPendingApprovals(repId);

      res.json({
        repId,
        approvals: approvals.map((a) => ({
          requestId: a.requestId,
          agentType: a.agentType,
          action: a.action,
          priority: a.priority,
          draftContent: a.draftContent,
          context: a.context,
          createdAt: a.createdAt,
          clientId: a.clientId,
        })),
        total: approvals.length,
      });
    } catch (err) {
      logger.error('[Advisor] Error fetching approvals', { error: (err as Error).message });
      res.status(500).json({ error: 'Failed to fetch approvals' });
    }
  },
);

// ── POST /api/advisor/approvals/:requestId ───────────────────
router.post(
  '/approvals/:requestId',
  requirePermissions('approve:agent_actions'),
  async (req: Request, res: Response): Promise<void> => {
    const { requestId } = req.params;
    const { decision, notes } = req.body as { decision: 'APPROVED' | 'REJECTED'; notes?: string };
    const user = req.user!;
    const repId = user.repId ?? user.id;

    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      res.status(400).json({ error: 'decision must be APPROVED or REJECTED' });
      return;
    }

    try {
      const cosmos = getCosmosService();
      const updated = await cosmos.resolveApprovalRequest(
        requestId, repId, decision, user.id, notes,
      );

      if (!updated) {
        res.status(404).json({ error: 'Approval request not found' });
        return;
      }

      logger.info('[Advisor] Approval resolved', {
        requestId, decision, resolvedBy: user.id,
      });

      res.json({ requestId, decision, resolvedAt: updated.resolvedAt, notes });
    } catch (err) {
      logger.error('[Advisor] Error resolving approval', { requestId, error: (err as Error).message });
      res.status(500).json({ error: 'Failed to resolve approval request' });
    }
  },
);

// ── GET /api/advisor/usage ────────────────────────────────────
router.get(
  '/usage',
  requirePermissions('read:usage_stats'),
  async (req: Request, res: Response): Promise<void> => {
    const { month } = req.query as { month?: string };
    const user = req.user!;
    const repId = user.repId ?? user.id;

    try {
      const summary = await getRepUsageSummary(repId, month);

      if (!summary) {
        res.json({
          repId,
          month: month ?? new Date().toISOString().slice(0, 7),
          totalInteractions: 0,
          totalTokens: 0,
          totalCost: 0,
          costLimit: 80,
          warningThreshold: 60,
          isThrottled: false,
        });
        return;
      }

      res.json(summary);
    } catch (err) {
      logger.error('[Advisor] Error fetching usage', { repId, error: (err as Error).message });
      res.status(500).json({ error: 'Failed to fetch usage statistics' });
    }
  },
);

export default router;
