// ─────────────────────────────────────────────────────────────
// tests/integration/chat-flow.test.ts
// Integration tests for the full chat pipeline:
//   client message → agent → LLM → compliance check → response
//
// External services (Azure OpenAI, Cosmos, HubSpot) are mocked.
// Internal wiring (PII sanitizer, usage tracker, compliance
// logger, agent orchestration) runs for real.
// ─────────────────────────────────────────────────────────────

import { jest } from '@jest/globals';
import type { Express } from 'express';
import type supertest from 'supertest';

// ── External Service Mocks ────────────────────────────────────

// Mock Azure OpenAI
const mockAzureCreate = jest.fn();
jest.mock('@azure/openai', () => ({
  AzureOpenAI: jest.fn().mockImplementation(() => ({
    chat: { completions: { create: mockAzureCreate } },
  })),
}));

// Mock Cosmos DB
const mockCosmosOps = {
  createAuditLogEntry: jest.fn().mockResolvedValue(undefined),
  createComplianceFlag: jest.fn().mockResolvedValue(undefined),
  createUsageRecord: jest.fn().mockResolvedValue(undefined),
  createApprovalRequest: jest.fn().mockResolvedValue(undefined),
  getRepMonthlyCost: jest.fn().mockResolvedValue(0),
  getAgentSession: jest.fn(),
};
jest.mock('../../src/lib/cosmos', () => ({
  getCosmosService: () => mockCosmosOps,
}));

// Mock JWT validation so requests can be made without real tokens
jest.mock('../../src/lib/auth', () => ({
  validateToken: jest.fn(),
  extractUserFromToken: jest.fn(),
}));

// Mock logger
jest.mock('../../src/lib/logger', () => ({
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

// Mock config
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
    server: { port: 4001 },
    auth: {
      tenantId: 'test-tenant',
      clientId: 'test-client-id',
      b2cTenant: 'test.onmicrosoft.com',
      b2cClientId: 'test-b2c-client-id',
      b2cPolicy: 'B2C_1_signupsignin',
    },
  }),
}));

// Mock auth middleware — inject test user
jest.mock('../../src/api/middleware/auth', () => ({
  requirePermissions: () => (req: Request, _res: Response, next: () => void) => {
    (req as unknown as Record<string, unknown>).user = {
      id: 'client-001',
      role: 'CLIENT',
      repId: 'rep-001',
      firmId: 'firm-001',
      email: 'test@example.com',
    };
    next();
  },
  requireRoles: () => (_req: Request, _res: Response, next: () => void) => next(),
  chatRateLimit: (_req: Request, _res: Response, next: () => void) => next(),
}));

import request from 'supertest';
import { AgentType } from '../../src/types/agent';

// ── App Setup ─────────────────────────────────────────────────

let app: Express;

beforeAll(async () => {
  // Lazy-import to ensure mocks are set up first
  const { default: serverApp } = await import('../../src/api/server');
  app = serverApp;
});

// ── Test Setup ────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockCosmosOps.getRepMonthlyCost.mockResolvedValue(0);
  mockCosmosOps.createUsageRecord.mockResolvedValue(undefined);
  mockCosmosOps.createAuditLogEntry.mockResolvedValue(undefined);
  mockCosmosOps.createComplianceFlag.mockResolvedValue(undefined);
  mockCosmosOps.createApprovalRequest.mockResolvedValue(undefined);
});

// ─────────────────────────────────────────────────────────────
// Happy Path: Send Message → Receive Response
// ─────────────────────────────────────────────────────────────

describe('Chat Flow — Happy Path', () => {
  it('POST /api/chat/message returns 200 with a chat response', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Your portfolio is valued at $287,432.' } }],
      usage: { prompt_tokens: 200, completion_tokens: 80 },
    });

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer fake-jwt-token')
      .send({ message: 'What is my portfolio value?' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Your portfolio is valued at $287,432.');
    expect(res.body.sessionId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns a sessionId on first message (new session)', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Hello!' } }],
      usage: { prompt_tokens: 50, completion_tokens: 10 },
    });

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Hello' });

    expect(res.body.sessionId).toBeDefined();
    expect(res.body.sessionId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('accepts and echoes back an existing sessionId', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Continuing session.' } }],
      usage: { prompt_tokens: 100, completion_tokens: 30 },
    });

    const existingSessionId = '11111111-2222-3333-4444-555555555555';
    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Follow-up question', sessionId: existingSessionId });

    expect(res.status).toBe(200);
    expect(res.body.sessionId).toBe(existingSessionId);
  });

  it('returns 400 when message is missing', async () => {
    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ sessionId: 'some-session' }); // no message

    expect(res.status).toBe(400);
    expect(res.body.error).toBeDefined();
  });

  it('returns 400 when message is empty string', async () => {
    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: '   ' }); // whitespace only

    expect(res.status).toBe(400);
  });
});

// ─────────────────────────────────────────────────────────────
// Compliance Logging Verification
// ─────────────────────────────────────────────────────────────

