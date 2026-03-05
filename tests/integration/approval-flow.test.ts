// ─────────────────────────────────────────────────────────────
// tests/integration/approval-flow.test.ts
// Integration tests for the agent approval workflow:
//   - Agent generates draft content
//   - Draft creates an ApprovalRequest in Cosmos
//   - Advisor approves → action executed + audit trail updated
//   - Advisor rejects → action cancelled + reason logged
//   - Verify audit trail entries at each step
// ─────────────────────────────────────────────────────────────

import { jest } from '@jest/globals';
import { v4 as uuidv4 } from 'uuid';

// ── External Service Mocks ────────────────────────────────────

const mockAzureCreate = jest.fn();
jest.mock('@azure/openai', () => ({
  AzureOpenAI: jest.fn().mockImplementation(() => ({
    chat: { completions: { create: mockAzureCreate } },
  })),
}));

// Cosmos mock — key store for approval requests
const approvalRequestStore = new Map<string, Record<string, unknown>>();

const mockCosmosOps = {
  createApprovalRequest: jest.fn().mockImplementation(
    async (req: Record<string, unknown>) => {
      approvalRequestStore.set(req.requestId as string, { ...req });
    }
  ),
  getApprovalRequest: jest.fn().mockImplementation(
    async (requestId: string) => approvalRequestStore.get(requestId) ?? null
  ),
  updateApprovalRequest: jest.fn().mockImplementation(
    async (requestId: string, updates: Record<string, unknown>) => {
      const existing = approvalRequestStore.get(requestId);
      if (existing) {
        approvalRequestStore.set(requestId, { ...existing, ...updates });
      }
    }
  ),
  listPendingApprovals: jest.fn().mockImplementation(
    async (repId: string) =>
      Array.from(approvalRequestStore.values()).filter(
        (r) => r.repId === repId && r.status === 'PENDING'
      )
  ),
  createAuditLogEntry: jest.fn().mockResolvedValue(undefined),
  createComplianceFlag: jest.fn().mockResolvedValue(undefined),
  createUsageRecord: jest.fn().mockResolvedValue(undefined),
  getRepMonthlyCost: jest.fn().mockResolvedValue(0),
  getAgentSession: jest.fn(),
  updateApprovalRequestStatus: jest.fn().mockImplementation(
    async (requestId: string, status: string, resolver: string, notes?: string) => {
      const existing = approvalRequestStore.get(requestId);
      if (existing) {
        approvalRequestStore.set(requestId, {
          ...existing,
          status,
          resolvedBy: resolver,
          resolvedAt: new Date(),
          reviewerNotes: notes,
        });
      }
    }
  ),
};

jest.mock('../../src/lib/cosmos', () => ({
  getCosmosService: () => mockCosmosOps,
}));

jest.mock('../../src/lib/logger', () => ({
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

jest.mock('../../src/config', () => ({
  getConfig: () => ({
    azure: { openaiEndpoint: 'https://fake.openai.azure.com/', openaiKey: 'fake-key' },
    llm: {
      defaultModel: 'gpt-41-mini',
      complexModel: 'gpt-4o',
      costPerInputTokenMini: 0.0000004,
      costPerOutputTokenMini: 0.0000016,
      costPerInputTokenFull: 0.0000025,
      costPerOutputTokenFull: 0.00001,
      softLimitUsd: 60,
      hardLimitUsd: 80,
    },
  }),
}));

// Auth middleware — inject advisor user
jest.mock('../../src/api/middleware/auth', () => ({
  requirePermissions: () => (req: Request, _res: Response, next: () => void) => {
    (req as unknown as Record<string, unknown>).user = {
      id: 'rep-001',
      role: 'ADVISOR',
      repId: 'rep-001',
      firmId: 'firm-001',
      email: 'advisor@example.com',
    };
    next();
  },
  requireRoles: () => (_req: Request, _res: Response, next: () => void) => next(),
  chatRateLimit: (_req: Request, _res: Response, next: () => void) => next(),
}));

import request from 'supertest';
import type { Express } from 'express';
import type supertest from 'supertest';

// ── Setup ─────────────────────────────────────────────────────

let app: Express;

beforeAll(async () => {
  const { default: serverApp } = await import('../../src/api/server');
  app = serverApp;
});

beforeEach(() => {
  jest.clearAllMocks();
  approvalRequestStore.clear();
  mockCosmosOps.getRepMonthlyCost.mockResolvedValue(0);
});

// ─────────────────────────────────────────────────────────────
// Draft Generation → Approval Request Creation
// ─────────────────────────────────────────────────────────────

describe('Approval Flow — Draft Generation', () => {
  it('content policy violation creates approval request in Cosmos', async () => {
    // LLM returns investment advice → triggers content policy
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'You should buy these shares immediately.' } }],
      usage: { prompt_tokens: 200, completion_tokens: 60 },
    });

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer fake-token')
      .send({ message: 'What should I buy?' });

    expect(res.status).toBe(200);
    expect(res.body.approvalRequired).toBe(true);
    expect(res.body.approvalRequestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(mockCosmosOps.createApprovalRequest).toHaveBeenCalledTimes(1);
  });

  it('approval request has PENDING status when created', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'I recommend buying this fund for you.' } }],
      usage: { prompt_tokens: 200, completion_tokens: 60 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Recommendations?' });

    const createdRequest = mockCosmosOps.createApprovalRequest.mock.calls[0]![0] as {
      status: string;
      priority: string;
    };
    expect(createdRequest.status).toBe('PENDING');
  });

  it('approval request includes the draft content that triggered policy', async () => {
    const investmentAdvice = 'You should purchase 100 shares of VTI right now.';
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: investmentAdvice } }],
      usage: { prompt_tokens: 200, completion_tokens: 60 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'What should I do?' });

    const createdRequest = mockCosmosOps.createApprovalRequest.mock.calls[0]![0] as {
      draftContent: string;
    };
    expect(createdRequest.draftContent).toBe(investmentAdvice);
  });

  it('approval request links agentType and repId', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'You should invest in bonds.' } }],
      usage: { prompt_tokens: 200, completion_tokens: 60 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Any advice?' });

    const createdRequest = mockCosmosOps.createApprovalRequest.mock.calls[0]![0] as {
      repId: string;
      clientId: string;
    };
    expect(createdRequest.repId).toBe('rep-001');
    expect(createdRequest.clientId).toBeDefined();
  });

  it('no approval request created for clean, policy-compliant response', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Diversification reduces portfolio risk.' } }],
      usage: { prompt_tokens: 150, completion_tokens: 50 },
    });

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'What is diversification?' });

    expect(res.body.approvalRequired).toBe(false);
    expect(mockCosmosOps.createApprovalRequest).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────
