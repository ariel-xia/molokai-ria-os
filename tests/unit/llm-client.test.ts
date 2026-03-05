// ─────────────────────────────────────────────────────────────
// tests/unit/llm-client.test.ts
// Unit tests for MolokaiLLMClient
// ─────────────────────────────────────────────────────────────

import { jest } from '@jest/globals';

// ── Mocks — must be declared before imports ───────────────────

// Mock config
jest.mock('../../src/config', () => ({
  getConfig: () => ({
    azure: {
      openaiEndpoint: 'https://fake-oai.openai.azure.com/',
      openaiKey: 'fake-key',
    },
    llm: {
      defaultModel: 'gpt-41-mini',
      complexModel: 'gpt-4o',
      costPerInputTokenMini: 0.0000004,
      costPerOutputTokenMini: 0.0000016,
      costPerInputTokenFull: 0.0000025,
      costPerOutputTokenFull: 0.00001,
    },
  }),
}));

// Mock Azure OpenAI SDK
const mockCreate = jest.fn();
jest.mock('@azure/openai', () => ({
  AzureOpenAI: jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: mockCreate,
      },
    },
  })),
}));

// Mock PII sanitizer
const mockSanitize = jest.fn();
jest.mock('../../src/lib/pii-sanitizer', () => ({
  sanitize: mockSanitize,
  detectPII: jest.fn(() => []),
  hashContent: jest.fn((s: string) => `hash:${s.length}`),
}));

// Mock usage tracker
const mockRecordUsage = jest.fn();
const mockCheckThrottle = jest.fn();
jest.mock('../../src/lib/usage-tracker', () => ({
  recordUsage: mockRecordUsage,
  checkThrottle: mockCheckThrottle,
}));

// Mock compliance logger
const mockLogAgentAction = jest.fn();
const mockScanForComplianceIssues = jest.fn();
const mockPersistComplianceFlags = jest.fn();
jest.mock('../../src/lib/compliance-logger', () => ({
  logAgentAction: mockLogAgentAction,
  scanForComplianceIssues: mockScanForComplianceIssues,
  persistComplianceFlags: mockPersistComplianceFlags,
}));

// Mock Cosmos service
const mockCreateApprovalRequest = jest.fn();
jest.mock('../../src/lib/cosmos', () => ({
  getCosmosService: () => ({
    createApprovalRequest: mockCreateApprovalRequest,
    getRepMonthlyCost: jest.fn().mockResolvedValue(0),
  }),
}));

// Mock logger
jest.mock('../../src/lib/logger', () => ({
  default: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

// ── Test imports ──────────────────────────────────────────────

import { MolokaiLLMClient, LLMCallParams } from '../../src/lib/llm';
import { AgentType } from '../../src/types/agent';
import { ModelTier } from '../../src/config/models';

// ── Test helpers ──────────────────────────────────────────────

const makeCompletionResponse = (content: string, inputTokens = 100, outputTokens = 50) => ({
  choices: [{ message: { content } }],
  usage: {
    prompt_tokens: inputTokens,
    completion_tokens: outputTokens,
  },
});

const baseParams: LLMCallParams = {
  messages: [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'What is my portfolio value?' },
  ],
  agentType: AgentType.CLIENT_FACING,
  repId: 'rep-001',
  firmId: 'firm-001',
  sessionId: 'session-001',
  clientId: 'client-001',
};

// ── Setup ─────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();

  // Default: sanitizer returns content unchanged
  mockSanitize.mockImplementation((text: string) => ({
    sanitized: text,
    original: text,
    matches: [],
    piiDetected: false,
    mappingId: '',
  }));

  // Default: no throttle
  mockCheckThrottle.mockResolvedValue({ throttled: false });

  // Default: no compliance flags
  mockScanForComplianceIssues.mockReturnValue({ flags: [], hasCritical: false, hasHigh: false, requiresApproval: false });

  // Default: successful usage record
  mockRecordUsage.mockResolvedValue({});
  mockLogAgentAction.mockResolvedValue({});
  mockPersistComplianceFlags.mockResolvedValue(undefined);
});

// ─────────────────────────────────────────────────────────────
// PII Sanitization Tests
// ─────────────────────────────────────────────────────────────