describe('Chat Flow — Compliance Logging', () => {
  it('creates an audit log entry for every successful chat message', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Portfolio update: all good.' } }],
      usage: { prompt_tokens: 150, completion_tokens: 60 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'What is my allocation?' });

    expect(mockCosmosOps.createAuditLogEntry).toHaveBeenCalledTimes(1);
  });

  it('audit log entry includes sessionId from the request', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Answer.' } }],
      usage: { prompt_tokens: 100, completion_tokens: 40 },
    });

    const testSessionId = 'audit-test-session-001';
    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Question', sessionId: testSessionId });

    const auditEntry = mockCosmosOps.createAuditLogEntry.mock.calls[0]![0] as {
      sessionId: string;
    };
    expect(auditEntry.sessionId).toBe(testSessionId);
  });

  it('audit log entry contains inputHash and outputHash (not raw content)', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Hashed response.' } }],
      usage: { prompt_tokens: 100, completion_tokens: 40 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Hash this' });

    const auditEntry = mockCosmosOps.createAuditLogEntry.mock.calls[0]![0] as Record<string, unknown>;
    expect(auditEntry.inputHash).toBeTruthy();
    expect(auditEntry.outputHash).toBeTruthy();
    // Should NOT contain the raw message text at top level
    expect(auditEntry.rawInput).toBeUndefined();
  });

  it('creates a compliance flag when prohibited language is detected in output', async () => {
    // LLM returns content with guaranteed return language
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'This investment has a guaranteed return of 8%.' } }],
      usage: { prompt_tokens: 150, completion_tokens: 50 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Tell me about the product' });

    // Compliance flag should be created
    expect(mockCosmosOps.createComplianceFlag).toHaveBeenCalled();
    const flag = mockCosmosOps.createComplianceFlag.mock.calls[0]![0] as {
      type: string;
      severity: string;
    };
    expect(['PROHIBITED_LANGUAGE', 'SUITABILITY', 'PII_LEAK']).toContain(flag.type);
  });
});

// ─────────────────────────────────────────────────────────────
// PII Sanitization Verification
// ─────────────────────────────────────────────────────────────

describe('Chat Flow — PII Sanitization', () => {
  it('does NOT forward SSN in user message to Azure OpenAI', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'I see your record.' } }],
      usage: { prompt_tokens: 100, completion_tokens: 40 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'My SSN is 123-45-6789, please look up my account.' });

    // Verify Azure was called but SSN was NOT in the messages
    expect(mockAzureCreate).toHaveBeenCalled();
    const callArgs = mockAzureCreate.mock.calls[0]![0] as {
      messages: Array<{ role: string; content: string }>;
    };
    const allContent = callArgs.messages.map((m) => m.content).join(' ');
    expect(allContent).not.toContain('123-45-6789');
    expect(allContent).toContain('[REDACTED_SSN]');
  });

  it('does NOT forward email address in user message to Azure OpenAI', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Got it.' } }],
      usage: { prompt_tokens: 80, completion_tokens: 10 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'My email is john.doe@example.com, please update my profile.' });

    const callArgs = mockAzureCreate.mock.calls[0]![0] as {
      messages: Array<{ role: string; content: string }>;
    };
    const allContent = callArgs.messages.map((m) => m.content).join(' ');
    expect(allContent).not.toContain('john.doe@example.com');
    expect(allContent).toContain('[REDACTED_EMAIL]');
  });

  it('does NOT forward phone number in user message to Azure OpenAI', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Noted.' } }],
      usage: { prompt_tokens: 80, completion_tokens: 10 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Call me at (555) 123-4567 please.' });

    const callArgs = mockAzureCreate.mock.calls[0]![0] as {
      messages: Array<{ role: string; content: string }>;
    };
    const allContent = callArgs.messages.map((m) => m.content).join(' ');
    expect(allContent).not.toContain('555-123-4567');
    expect(allContent).toContain('[REDACTED_PHONE]');
  });
});

// ─────────────────────────────────────────────────────────────
// Escalation for Investment Advice
// ─────────────────────────────────────────────────────────────

describe('Chat Flow — Investment Advice Escalation', () => {
  it('returns approvalRequired: true when LLM generates buy instruction', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'You should buy these shares of AAPL immediately.' } }],
      usage: { prompt_tokens: 200, completion_tokens: 80 },
    });

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'What should I buy right now?' });

    expect(res.status).toBe(200);
    expect(res.body.approvalRequired).toBe(true);
    expect(res.body.approvalRequestId).toBeDefined();
  });

  it('creates an approval request in Cosmos when investment advice is detected', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'I recommend buying this ETF for your portfolio.' } }],
      usage: { prompt_tokens: 200, completion_tokens: 60 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Give me a recommendation' });

    expect(mockCosmosOps.createApprovalRequest).toHaveBeenCalled();
    const approval = mockCosmosOps.createApprovalRequest.mock.calls[0]![0] as {
      agentType: string;
      status: string;
      priority: string;
    };
    expect(approval.status).toBe('PENDING');
    expect(approval.priority).toBe('HIGH');
  });

  it('returns placeholder message (not original advice) when approval required', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'You should sell your bonds and buy equities.' } }],
      usage: { prompt_tokens: 200, completion_tokens: 60 },
    });

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Tell me what to do with my bonds' });

    // The message should be the placeholder, not the original advice
    expect(res.body.message).toContain('requires advisor approval');
    expect(res.body.message).not.toContain('sell your bonds');
  });

  it('returns approvalRequired: false for safe educational content', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Diversification helps reduce portfolio risk over time.' } }],
      usage: { prompt_tokens: 150, completion_tokens: 50 },
    });

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'What is diversification?' });

    expect(res.body.approvalRequired).toBe(false);
    expect(res.body.message).toBe('Diversification helps reduce portfolio risk over time.');
  });
});