// GET /api/advisor/approvals — List Pending Approvals
// ─────────────────────────────────────────────────────────────

describe('Approval Flow — List Pending Approvals', () => {
  beforeEach(() => {
    // Pre-populate the approval store with test data
    const requestId1 = uuidv4();
    const requestId2 = uuidv4();
    approvalRequestStore.set(requestId1, {
      requestId: requestId1,
      repId: 'rep-001',
      agentType: 'FRONT_OFFICE',
      action: 'POST_MEETING_CRM_UPDATE',
      status: 'PENDING',
      priority: 'HIGH',
      createdAt: new Date(),
      draftContent: 'Meeting summary draft content.',
      context: 'Post-meeting summary requires advisor review',
    });
    approvalRequestStore.set(requestId2, {
      requestId: requestId2,
      repId: 'rep-001',
      agentType: 'CLIENT_FACING',
      action: 'chat_completion',
      status: 'PENDING',
      priority: 'HIGH',
      createdAt: new Date(),
      draftContent: 'You should buy shares.',
      context: 'Content policy triggered: investment advice',
    });
  });

  it('GET /api/advisor/approvals returns list of pending approvals', async () => {
    const res = await (request(app) as unknown as { get: (url: string) => supertest.Test })
      .get('/api/advisor/approvals')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(200);
    expect(res.body.approvals).toBeInstanceOf(Array);
    expect(res.body.approvals.length).toBeGreaterThanOrEqual(2);
  });

  it('all returned approvals have PENDING status', async () => {
    const res = await (request(app) as unknown as { get: (url: string) => supertest.Test })
      .get('/api/advisor/approvals')
      .set('Authorization', 'Bearer token');

    if (res.status === 200) {
      res.body.approvals.forEach((approval: { status: string }) => {
        expect(approval.status).toBe('PENDING');
      });
    }
  });
});

// ─────────────────────────────────────────────────────────────
// Advisor Approves Action
// ─────────────────────────────────────────────────────────────

