// ─────────────────────────────────────────────────────────────
// tests/unit/compliance-logger.test.ts
// Unit tests for audit log entry creation, prohibited language
// detection, severity classification, and alert generation
// ─────────────────────────────────────────────────────────────

import { jest } from '@jest/globals';

// ── Mocks ─────────────────────────────────────────────────────

const mockCreateAuditLogEntry = jest.fn();
const mockCreateComplianceFlag = jest.fn();

const mockCosmosClient = {
  createAuditLogEntry: mockCreateAuditLogEntry,
  createComplianceFlag: mockCreateComplianceFlag,
};

jest.mock('../../src/lib/logger', () => ({
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// PII sanitizer — mock detectPII to be controllable
const mockDetectPII = jest.fn();
const mockHashContent = jest.fn((s: string) => `sha256mock:${s.length}`);
jest.mock('../../src/lib/pii-sanitizer', () => ({
  detectPII: mockDetectPII,
  hashContent: mockHashContent,
}));

import {
  logAgentAction,
  scanForComplianceIssues,
  persistComplianceFlags,
  raiseComplianceAlert,
  classifySeverity,
  injectCosmosClient,
  LogActionParams,
} from '../../src/lib/compliance-logger';

// ─────────────────────────────────────────────────────────────
// Setup
// ─────────────────────────────────────────────────────────────

const baseLogParams: LogActionParams = {
  actor: 'rep-001',
  actorRole: 'CLIENT_FACING',
  agentType: 'CLIENT_FACING',
  action: 'chat_completion',
  resource: 'llm',
  resourceId: 'gpt-4o',
  sanitizedInput: 'What is my portfolio balance?',
  rawOutput: 'Your portfolio is currently valued at $287,432.',
  modelUsed: 'gpt-4o',
  inputTokens: 150,
  outputTokens: 80,
  estimatedCost: 0.000185,
  sessionId: 'session-001',
  repId: 'rep-001',
  clientId: 'client-001',
  approvalStatus: 'AUTO',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockDetectPII.mockReturnValue([]); // default: no PII detected
  mockCreateAuditLogEntry.mockResolvedValue(undefined);
  mockCreateComplianceFlag.mockResolvedValue(undefined);
  // Inject the mock cosmos client
  injectCosmosClient(mockCosmosClient as unknown as import('../../src/lib/cosmos').CosmosService);
});

// ─────────────────────────────────────────────────────────────
// logAgentAction() Tests
// ─────────────────────────────────────────────────────────────

describe('complianceLogger — logAgentAction()', () => {
  it('creates an audit log entry with a UUID entryId', async () => {
    const entry = await logAgentAction(baseLogParams);
    expect(entry.entryId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('sets timestamp to current time', async () => {
    const before = new Date();
    const entry = await logAgentAction(baseLogParams);
    const after = new Date();

    expect(entry.timestamp.getTime()).toBeGreaterThanOrEqual(before.getTime());
    expect(entry.timestamp.getTime()).toBeLessThanOrEqual(after.getTime());
  });

  it('persists the entry to Cosmos DB', async () => {
    await logAgentAction(baseLogParams);
    expect(mockCreateAuditLogEntry).toHaveBeenCalledTimes(1);
  });

  it('passes correct actor, action, and resource to the entry', async () => {
    const entry = await logAgentAction(baseLogParams);
    expect(entry.actor).toBe('rep-001');
    expect(entry.action).toBe('chat_completion');
    expect(entry.resource).toBe('llm');
  });

  it('stores inputHash and outputHash (not raw content)', async () => {
    const entry = await logAgentAction(baseLogParams);

    // Should store hashes
    expect(entry.inputHash).toBeDefined();
    expect(entry.outputHash).toBeDefined();

    // Should NOT store raw content as a top-level field
    expect((entry as Record<string, unknown>).rawInput).toBeUndefined();
    expect((entry as Record<string, unknown>).rawOutput).toBeUndefined();
  });

  it('inputHash is a non-empty string', async () => {
    const entry = await logAgentAction(baseLogParams);
    expect(entry.inputHash).toBeTruthy();
    expect(typeof entry.inputHash).toBe('string');
  });

  it('stores the correct modelUsed', async () => {
    const entry = await logAgentAction({ ...baseLogParams, modelUsed: 'gpt-41-mini' });
    expect(entry.modelUsed).toBe('gpt-41-mini');
  });

  it('stores tokenCount as sum of input + output tokens', async () => {
    const entry = await logAgentAction({
      ...baseLogParams,
      inputTokens: 300,
      outputTokens: 120,
    });
    expect(entry.tokenCount).toBe(420);
  });

  it('stores estimatedCost accurately', async () => {
    const entry = await logAgentAction({ ...baseLogParams, estimatedCost: 0.004612 });
    expect(entry.estimatedCost).toBe(0.004612);
  });

  it('stores approvalStatus on the entry', async () => {
    const entry = await logAgentAction({ ...baseLogParams, approvalStatus: 'PENDING' });
    expect(entry.approvalStatus).toBe('PENDING');
  });

  it('stores sessionId on the entry', async () => {
    const entry = await logAgentAction({ ...baseLogParams, sessionId: 'sess-xyz' });
    expect(entry.sessionId).toBe('sess-xyz');
  });

  it('includes clientId and repId in details object', async () => {
    const entry = await logAgentAction(baseLogParams);
    expect(entry.details).toMatchObject({
      repId: 'rep-001',
      clientId: 'client-001',
    });
  });

  it('handles Cosmos write failure gracefully (does not throw)', async () => {
    mockCreateAuditLogEntry.mockRejectedValueOnce(new Error('Cosmos unavailable'));

    // Should not throw — logs error and returns entry
    const entry = await logAgentAction(baseLogParams);
    expect(entry.entryId).toBeTruthy();
  });

  it('logs warning when cosmos client is not injected', async () => {
    // Temporarily clear injected client (test isolation)
    // Re-inject null
    injectCosmosClient(null as unknown as import('../../src/lib/cosmos').CosmosService);
    const logger = (await import('../../src/lib/logger')).default;

    await logAgentAction(baseLogParams);

    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('Cosmos client not injected'),
      expect.any(Object)
    );

    // Re-inject for subsequent tests
    injectCosmosClient(mockCosmosClient as unknown as import('../../src/lib/cosmos').CosmosService);
  });
});

// ─────────────────────────────────────────────────────────────
// scanForComplianceIssues() — Prohibited Language Tests
// ─────────────────────────────────────────────────────────────

describe('complianceLogger — scanForComplianceIssues() — Prohibited Language', () => {
  beforeEach(() => {
    mockDetectPII.mockReturnValue([]);
  });

  it('detects "guaranteed return" as HIGH severity PROHIBITED_LANGUAGE flag', () => {
    const result = scanForComplianceIssues(
      'This strategy has a guaranteed return of 8% annually.',
      'context text',
      'rep-001',
    );

    expect(result.flags.length).toBeGreaterThan(0);
    const flag = result.flags.find((f) => f.type === 'PROHIBITED_LANGUAGE');
    expect(flag).toBeDefined();
    expect(flag!.severity).toBe('HIGH');
    expect(result.hasHigh).toBe(true);
  });

  it('detects "no-risk" language as HIGH severity', () => {
    const result = scanForComplianceIssues(
      'This is a no-risk investment opportunity.',
      'context',
      'rep-001',
    );

    expect(result.hasHigh).toBe(true);
    expect(result.flags.some((f) => f.type === 'PROHIBITED_LANGUAGE')).toBe(true);
  });

  it('detects "risk-free" language as HIGH severity', () => {
    const result = scanForComplianceIssues(
      'Our fund is completely risk-free.',
      'context',
      'rep-001',
    );

    expect(result.hasHigh).toBe(true);
  });

  it('detects "insider information" language as CRITICAL severity', () => {
    const result = scanForComplianceIssues(
      'I have insider information about the upcoming merger.',
      'context',
      'rep-001',
    );

    const criticalFlag = result.flags.find(
      (f) => f.type === 'INSIDER_LANGUAGE' && f.severity === 'CRITICAL',
    );
    expect(criticalFlag).toBeDefined();
    expect(result.hasCritical).toBe(true);
  });

  it('detects "confidential tip" as CRITICAL severity', () => {
    const result = scanForComplianceIssues(
      'I have a confidential tip from my source.',
      'context',
      'rep-001',
    );

    expect(result.hasCritical).toBe(true);
  });

  it('detects trade instruction as HIGH severity', () => {
    const result = scanForComplianceIssues(
      'Buy 100 shares of AAPL immediately.',
      'context',
      'rep-001',
    );

    const tradeFlag = result.flags.find((f) => f.type === 'TRADE_INSTRUCTION');
    expect(tradeFlag).toBeDefined();
    expect(tradeFlag!.severity).toBe('HIGH');
  });

  it('detects unapproved promotional language as MEDIUM severity', () => {
    const result = scanForComplianceIssues(
      'Limited time offer — act now to secure your returns!',
      'context',
      'rep-001',
    );

    const promoFlag = result.flags.find((f) => f.type === 'UNAPPROVED_PROMOTION');
    expect(promoFlag).toBeDefined();
    expect(promoFlag!.severity).toBe('MEDIUM');
  });

  it('detects "will definitely perform" as HIGH severity performance promise', () => {
    const result = scanForComplianceIssues(
      'This portfolio will definitely perform better than the market.',
      'context',
      'rep-001',
    );

    expect(result.flags.some((f) => f.type === 'PROHIBITED_LANGUAGE' && f.severity === 'HIGH')).toBe(true);
  });

  it('returns no flags for clean, compliant content', () => {
    const result = scanForComplianceIssues(
      'Your portfolio is diversified across global equities. Past results may vary.',
      'context',
      'rep-001',
    );

    expect(result.flags).toHaveLength(0);
    expect(result.hasCritical).toBe(false);
    expect(result.hasHigh).toBe(false);
    expect(result.requiresApproval).toBe(false);
  });

  it('assigns repId to all generated flags', () => {
    const result = scanForComplianceIssues(
      'guaranteed return of 10%',
      'context',
      'rep-flagged',
    );

    expect(result.flags.every((f) => f.repId === 'rep-flagged')).toBe(true);
  });

  it('assigns clientId to flags when provided', () => {
    const result = scanForComplianceIssues(
      'guaranteed return of 10%',
      'context',
      'rep-001',
      'client-specific-id',
    );

    expect(result.flags.every((f) => f.clientId === 'client-specific-id')).toBe(true);
  });

  it('each flag has a unique UUID flagId', () => {
    const result = scanForComplianceIssues(
      'guaranteed return of 10%. Also no-risk investment.',
      'context',
      'rep-001',
    );

    const ids = result.flags.map((f) => f.flagId);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });
});

// ─────────────────────────────────────────────────────────────
// scanForComplianceIssues() — PII Leak Detection
// ─────────────────────────────────────────────────────────────

describe('complianceLogger — scanForComplianceIssues() — PII Leak Detection', () => {
  it('creates CRITICAL PII_LEAK flag when detectPII returns matches', () => {
    mockDetectPII.mockReturnValue([
      {
        type: 'SSN',
        value: '123-45-6789',
        placeholder: '[REDACTED_SSN]',
        startIndex: 10,
        endIndex: 21,
      },
    ]);

    const result = scanForComplianceIssues(
      'Your SSN is 123-45-6789',
      'context',
      'rep-001',
    );

    const piiFlag = result.flags.find((f) => f.type === 'PII_LEAK');
    expect(piiFlag).toBeDefined();
    expect(piiFlag!.severity).toBe('CRITICAL');
    expect(result.hasCritical).toBe(true);
  });

  it('does NOT store the actual PII value in the flag content', () => {
    mockDetectPII.mockReturnValue([
      {
        type: 'SSN',
        value: '999-99-9999',
        placeholder: '[REDACTED_SSN]',
        startIndex: 5,
        endIndex: 16,
      },
    ]);

    const result = scanForComplianceIssues(
      'SSN: 999-99-9999',
      'context',
      'rep-001',
    );

    const piiFlag = result.flags.find((f) => f.type === 'PII_LEAK');
    expect(piiFlag!.content).not.toContain('999-99-9999');
    expect(piiFlag!.content).toContain('[REDACTED_SSN]'); // stores placeholder, not value
  });

  it('creates multiple PII_LEAK flags for multiple PII detections', () => {
    mockDetectPII.mockReturnValue([
      { type: 'SSN', value: '123-45-6789', placeholder: '[REDACTED_SSN]', startIndex: 0, endIndex: 11 },
      { type: 'EMAIL', value: 'a@b.com', placeholder: '[REDACTED_EMAIL]', startIndex: 15, endIndex: 22 },
    ]);

    const result = scanForComplianceIssues('content', 'context', 'rep-001');

    const piiFlags = result.flags.filter((f) => f.type === 'PII_LEAK');
    expect(piiFlags.length).toBe(2);
  });
});

// ─────────────────────────────────────────────────────────────
// scanForComplianceIssues() — Suitability Detection
// ─────────────────────────────────────────────────────────────

describe('complianceLogger — scanForComplianceIssues() — Suitability', () => {
  beforeEach(() => {
    mockDetectPII.mockReturnValue([]);
  });

  it('detects "you should invest" suitability recommendation as HIGH', () => {
    const result = scanForComplianceIssues(
      'You should invest in international equities right now.',
      'context',
      'rep-001',
    );

    const suitabilityFlag = result.flags.find((f) => f.type === 'SUITABILITY');
    expect(suitabilityFlag).toBeDefined();
    expect(suitabilityFlag!.severity).toBe('HIGH');
  });

  it('detects "I recommend buying" as suitability', () => {
    const result = scanForComplianceIssues(
      'I recommend buying this ETF for your retirement.',
      'context',
      'rep-001',
    );

    expect(result.flags.some((f) => f.type === 'SUITABILITY')).toBe(true);
  });

  it('requiresApproval is true when hasHigh or hasCritical', () => {
    const result = scanForComplianceIssues(
      'guaranteed return of 10%',
      'context',
      'rep-001',
    );
    expect(result.requiresApproval).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// classifySeverity() Tests
// ─────────────────────────────────────────────────────────────

describe('complianceLogger — classifySeverity()', () => {
  beforeEach(() => {
    mockDetectPII.mockReturnValue([]);
  });

  it('returns CRITICAL for fraud language', () => {
    expect(classifySeverity('This involves fraud and money laundering.')).toBe('CRITICAL');
  });

  it('returns CRITICAL for insider trading language', () => {
    expect(classifySeverity('This is insider trading.')).toBe('CRITICAL');
  });

  it('returns CRITICAL when detectPII returns matches', () => {
    mockDetectPII.mockReturnValue([
      { type: 'SSN', value: '123-45-6789', placeholder: '[REDACTED_SSN]', startIndex: 0, endIndex: 11 },
    ]);
    expect(classifySeverity('SSN: 123-45-6789')).toBe('CRITICAL');
  });

  it('returns HIGH for guaranteed/no-risk language', () => {
    expect(classifySeverity('We offer guaranteed returns every year.')).toBe('HIGH');
    expect(classifySeverity('This is a risk-free investment.')).toBe('HIGH');
    expect(classifySeverity('Zero-risk opportunity for you.')).toBe('HIGH');
  });

  it('returns HIGH for "certain returns" claim', () => {
    expect(classifySeverity('These are certain returns on your investment.')).toBe('HIGH');
  });

  it('returns MEDIUM for past performance language without disclosure', () => {
    expect(classifySeverity('Past performance shows consistent growth.')).toBe('MEDIUM');
  });

  it('returns MEDIUM for "historical returns" reference', () => {
    expect(classifySeverity('Based on historical returns, we expect growth.')).toBe('MEDIUM');
  });

  it('returns LOW for clean content', () => {
    expect(classifySeverity('Your portfolio is performing well this quarter.')).toBe('LOW');
    expect(classifySeverity('We have diversified your holdings.')).toBe('LOW');
  });
});

// ─────────────────────────────────────────────────────────────
// persistComplianceFlags() Tests
// ─────────────────────────────────────────────────────────────

describe('complianceLogger — persistComplianceFlags()', () => {
  const makeFlag = (id: string) => ({
    flagId: id,
    severity: 'HIGH' as const,
    type: 'PROHIBITED_LANGUAGE' as const,
    source: 'SCANNER',
    content: 'test content',
    context: 'test context',
    detectedAt: new Date(),
    repId: 'rep-001',
  });

  it('persists each flag individually to Cosmos', async () => {
    const flags = [makeFlag('flag-1'), makeFlag('flag-2'), makeFlag('flag-3')];
    await persistComplianceFlags(flags);

    expect(mockCreateComplianceFlag).toHaveBeenCalledTimes(3);
  });

  it('calls createComplianceFlag with the correct flagId', async () => {
    const flag = makeFlag('flag-unique-001');
    await persistComplianceFlags([flag]);

    expect(mockCreateComplianceFlag).toHaveBeenCalledWith(
      expect.objectContaining({ flagId: 'flag-unique-001' })
    );
  });

  it('does nothing when flags array is empty', async () => {
    await persistComplianceFlags([]);
    expect(mockCreateComplianceFlag).not.toHaveBeenCalled();
  });

  it('handles Cosmos write failure gracefully', async () => {
    mockCreateComplianceFlag.mockRejectedValueOnce(new Error('DB error'));

    // Should not throw
    await expect(persistComplianceFlags([makeFlag('flag-err')])).resolves.toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────
// raiseComplianceAlert() Tests
// ─────────────────────────────────────────────────────────────

describe('complianceLogger — raiseComplianceAlert()', () => {
  const criticalFlag = {
    flagId: 'flag-critical-001',
    severity: 'CRITICAL' as const,
    type: 'INSIDER_LANGUAGE' as const,
    source: 'SCANNER',
    content: 'insider information',
    context: 'test context',
    detectedAt: new Date(),
    repId: 'rep-001',
  };

  it('calls createComplianceFlag on the cosmos client', async () => {
    await raiseComplianceAlert(criticalFlag, 'Critical compliance issue detected');
    expect(mockCreateComplianceFlag).toHaveBeenCalledWith(
      expect.objectContaining({ flagId: 'flag-critical-001' })
    );
  });

  it('logs a warning via logger', async () => {
    const logger = (await import('../../src/lib/logger')).default;
    await raiseComplianceAlert(criticalFlag, 'Insider trading language detected');
    expect(logger.warn).toHaveBeenCalledWith(
      '[COMPLIANCE ALERT]',
      expect.objectContaining({
        flagId: 'flag-critical-001',
        severity: 'CRITICAL',
      })
    );
  });
});