describe('MolokaiLLMClient — PII Sanitization', () => {
  let client: MolokaiLLMClient;

  beforeEach(() => {
    client = new MolokaiLLMClient();
    mockCreate.mockResolvedValue(makeCompletionResponse('Your portfolio is healthy.'));
  });

  it('calls sanitize() on every message before sending to Azure OpenAI', async () => {
    const params: LLMCallParams = {
      ...baseParams,
      messages: [
        { role: 'system', content: 'You are an assistant.' },
        { role: 'user', content: 'My SSN is 123-45-6789' },
      ],
    };

    await client.chat(params);

    // sanitize should be called once per message
    expect(mockSanitize).toHaveBeenCalledTimes(2);
    expect(mockSanitize).toHaveBeenCalledWith('My SSN is 123-45-6789');
  });

  it('sends sanitized content (not original) to the Azure OpenAI API', async () => {
    mockSanitize.mockImplementation((text: string) => {
      if (text.includes('123-45-6789')) {
        return {
          sanitized: 'My SSN is [REDACTED_SSN]',
          original: text,
          matches: [{ type: 'SSN', value: '123-45-6789', placeholder: '[REDACTED_SSN]', startIndex: 10, endIndex: 21 }],
          piiDetected: true,
          mappingId: 'mapping-001',
        };
      }
      return { sanitized: text, original: text, matches: [], piiDetected: false, mappingId: '' };
    });

    const params: LLMCallParams = {
      ...baseParams,
      messages: [
        { role: 'user', content: 'My SSN is 123-45-6789' },
      ],
    };

    await client.chat(params);

    const callArgs = mockCreate.mock.calls[0]![0] as { messages: Array<{ role: string; content: string }> };
    const sentMessage = callArgs.messages.find((m: { role: string; content: string }) => m.role === 'user');
    expect(sentMessage?.content).toBe('My SSN is [REDACTED_SSN]');
    expect(sentMessage?.content).not.toContain('123-45-6789');
  });

  it('handles multiple PII types in a single message', async () => {
    const text = 'SSN: 123-45-6789, email: john@example.com, phone: 555-123-4567';

    mockSanitize.mockReturnValueOnce({
      sanitized: 'SSN: [REDACTED_SSN], email: [REDACTED_EMAIL], phone: [REDACTED_PHONE]',
      original: text,
      matches: [
        { type: 'SSN', value: '123-45-6789', placeholder: '[REDACTED_SSN]', startIndex: 5, endIndex: 16 },
        { type: 'EMAIL', value: 'john@example.com', placeholder: '[REDACTED_EMAIL]', startIndex: 25, endIndex: 41 },
        { type: 'PHONE', value: '555-123-4567', placeholder: '[REDACTED_PHONE]', startIndex: 50, endIndex: 62 },
      ],
      piiDetected: true,
      mappingId: 'mapping-002',
    });

    const params: LLMCallParams = {
      ...baseParams,
      messages: [{ role: 'user', content: text }],
    };

    await client.chat(params);

    const callArgs = mockCreate.mock.calls[0]![0] as { messages: Array<{ role: string; content: string }> };
    const sentContent = callArgs.messages[0]!.content;
    expect(sentContent).not.toContain('123-45-6789');
    expect(sentContent).not.toContain('john@example.com');
    expect(sentContent).not.toContain('555-123-4567');
    expect(sentContent).toContain('[REDACTED_SSN]');
    expect(sentContent).toContain('[REDACTED_EMAIL]');
    expect(sentContent).toContain('[REDACTED_PHONE]');
  });

  it('passes clean content through without modification', async () => {
    const cleanMessage = 'What is my portfolio balance?';

    mockSanitize.mockReturnValueOnce({
      sanitized: cleanMessage,
      original: cleanMessage,
      matches: [],
      piiDetected: false,
      mappingId: '',
    });

    const params: LLMCallParams = {
      ...baseParams,
      messages: [{ role: 'user', content: cleanMessage }],
    };

    await client.chat(params);

    const callArgs = mockCreate.mock.calls[0]![0] as { messages: Array<{ role: string; content: string }> };
    expect(callArgs.messages[0]!.content).toBe(cleanMessage);
  });
});

// ─────────────────────────────────────────────────────────────
// Model Selection Tests
// ─────────────────────────────────────────────────────────────