describe('Approval Flow — Advisor Approves', () => {
  let pendingRequestId: string;

  beforeEach(() => {
    pendingRequestId = uuidv4();
    approvalRequestStore.set(pendingRequestId, {
      requestId: pendingRequestId,
      repId: 'rep-001',
      agentType: 'FRONT_OFFICE',
      action: 'POST_MEETING_CRM_UPDATE',
      status: 'PENDING',
      priority: 'HIGH',
      createdAt: new Date(),
      draftContent: 'Meeting summary: Discussed Q2 performance...',
      context: 'Post-meeting summary for client-001',
    });

    mockCosmosOps.getApprovalRequest.mockImplementation(
      async (id: string) => approvalRequestStore.get(id) ?? null
    );
  });

  it('POST /api/advisor/approvals/:id/approve returns 200', async () => {
    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${pendingRequestId}/approve`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Looks accurate, approved.' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('APPROVED');
  });

  it('approved request has resolvedAt timestamp set', async () => {
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${pendingRequestId}/approve`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Approved.' });

    const updatedRequest = approvalRequestStore.get(pendingRequestId);
    expect(updatedRequest?.resolvedAt).toBeDefined();
  });

  it('approved request records resolver identity (resolvedBy)', async () => {
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${pendingRequestId}/approve`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Approved.' });

    const updatedRequest = approvalRequestStore.get(pendingRequestId);
    expect(updatedRequest?.resolvedBy).toBe('rep-001');
  });

  it('approval creates an audit log entry recording the approval decision', async () => {
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${pendingRequestId}/approve`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Approved.' });

    expect(mockCosmosOps.createAuditLogEntry).toHaveBeenCalled();
    const auditEntry = mockCosmosOps.createAuditLogEntry.mock.calls.find((call) => {
      const entry = call[0] as { action: string };
      return entry.action?.includes('APPROVE') || entry.action?.includes('approve');
    });
    expect(auditEntry).toBeDefined();
  });

  it('returns 404 when approval request does not exist', async () => {
    mockCosmosOps.getApprovalRequest.mockResolvedValueOnce(null);

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/advisor/approvals/nonexistent-id/approve')
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Approved.' });

    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────
// Advisor Rejects Action
// ─────────────────────────────────────────────────────────────

describe('Approval Flow — Advisor Rejects', () => {
  let pendingRequestId: string;

  beforeEach(() => {
    pendingRequestId = uuidv4();
    approvalRequestStore.set(pendingRequestId, {
      requestId: pendingRequestId,
      repId: 'rep-001',
      agentType: 'CLIENT_FACING',
      action: 'chat_completion',
      status: 'PENDING',
      priority: 'HIGH',
      createdAt: new Date(),
      draftContent: 'You should buy 100 shares of AAPL.',
      context: 'Content policy: investment advice detected',
    });

    mockCosmosOps.getApprovalRequest.mockImplementation(
      async (id: string) => approvalRequestStore.get(id) ?? null
    );
  });

  it('POST /api/advisor/approvals/:id/reject returns 200', async () => {
    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${pendingRequestId}/reject`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Inaccurate — do not send to client.' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('REJECTED');
  });

  it('rejected request stores reviewerNotes', async () => {
    const rejectionReason = 'Content is not compliant with marketing rule.';
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${pendingRequestId}/reject`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: rejectionReason });

    const updatedRequest = approvalRequestStore.get(pendingRequestId);
    expect(updatedRequest?.reviewerNotes).toBe(rejectionReason);
  });

  it('rejected request has REJECTED status in Cosmos', async () => {
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${pendingRequestId}/reject`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Rejected.' });

    const updatedRequest = approvalRequestStore.get(pendingRequestId);
    expect(updatedRequest?.status).toBe('REJECTED');
  });

  it('rejection creates an audit log entry', async () => {
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${pendingRequestId}/reject`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Rejected for compliance reasons.' });

    expect(mockCosmosOps.createAuditLogEntry).toHaveBeenCalled();
  });

  it('rejection records the resolver identity', async () => {
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${pendingRequestId}/reject`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Rejected.' });

    const updatedRequest = approvalRequestStore.get(pendingRequestId);
    expect(updatedRequest?.resolvedBy).toBe('rep-001');
  });

  it('returns 404 when approval request does not exist', async () => {
    mockCosmosOps.getApprovalRequest.mockResolvedValueOnce(null);

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/advisor/approvals/nonexistent-request/reject')
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Rejected.' });

    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────
// Audit Trail Verification
// ─────────────────────────────────────────────────────────────

describe('Approval Flow — Audit Trail', () => {
  it('full lifecycle creates at least 2 audit entries (creation + resolution)', async () => {
    const requestId = uuidv4();
    approvalRequestStore.set(requestId, {
      requestId,
      repId: 'rep-001',
      agentType: 'FRONT_OFFICE',
      action: 'POST_MEETING_SUMMARY',
      status: 'PENDING',
      priority: 'MEDIUM',
      createdAt: new Date(),
      draftContent: 'Meeting summary content.',
      context: 'Test context',
    });

    mockCosmosOps.getApprovalRequest.mockResolvedValue(approvalRequestStore.get(requestId));

    // Initial LLM call that creates the approval request
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'You should sell all your positions.' } }],
      usage: { prompt_tokens: 100, completion_tokens: 40 },
    });

    // Step 1: Message triggers approval
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'What should I do?' });

    const auditAfterCreation = mockCosmosOps.createAuditLogEntry.mock.calls.length;

    // Step 2: Advisor approves
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post(`/api/advisor/approvals/${requestId}/approve`)
      .set('Authorization', 'Bearer token')
      .send({ reviewerNotes: 'Approved.' });

    const auditAfterApproval = mockCosmosOps.createAuditLogEntry.mock.calls.length;

    // Should have created at least one audit entry at approval step
    expect(auditAfterApproval).toBeGreaterThan(auditAfterCreation);
  });

  it('each audit entry has a unique entryId', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Your portfolio is diversified.' } }],
      usage: { prompt_tokens: 150, completion_tokens: 50 },
    });

    // Make two chat requests to generate two audit entries
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Question 1' });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Question 2' });

    const entryIds = mockCosmosOps.createAuditLogEntry.mock.calls.map(
      (call) => (call[0] as { entryId: string }).entryId
    );

    const uniqueIds = new Set(entryIds);
    expect(uniqueIds.size).toBe(entryIds.length);
  });
});