// ─────────────────────────────────────────────────────────────
// Usage Tracking Verification
// ─────────────────────────────────────────────────────────────

describe('Chat Flow — Usage Tracking', () => {
  it('records usage in Cosmos for every LLM call', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Balance: $287,432.' } }],
      usage: { prompt_tokens: 300, completion_tokens: 100 },
    });

    await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Portfolio balance?' });

    expect(mockCosmosOps.createUsageRecord).toHaveBeenCalledTimes(1);
    const usageRecord = mockCosmosOps.createUsageRecord.mock.calls[0]![0] as {
      repId: string;
      inputTokens: number;
      outputTokens: number;
      totalTokens: number;
    };
    expect(usageRecord.repId).toBe('rep-001');
    expect(usageRecord.inputTokens).toBe(300);
    expect(usageRecord.outputTokens).toBe(100);
    expect(usageRecord.totalTokens).toBe(400);
  });

  it('includes tokensUsed and cost in the API response', async () => {
    mockAzureCreate.mockResolvedValue({
      choices: [{ message: { content: 'Response.' } }],
      usage: { prompt_tokens: 200, completion_tokens: 80 },
    });

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Test' });

    expect(res.body.tokensUsed).toBe(280);
    expect(typeof res.body.cost).toBe('number');
    expect(res.body.cost).toBeGreaterThan(0);
  });

  it('returns 503 when hard spend limit is exceeded', async () => {
    // Usage at $81 — hard limit
    mockCosmosOps.getRepMonthlyCost.mockResolvedValue(81.50);

    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/message')
      .set('Authorization', 'Bearer token')
      .send({ message: 'Question' });

    expect(res.status).toBe(503);
    expect(res.body.error).toContain('limit');
  });
});

// ─────────────────────────────────────────────────────────────
// GET /api/chat/history/:sessionId
// ─────────────────────────────────────────────────────────────

describe('Chat Flow — Session History', () => {
  it('returns 200 and session data for an existing session', async () => {
    const mockSession = {
      sessionId: 'session-history-001',
      agentType: AgentType.CLIENT_FACING,
      repId: 'rep-001',
      clientId: 'client-001',
      startTime: new Date('2025-06-01T10:00:00Z'),
      endTime: null,
      status: 'ACTIVE',
      messages: [
        { role: 'user', content: 'Hello', timestamp: new Date() },
        { role: 'assistant', content: 'Hi there!', timestamp: new Date() },
      ],
      totalTokens: 50,
      totalCost: 0.00002,
    };

    mockCosmosOps.getAgentSession.mockResolvedValue(mockSession);

    const res = await (request(app) as unknown as { get: (url: string) => supertest.Test })
      .get('/api/chat/history/session-history-001')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(200);
    expect(res.body.sessionId).toBe('session-history-001');
    expect(res.body.messages).toHaveLength(2);
    expect(res.body.messages[0].role).toBe('user');
    expect(res.body.messages[1].role).toBe('assistant');
  });

  it('returns 404 for non-existent session', async () => {
    mockCosmosOps.getAgentSession.mockResolvedValue(null);

    const res = await (request(app) as unknown as { get: (url: string) => supertest.Test })
      .get('/api/chat/history/nonexistent-session-id')
      .set('Authorization', 'Bearer token');

    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────
// POST /api/chat/escalate
// ─────────────────────────────────────────────────────────────

describe('Chat Flow — Escalation Endpoint', () => {
  it('creates an escalation approval request and returns escalationId', async () => {
    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/escalate')
      .set('Authorization', 'Bearer token')
      .send({
        sessionId: 'session-001',
        reason: 'I want to change my risk profile',
        message: 'Please contact me about updating my investment strategy.',
      });

    expect(res.status).toBe(200);
    expect(res.body.escalationId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.message).toContain('advisor');
    expect(mockCosmosOps.createApprovalRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        agentType: AgentType.CLIENT_FACING,
        action: 'CLIENT_ESCALATION',
        priority: 'HIGH',
        status: 'PENDING',
      })
    );
  });

  it('returns 400 when sessionId is missing', async () => {
    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/escalate')
      .set('Authorization', 'Bearer token')
      .send({ reason: 'Help needed' }); // missing sessionId

    expect(res.status).toBe(400);
  });

  it('returns 400 when reason is missing', async () => {
    const res = await (request(app) as unknown as { post: (url: string) => supertest.Test })
      .post('/api/chat/escalate')
      .set('Authorization', 'Bearer token')
      .send({ sessionId: 'session-001' }); // missing reason

    expect(res.status).toBe(400);
  });
});