describe('MolokaiLLMClient — Model Selection', () => {
  let client: MolokaiLLMClient;

  beforeEach(() => {
    client = new MolokaiLLMClient();
    mockCreate.mockResolvedValue(makeCompletionResponse('Response'));
  });

  it('uses COMPLEX tier model (gpt-4o) for FRONT_OFFICE agents by default', async () => {
    await client.chat({ ...baseParams, agentType: AgentType.FRONT_OFFICE });

    const callArgs = mockCreate.mock.calls[0]![0] as { model: string };
    expect(callArgs.model).toBe('gpt-4o');
  });

  it('uses ROUTING tier model (gpt-41-mini) for COMPLIANCE agents by default', async () => {
    await client.chat({ ...baseParams, agentType: AgentType.COMPLIANCE });

    const callArgs = mockCreate.mock.calls[0]![0] as { model: string };
    expect(callArgs.model).toBe('gpt-41-mini');
  });

  it('respects an explicit tier override to downgrade model', async () => {
    await client.chat({
      ...baseParams,
      agentType: AgentType.FRONT_OFFICE,
      tier: ModelTier.ROUTING, // force cheapest tier
    });

    const callArgs = mockCreate.mock.calls[0]![0] as { model: string };
    expect(callArgs.model).toBe('gpt-41-mini');
  });

  it('respects an explicit tier override to upgrade model', async () => {
    await client.chat({
      ...baseParams,
      agentType: AgentType.BACK_OFFICE,
      tier: ModelTier.COMPLEX, // force complex tier
    });

    const callArgs = mockCreate.mock.calls[0]![0] as { model: string };
    expect(callArgs.model).toBe('gpt-4o');
  });

  it('uses downshifted model when throttle returns downshift decision', async () => {
    mockCheckThrottle.mockResolvedValue({
      throttled: false,
      downshift: {
        originalModel: 'gpt-4o',
        downshiftedModel: 'gpt-41-mini',
        reason: 'AT_SOFT_LIMIT',
        currentCost: 62.40,
        threshold: 60.00,
      },
    });

    const result = await client.chat({ ...baseParams, agentType: AgentType.FRONT_OFFICE });

    const callArgs = mockCreate.mock.calls[0]![0] as { model: string };
    expect(callArgs.model).toBe('gpt-41-mini');
    expect(result.wasDownshifted).toBe(true);
    expect(result.modelUsed).toBe('gpt-41-mini');
  });

  it('reports wasDownshifted: false when no downshift occurred', async () => {
    mockCheckThrottle.mockResolvedValue({ throttled: false });

    const result = await client.chat({ ...baseParams, agentType: AgentType.CLIENT_FACING });

    expect(result.wasDownshifted).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// Cost Tracking Tests
// ─────────────────────────────────────────────────────────────

describe('MolokaiLLMClient — Cost Tracking', () => {
  let client: MolokaiLLMClient;

  beforeEach(() => {
    client = new MolokaiLLMClient();
  });

  it('calls recordUsage() with correct token counts after a successful call', async () => {
    mockCreate.mockResolvedValue(makeCompletionResponse('Hello', 250, 75));

    await client.chat(baseParams);

    expect(mockRecordUsage).toHaveBeenCalledTimes(1);
    const recordCall = mockRecordUsage.mock.calls[0]![0] as {
      repId: string;
      firmId: string;
      inputTokens: number;
      outputTokens: number;
    };
    expect(recordCall.repId).toBe('rep-001');
    expect(recordCall.firmId).toBe('firm-001');
    expect(recordCall.inputTokens).toBe(250);
    expect(recordCall.outputTokens).toBe(75);
  });

  it('returns correct cost estimate in result', async () => {
    // Mini model: $0.0000004 input, $0.0000016 output
    // 1000 input tokens * 0.0000004 = 0.0004
    // 500 output tokens * 0.0000016 = 0.0008
    // Total = 0.0012
    mockCreate.mockResolvedValue(makeCompletionResponse('Reply', 1000, 500));

    // Force ROUTING tier (mini model)
    const result = await client.chat({
      ...baseParams,
      agentType: AgentType.COMPLIANCE,
      tier: ModelTier.ROUTING,
    });

    expect(result.estimatedCost).toBeCloseTo(0.0012, 6);
  });

  it('returns correct total token count', async () => {
    mockCreate.mockResolvedValue(makeCompletionResponse('Reply', 300, 150));

    const result = await client.chat(baseParams);

    expect(result.totalTokens).toBe(450);
    expect(result.inputTokens).toBe(300);
    expect(result.outputTokens).toBe(150);
  });

  it('passes sessionId and repId to recordUsage', async () => {
    mockCreate.mockResolvedValue(makeCompletionResponse('Hello', 100, 50));

    await client.chat({
      ...baseParams,
      repId: 'rep-specific-001',
      sessionId: 'test-session-xyz',
    });

    const recordCall = mockRecordUsage.mock.calls[0]![0] as { repId: string; sessionId: string };
    expect(recordCall.repId).toBe('rep-specific-001');
    expect(recordCall.sessionId).toBe('test-session-xyz');
  });
});

// ─────────────────────────────────────────────────────────────
// Throttle / Hard Limit Enforcement Tests
// ─────────────────────────────────────────────────────────────

describe('MolokaiLLMClient — Throttle Enforcement', () => {
  let client: MolokaiLLMClient;

  beforeEach(() => {
    client = new MolokaiLLMClient();
  });

  it('throws an error when hard limit is reached (throttled: true, no queue)', async () => {
    mockCheckThrottle.mockResolvedValue({
      throttled: true,
      errorMessage: 'Usage limit reached. Current spend: $81.50 of $80 limit.',
    });

    await expect(client.chat(baseParams)).rejects.toThrow('Usage limit reached');
  });

  it('does NOT throw when throttled with queueRequest: true', async () => {
    mockCheckThrottle.mockResolvedValue({
      throttled: true,
      queueRequest: true,
      reason: 'Monthly usage nearing hard limit. Non-urgent requests are queued.',
    });
    mockCreate.mockResolvedValue(makeCompletionResponse('Hello'));

    // queueRequest means we still proceed — no throw
    await expect(client.chat(baseParams)).resolves.toBeDefined();
  });

  it('does not call Azure OpenAI when hard limit is reached', async () => {
    mockCheckThrottle.mockResolvedValue({
      throttled: true,
      errorMessage: 'Usage limit reached.',
    });

    try {
      await client.chat(baseParams);
    } catch (_) {
      // expected
    }

    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('still calls Azure OpenAI when soft limit triggers downshift (throttled: false)', async () => {
    mockCheckThrottle.mockResolvedValue({
      throttled: false,
      downshift: {
        originalModel: 'gpt-4o',
        downshiftedModel: 'gpt-41-mini',
        reason: 'AT_SOFT_LIMIT',
        currentCost: 62.00,
        threshold: 60.00,
      },
    });
    mockCreate.mockResolvedValue(makeCompletionResponse('Downshifted response'));

    const result = await client.chat(baseParams);

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(result.wasDownshifted).toBe(true);
    expect(result.content).toBe('Downshifted response');
  });

  it('propagates the errorMessage from throttle decision in thrown error', async () => {
    const expectedMsg = 'Usage limit reached. Current spend: $82.00 of $80 limit.';
    mockCheckThrottle.mockResolvedValue({
      throttled: true,
      errorMessage: expectedMsg,
    });

    await expect(client.chat(baseParams)).rejects.toThrow(expectedMsg);
  });
});

// ─────────────────────────────────────────────────────────────
// Content Policy (Investment Advice Filtering) Tests
// ─────────────────────────────────────────────────────────────

describe('MolokaiLLMClient — Content Policy', () => {
  let client: MolokaiLLMClient;

  beforeEach(() => {
    client = new MolokaiLLMClient();
  });

  it('triggers content policy and creates approval request for explicit buy instruction', async () => {
    mockCreate.mockResolvedValue(
      makeCompletionResponse('You should buy these shares immediately.')
    );
    mockCreateApprovalRequest.mockResolvedValue(undefined);

    const result = await client.chat(baseParams);

    expect(result.contentPolicyTriggered).toBe(true);
    expect(result.approvalRequestId).toBeDefined();
    expect(result.content).toContain('[This response requires advisor approval');
    expect(result.content).not.toContain('buy these shares');
  });

  it('triggers content policy for "I recommend buying" language', async () => {
    mockCreate.mockResolvedValue(
      makeCompletionResponse('I recommend buying this ETF as soon as possible.')
    );
    mockCreateApprovalRequest.mockResolvedValue(undefined);

    const result = await client.chat(baseParams);

    expect(result.contentPolicyTriggered).toBe(true);
    expect(result.approvalRequestId).toBeDefined();
  });

  it('triggers content policy for guaranteed return language', async () => {
    mockCreate.mockResolvedValue(
      makeCompletionResponse('This fund has a guaranteed return of 8% annually.')
    );
    mockCreateApprovalRequest.mockResolvedValue(undefined);

    const result = await client.chat(baseParams);

    expect(result.contentPolicyTriggered).toBe(true);
  });

  it('does NOT trigger content policy for safe portfolio explanation', async () => {
    mockCreate.mockResolvedValue(
      makeCompletionResponse('Your portfolio is diversified across equities and bonds.')
    );

    const result = await client.chat(baseParams);

    expect(result.contentPolicyTriggered).toBe(false);
    expect(result.approvalRequestId).toBeUndefined();
    expect(result.content).toBe('Your portfolio is diversified across equities and bonds.');
  });

  it('calls createApprovalRequest in Cosmos when policy triggers', async () => {
    mockCreate.mockResolvedValue(
      makeCompletionResponse('You should sell your position in tech stocks.')
    );
    mockCreateApprovalRequest.mockResolvedValue(undefined);

    await client.chat({
      ...baseParams,
      clientId: 'client-special-001',
    });

    expect(mockCreateApprovalRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        agentType: AgentType.CLIENT_FACING,
        repId: 'rep-001',
        clientId: 'client-special-001',
        status: 'PENDING',
      })
    );
  });

  it('includes the approval request ID in the content placeholder message', async () => {
    const fakeRequestId = 'approval-uuid-test-001';
    // The createApprovalRequest is called but result comes from uuidv4 inside the method
    // We can't easily mock uuidv4, so we just verify the format
    mockCreate.mockResolvedValue(
      makeCompletionResponse('You should sell your stocks now.')
    );
    mockCreateApprovalRequest.mockResolvedValue(undefined);

    const result = await client.chat(baseParams);

    expect(result.content).toMatch(/Approval request ID: [0-9a-f-]{36}/);
  });
});

// ─────────────────────────────────────────────────────────────
// Retry Logic Tests
// ─────────────────────────────────────────────────────────────

describe('MolokaiLLMClient — Retry Logic', () => {
  let client: MolokaiLLMClient;

  beforeEach(() => {
    client = new MolokaiLLMClient();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('retries on 429 rate limit error and succeeds on second attempt', async () => {
    const rateLimitError = Object.assign(new Error('Rate limited'), { status: 429 });
    mockCreate
      .mockRejectedValueOnce(rateLimitError)
      .mockResolvedValueOnce(makeCompletionResponse('Success after retry'));

    const resultPromise = client.chat(baseParams);

    // Allow retry timers to fire
    await jest.runAllTimersAsync();

    const result = await resultPromise;
    expect(result.content).toBe('Success after retry');
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('retries on 500 server error', async () => {
    const serverError = Object.assign(new Error('Internal server error'), { status: 500 });
    mockCreate
      .mockRejectedValueOnce(serverError)
      .mockResolvedValueOnce(makeCompletionResponse('OK'));

    const resultPromise = client.chat(baseParams);
    await jest.runAllTimersAsync();

    const result = await resultPromise;
    expect(result.content).toBe('OK');
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });

  it('does NOT retry on 400 bad request (client error)', async () => {
    const badRequestError = Object.assign(new Error('Bad request'), { status: 400 });
    mockCreate.mockRejectedValueOnce(badRequestError);

    await expect(client.chat(baseParams)).rejects.toThrow('Bad request');
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('does NOT retry on 401 unauthorized', async () => {
    const authError = Object.assign(new Error('Unauthorized'), { status: 401 });
    mockCreate.mockRejectedValueOnce(authError);

    await expect(client.chat(baseParams)).rejects.toThrow('Unauthorized');
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it('throws after exhausting 3 retry attempts', async () => {
    const serverError = Object.assign(new Error('Persistent failure'), { status: 503 });
    mockCreate.mockRejectedValue(serverError);

    const resultPromise = client.chat(baseParams);
    await jest.runAllTimersAsync();

    await expect(resultPromise).rejects.toThrow('Persistent failure');
    expect(mockCreate).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
  });
});

// ─────────────────────────────────────────────────────────────
// Compliance Logging Tests
// ─────────────────────────────────────────────────────────────

describe('MolokaiLLMClient — Compliance Logging', () => {
  let client: MolokaiLLMClient;

  beforeEach(() => {
    client = new MolokaiLLMClient();
    mockCreate.mockResolvedValue(makeCompletionResponse('Safe response.'));
  });

  it('calls logAgentAction() after every successful LLM call', async () => {
    await client.chat(baseParams);

    expect(mockLogAgentAction).toHaveBeenCalledTimes(1);
  });

  it('passes repId, sessionId, and model to logAgentAction', async () => {
    await client.chat({
      ...baseParams,
      repId: 'rep-log-test',
      sessionId: 'session-log-test',
    });

    const logCall = mockLogAgentAction.mock.calls[0]![0] as {
      repId: string;
      sessionId: string;
      modelUsed: string;
    };
    expect(logCall.repId).toBe('rep-log-test');
    expect(logCall.sessionId).toBe('session-log-test');
    expect(logCall.modelUsed).toBeDefined();
  });

  it('calls scanForComplianceIssues() on LLM output', async () => {
    await client.chat(baseParams);

    expect(mockScanForComplianceIssues).toHaveBeenCalledTimes(1);
  });

  it('persists compliance flags when scan returns flags', async () => {
    const testFlag = {
      flagId: 'flag-001',
      severity: 'HIGH' as const,
      type: 'PROHIBITED_LANGUAGE' as const,
      source: 'LLM_CLIENT_FACING',
      content: 'guaranteed return',
      context: 'test context',
      detectedAt: new Date(),
      repId: 'rep-001',
    };

    mockScanForComplianceIssues.mockReturnValue({
      flags: [testFlag],
      hasCritical: false,
      hasHigh: true,
      requiresApproval: true,
    });

    const result = await client.chat(baseParams);

    expect(mockPersistComplianceFlags).toHaveBeenCalledWith([testFlag]);
    expect(result.complianceFlagIds).toContain('flag-001');
  });

  it('does not call persistComplianceFlags when scan returns no flags', async () => {
    mockScanForComplianceIssues.mockReturnValue({
      flags: [],
      hasCritical: false,
      hasHigh: false,
      requiresApproval: false,
    });

    await client.chat(baseParams);

    expect(mockPersistComplianceFlags).not.toHaveBeenCalled();
  });

  it('sets approvalStatus to AUTO when no content policy triggered', async () => {
    await client.chat(baseParams);

    const logCall = mockLogAgentAction.mock.calls[0]![0] as { approvalStatus: string };
    expect(logCall.approvalStatus).toBe('AUTO');
  });

  it('sets approvalStatus to PENDING when content policy triggered', async () => {
    mockCreate.mockResolvedValue(makeCompletionResponse('You should sell your shares now.'));
    mockCreateApprovalRequest.mockResolvedValue(undefined);

    await client.chat(baseParams);

    const logCall = mockLogAgentAction.mock.calls[0]![0] as { approvalStatus: string };
    expect(logCall.approvalStatus).toBe('PENDING');
  });
});

// ─────────────────────────────────────────────────────────────
// Return Value Structure Tests
// ─────────────────────────────────────────────────────────────

describe('MolokaiLLMClient — Return Value', () => {
  let client: MolokaiLLMClient;

  beforeEach(() => {
    client = new MolokaiLLMClient();
    mockCreate.mockResolvedValue(makeCompletionResponse('The answer is 42.', 200, 60));
  });

  it('returns all required fields in LLMCallResult', async () => {
    const result = await client.chat(baseParams);

    expect(result).toMatchObject({
      content: expect.any(String),
      modelUsed: expect.any(String),
      inputTokens: expect.any(Number),
      outputTokens: expect.any(Number),
      totalTokens: expect.any(Number),
      estimatedCost: expect.any(Number),
      sessionId: 'session-001',
      actionId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      contentPolicyTriggered: false,
      complianceFlagIds: expect.any(Array),
      wasDownshifted: false,
    });
  });

  it('returns the content from the LLM response', async () => {
    const result = await client.chat(baseParams);
    expect(result.content).toBe('The answer is 42.');
  });

  it('generates a unique actionId (UUID) for each call', async () => {
    const [result1, result2] = await Promise.all([
      client.chat(baseParams),
      client.chat({ ...baseParams, sessionId: 'session-002' }),
    ]);

    expect(result1.actionId).toBeDefined();
    expect(result2.actionId).toBeDefined();
    expect(result1.actionId).not.toBe(result2.actionId);
  });
});
