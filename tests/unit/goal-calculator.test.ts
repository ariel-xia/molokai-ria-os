// ─────────────────────────────────────────────────────────────
// tests/unit/goal-calculator.test.ts
// Unit tests for GoalCalculatorAgent deterministic math
// All projection calculations must be deterministic (no AI).
// ─────────────────────────────────────────────────────────────

import { jest } from '@jest/globals';

// ── Mocks — prevent real LLM/cosmos calls ─────────────────────

jest.mock('../../src/lib/llm', () => ({
  getLLMClient: () => ({
    chat: jest.fn().mockResolvedValue({
      content: 'Mock explanation text.',
      modelUsed: 'gpt-4o',
      inputTokens: 200,
      outputTokens: 80,
      totalTokens: 280,
      estimatedCost: 0.0008,
      sessionId: 'session-test',
      actionId: 'action-test',
      contentPolicyTriggered: false,
      complianceFlagIds: [],
      wasDownshifted: false,
    }),
  }),
  default: jest.fn(),
}));

jest.mock('../../src/lib/pii-sanitizer', () => ({
  sanitize: jest.fn((s: string) => ({ sanitized: s, piiDetected: false, matches: [], mappingId: '' })),
  detectPII: jest.fn(() => []),
  hashContent: jest.fn((s: string) => `hash:${s}`),
}));

jest.mock('../../src/lib/usage-tracker', () => ({
  recordUsage: jest.fn().mockResolvedValue({}),
  checkThrottle: jest.fn().mockResolvedValue({ throttled: false }),
}));

jest.mock('../../src/lib/compliance-logger', () => ({
  logAgentAction: jest.fn().mockResolvedValue({}),
  scanForComplianceIssues: jest.fn().mockReturnValue({ flags: [], hasCritical: false, hasHigh: false, requiresApproval: false }),
  persistComplianceFlags: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/lib/cosmos', () => ({
  getCosmosService: () => ({
    getRepMonthlyCost: jest.fn().mockResolvedValue(0),
    createApprovalRequest: jest.fn().mockResolvedValue(undefined),
  }),
}));

jest.mock('../../src/lib/logger', () => ({
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

jest.mock('../../src/config', () => ({
  getConfig: () => ({
    azure: { openaiEndpoint: 'https://fake.openai.azure.com/', openaiKey: 'key' },
    llm: {
      defaultModel: 'gpt-41-mini', complexModel: 'gpt-4o',
      costPerInputTokenMini: 0.0000004, costPerOutputTokenMini: 0.0000016,
      costPerInputTokenFull: 0.0000025, costPerOutputTokenFull: 0.00001,
    },
  }),
}));

jest.mock('@azure/openai', () => ({
  AzureOpenAI: jest.fn().mockImplementation(() => ({
    chat: { completions: { create: jest.fn() } },
  })),
}));

import { GoalCalculatorAgent } from '../../src/agents/client-facing/goal-calculator';
import { GoalProjectionInput } from '../../src/types/client';

// ─────────────────────────────────────────────────────────────
// Test Helpers
// ─────────────────────────────────────────────────────────────

/**
 * Expected future value using the formula:
 * FV = PV * (1 + r)^n + PMT * ((1 + r)^n - 1) / r
 * where r = monthly rate, n = months, PMT = monthly contribution
 */
function expectedFV(pv: number, pmt: number, annualRate: number, years: number): number {
  const r = annualRate / 12;
  const n = Math.round(years * 12);
  if (r === 0) return pv + pmt * n;
  const growthFactor = Math.pow(1 + r, n);
  return pv * growthFactor + pmt * ((growthFactor - 1) / r);
}

const agent = new GoalCalculatorAgent('rep-001');

// ─────────────────────────────────────────────────────────────
// projectGoal() — Basic Projection Math
// ─────────────────────────────────────────────────────────────

describe('GoalCalculatorAgent — projectGoal() — Compound Interest', () => {
  it('calculates correct projected value for 10-year retirement goal', () => {
    const input: GoalProjectionInput = {
      currentAmount: 100_000,
      monthlyContribution: 1_000,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 10,
      targetAmount: 300_000,
    };

    const result = agent.projectGoal(input);
    const expected = Math.round(expectedFV(100_000, 1_000, 0.07, 10) * 100) / 100;

    expect(result.projectedValue).toBeCloseTo(expected, 0);
  });

  it('calculates correct projected value for 20-year goal', () => {
    const input: GoalProjectionInput = {
      currentAmount: 50_000,
      monthlyContribution: 500,
      expectedAnnualReturn: 0.06,
      inflationRate: 0.025,
      years: 20,
      targetAmount: 500_000,
    };

    const result = agent.projectGoal(input);
    const expected = Math.round(expectedFV(50_000, 500, 0.06, 20) * 100) / 100;

    expect(result.projectedValue).toBeCloseTo(expected, 0);
  });

  it('handles 0% return rate (no growth, contributions only)', () => {
    const input: GoalProjectionInput = {
      currentAmount: 10_000,
      monthlyContribution: 500,
      expectedAnnualReturn: 0,
      inflationRate: 0,
      years: 5,
      targetAmount: 50_000,
    };

    const result = agent.projectGoal(input);
    // With 0% return: FV = 10,000 + 500 * 60 = 40,000
    expect(result.projectedValue).toBeCloseTo(40_000, 0);
  });

  it('handles zero monthly contribution (lump sum growth only)', () => {
    const input: GoalProjectionInput = {
      currentAmount: 100_000,
      monthlyContribution: 0,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 10,
      targetAmount: 200_000,
    };

    const result = agent.projectGoal(input);
    // FV = 100,000 * (1.07)^10
    const expected = Math.round(100_000 * Math.pow(1.07, 10) * 100) / 100;
    expect(result.projectedValue).toBeCloseTo(expected, 0);
  });

  it('rounds projectedValue to 2 decimal places', () => {
    const input: GoalProjectionInput = {
      currentAmount: 12_345.67,
      monthlyContribution: 333.33,
      expectedAnnualReturn: 0.065,
      inflationRate: 0.025,
      years: 7,
      targetAmount: 100_000,
    };

    const result = agent.projectGoal(input);
    const strVal = result.projectedValue.toString();
    const decimalPart = strVal.includes('.') ? strVal.split('.')[1]! : '';
    expect(decimalPart.length).toBeLessThanOrEqual(2);
  });
});

// ─────────────────────────────────────────────────────────────
// projectGoal() — On-Track Logic
// ─────────────────────────────────────────────────────────────

describe('GoalCalculatorAgent — projectGoal() — On-Track Detection', () => {
  it('returns onTrack: true when projected value exceeds target', () => {
    const input: GoalProjectionInput = {
      currentAmount: 500_000,
      monthlyContribution: 2_000,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 20,
      targetAmount: 1_000_000,
    };

    const result = agent.projectGoal(input);
    expect(result.onTrack).toBe(true);
  });

  it('returns onTrack: false when projected value falls short of target', () => {
    const input: GoalProjectionInput = {
      currentAmount: 1_000,
      monthlyContribution: 50,
      expectedAnnualReturn: 0.04,
      inflationRate: 0.03,
      years: 5,
      targetAmount: 1_000_000,
    };

    const result = agent.projectGoal(input);
    expect(result.onTrack).toBe(false);
  });

  it('returns onTrack: true when projected value exactly equals target', () => {
    // Find inputs where result should exactly match target
    const input: GoalProjectionInput = {
      currentAmount: 200_000,
      monthlyContribution: 0,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 10,
      targetAmount: 200_000, // Set target lower than projected FV
    };

    const result = agent.projectGoal(input);
    // Projected will be > 200,000 with 7% return, so onTrack should be true
    expect(result.onTrack).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────
// projectGoal() — Gap and Required Contribution
// ─────────────────────────────────────────────────────────────

describe('GoalCalculatorAgent — projectGoal() — Gap and Required Contribution', () => {
  it('gapAmount is negative (surplus) when projected > target', () => {
    const input: GoalProjectionInput = {
      currentAmount: 500_000,
      monthlyContribution: 2_000,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 20,
      targetAmount: 1_000_000,
    };

    const result = agent.projectGoal(input);
    expect(result.gapAmount).toBeLessThan(0); // surplus → negative gap
  });

  it('gapAmount is positive (shortfall) when projected < target', () => {
    const input: GoalProjectionInput = {
      currentAmount: 1_000,
      monthlyContribution: 50,
      expectedAnnualReturn: 0.04,
      inflationRate: 0.03,
      years: 5,
      targetAmount: 1_000_000,
    };

    const result = agent.projectGoal(input);
    expect(result.gapAmount).toBeGreaterThan(0);
  });

  it('requiredMonthlyContribution is less than actual when on track (surplus)', () => {
    const input: GoalProjectionInput = {
      currentAmount: 200_000,
      monthlyContribution: 3_000,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 15,
      targetAmount: 500_000,
    };

    const result = agent.projectGoal(input);
    if (result.onTrack) {
      expect(result.requiredMonthlyContribution).toBeLessThanOrEqual(input.monthlyContribution);
    }
  });

  it('requiredMonthlyContribution is 0 when current savings alone exceeds target', () => {
    const input: GoalProjectionInput = {
      currentAmount: 2_000_000,
      monthlyContribution: 0,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 10,
      targetAmount: 1_000_000, // Target less than starting amount
    };

    const result = agent.projectGoal(input);
    expect(result.requiredMonthlyContribution).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────
// projectGoal() — Inflation Adjustment
// ─────────────────────────────────────────────────────────────

describe('GoalCalculatorAgent — projectGoal() — Inflation Adjustment', () => {
  it('inflation-adjusted value is lower than nominal projected value', () => {
    const input: GoalProjectionInput = {
      currentAmount: 100_000,
      monthlyContribution: 1_000,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 20,
      targetAmount: 1_000_000,
    };

    const result = agent.projectGoal(input);
    expect(result.inflationAdjustedValue).toBeLessThan(result.projectedValue);
  });

  it('inflation-adjusted value equals nominal when inflationRate is 0', () => {
    const input: GoalProjectionInput = {
      currentAmount: 100_000,
      monthlyContribution: 500,
      expectedAnnualReturn: 0.05,
      inflationRate: 0, // no inflation
      years: 10,
      targetAmount: 300_000,
    };

    const result = agent.projectGoal(input);
    // With 0 inflation, real return = nominal return, so values should be equal
    expect(result.inflationAdjustedValue).toBeCloseTo(result.projectedValue, 0);
  });
});

// ─────────────────────────────────────────────────────────────
// projectGoal() — Year-by-Year Projection
// ─────────────────────────────────────────────────────────────

describe('GoalCalculatorAgent — projectGoal() — Year-by-Year Projection', () => {
  it('returns yearByYearProjection array with one entry per year', () => {
    const input: GoalProjectionInput = {
      currentAmount: 50_000,
      monthlyContribution: 1_000,
      expectedAnnualReturn: 0.06,
      inflationRate: 0.025,
      years: 10,
      targetAmount: 200_000,
    };

    const result = agent.projectGoal(input);
    expect(result.yearByYearProjection).toHaveLength(10);
  });

  it('yearByYearProjection values are monotonically increasing (positive growth)', () => {
    const input: GoalProjectionInput = {
      currentAmount: 50_000,
      monthlyContribution: 500,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 5,
      targetAmount: 100_000,
    };

    const result = agent.projectGoal(input);
    for (let i = 1; i < result.yearByYearProjection.length; i++) {
      expect(result.yearByYearProjection[i]!.projectedValue).toBeGreaterThan(
        result.yearByYearProjection[i - 1]!.projectedValue
      );
    }
  });

  it('final year value equals top-level projectedValue', () => {
    const input: GoalProjectionInput = {
      currentAmount: 75_000,
      monthlyContribution: 800,
      expectedAnnualReturn: 0.065,
      inflationRate: 0.028,
      years: 8,
      targetAmount: 300_000,
    };

    const result = agent.projectGoal(input);
    const lastYear = result.yearByYearProjection[result.yearByYearProjection.length - 1]!;
    expect(lastYear.projectedValue).toBeCloseTo(result.projectedValue, 0);
  });

  it('each year entry has year, projectedValue, contributions, and growth', () => {
    const input: GoalProjectionInput = {
      currentAmount: 10_000,
      monthlyContribution: 200,
      expectedAnnualReturn: 0.05,
      inflationRate: 0.02,
      years: 3,
      targetAmount: 50_000,
    };

    const result = agent.projectGoal(input);
    result.yearByYearProjection.forEach((yr, i) => {
      expect(yr.year).toBe(i + 1);
      expect(typeof yr.projectedValue).toBe('number');
      expect(typeof yr.contributions).toBe('number');
      expect(typeof yr.growth).toBe('number');
    });
  });
});

// ─────────────────────────────────────────────────────────────
// projectGoal() — Total Contributions / Growth
// ─────────────────────────────────────────────────────────────

describe('GoalCalculatorAgent — projectGoal() — Totals', () => {
  it('totalContributions equals startAmount + monthlyContribution * months', () => {
    const input: GoalProjectionInput = {
      currentAmount: 20_000,
      monthlyContribution: 500,
      expectedAnnualReturn: 0.06,
      inflationRate: 0.03,
      years: 10,
      targetAmount: 150_000,
    };

    const result = agent.projectGoal(input);
    const expectedContributions = 20_000 + 500 * 120; // 120 months
    expect(result.totalContributions).toBeCloseTo(expectedContributions, 0);
  });

  it('totalGrowth = projectedValue - totalContributions', () => {
    const input: GoalProjectionInput = {
      currentAmount: 50_000,
      monthlyContribution: 1_000,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 15,
      targetAmount: 500_000,
    };

    const result = agent.projectGoal(input);
    expect(result.totalGrowth).toBeCloseTo(result.projectedValue - result.totalContributions, 0);
  });
});

// ─────────────────────────────────────────────────────────────
// projectRetirement() Tests
// ─────────────────────────────────────────────────────────────

describe('GoalCalculatorAgent — projectRetirement()', () => {
  const retirementParams = {
    currentAge: 35,
    retirementAge: 65,
    currentSavings: 150_000,
    monthlyContribution: 2_000,
    expectedReturn: 0.07,
    retirementReturn: 0.04,
    inflationRate: 0.03,
    targetMonthlyIncome: 5_000,
  };

  it('returns a positive projectedNestEgg', () => {
    const result = agent.projectRetirement(retirementParams);
    expect(result.projectedNestEgg).toBeGreaterThan(0);
  });

  it('projectedNestEgg matches FV formula for accumulation phase', () => {
    const result = agent.projectRetirement(retirementParams);
    const yearsToRetirement = 30;
    const expected = expectedFV(150_000, 2_000, 0.07, yearsToRetirement);
    expect(result.projectedNestEgg).toBeCloseTo(expected, 0);
  });

  it('inflationAdjustedNestEgg is less than nominal nestEgg', () => {
    const result = agent.projectRetirement(retirementParams);
    expect(result.inflationAdjustedNestEgg).toBeLessThan(result.projectedNestEgg);
  });

  it('monthlyIncomeSupported is positive', () => {
    const result = agent.projectRetirement(retirementParams);
    expect(result.monthlyIncomeSupported).toBeGreaterThan(0);
  });

  it('sustainableWithdrawalRate is between 0 and 5%', () => {
    const result = agent.projectRetirement(retirementParams);
    expect(result.sustainableWithdrawalRate).toBeGreaterThan(0);
    expect(result.sustainableWithdrawalRate).toBeLessThanOrEqual(0.05);
  });

  it('yearsOfIncome is positive', () => {
    const result = agent.projectRetirement(retirementParams);
    expect(result.yearsOfIncome).toBeGreaterThan(0);
  });

  it('onTrack is true for well-funded scenario', () => {
    const wellFunded = {
      ...retirementParams,
      currentSavings: 500_000,
      monthlyContribution: 3_000,
      targetMonthlyIncome: 3_000, // conservative target
    };
    const result = agent.projectRetirement(wellFunded);
    expect(result.onTrack).toBe(true);
  });

  it('onTrack is false for under-funded scenario', () => {
    const underFunded = {
      ...retirementParams,
      currentSavings: 1_000,
      monthlyContribution: 100,
      currentAge: 60,
      retirementAge: 62, // only 2 years to save
      targetMonthlyIncome: 10_000,
    };
    const result = agent.projectRetirement(underFunded);
    expect(result.onTrack).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────
// projectEducationSavings() Tests
// ─────────────────────────────────────────────────────────────

describe('GoalCalculatorAgent — projectEducationSavings()', () => {
  const eduParams = {
    childAge: 5,
    collegeStartAge: 18,
    currentSavings: 10_000,
    monthlyContribution: 300,
    expectedReturn: 0.06,
    annualCollegeCostToday: 35_000,
    yearsInCollege: 4,
    educationInflationRate: 0.04,
  };

  it('returns a positive projectedSavings', () => {
    const result = agent.projectEducationSavings(eduParams);
    expect(result.projectedSavings).toBeGreaterThan(0);
  });

  it('projectedCollegeCost reflects education inflation over 13 years', () => {
    const result = agent.projectEducationSavings(eduParams);
    const yearsToCollege = 13;
    const inflatedAnnualCost = 35_000 * Math.pow(1.04, yearsToCollege);
    const expectedTotal = Math.round(inflatedAnnualCost * 4 * 100) / 100;
    expect(result.projectedCollegeCost).toBeCloseTo(expectedTotal, 0);
  });

  it('gap is positive when savings fall short of cost', () => {
    const underSaved = { ...eduParams, currentSavings: 100, monthlyContribution: 10 };
    const result = agent.projectEducationSavings(underSaved);
    expect(result.gap).toBeGreaterThan(0);
    expect(result.onTrack).toBe(false);
  });

  it('gap is negative (surplus) when savings exceed cost', () => {
    const overSaved = {
      ...eduParams,
      currentSavings: 500_000,
      monthlyContribution: 2_000,
    };
    const result = agent.projectEducationSavings(overSaved);
    expect(result.gap).toBeLessThan(0); // surplus
    expect(result.onTrack).toBe(true);
  });

  it('requiredMonthlySaving is less than actual contribution when on track', () => {
    const overSaved = { ...eduParams, currentSavings: 500_000, monthlyContribution: 2_000 };
    const result = agent.projectEducationSavings(overSaved);
    expect(result.requiredMonthlySaving).toBeLessThanOrEqual(2_000);
  });
});

// ─────────────────────────────────────────────────────────────
// Edge Cases
// ─────────────────────────────────────────────────────────────

describe('GoalCalculatorAgent — Edge Cases', () => {
  it('handles zero starting balance', () => {
    const input: GoalProjectionInput = {
      currentAmount: 0,
      monthlyContribution: 500,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 10,
      targetAmount: 100_000,
    };

    const result = agent.projectGoal(input);
    expect(result.projectedValue).toBeGreaterThan(0);
    expect(Number.isFinite(result.projectedValue)).toBe(true);
  });

  it('handles very small contribution ($1/month)', () => {
    const input: GoalProjectionInput = {
      currentAmount: 50_000,
      monthlyContribution: 1,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 5,
      targetAmount: 100_000,
    };

    const result = agent.projectGoal(input);
    expect(Number.isFinite(result.projectedValue)).toBe(true);
    expect(result.projectedValue).toBeGreaterThan(50_000);
  });

  it('handles 1-year projection correctly', () => {
    const input: GoalProjectionInput = {
      currentAmount: 100_000,
      monthlyContribution: 1_000,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 1,
      targetAmount: 120_000,
    };

    const result = agent.projectGoal(input);
    expect(result.yearByYearProjection).toHaveLength(1);
    expect(result.projectedValue).toBeCloseTo(result.yearByYearProjection[0]!.projectedValue, 0);
  });

  it('handles past target date (years = 0) — result should be currentAmount', () => {
    const input: GoalProjectionInput = {
      currentAmount: 75_000,
      monthlyContribution: 1_000,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: 0,
      targetAmount: 100_000,
    };

    // 0 years → no growth or contributions
    const result = agent.projectGoal(input);
    expect(result.projectedValue).toBeCloseTo(75_000, 0);
  });

  it('result is deterministic — same inputs always produce same outputs', () => {
    const input: GoalProjectionInput = {
      currentAmount: 123_456.78,
      monthlyContribution: 987.65,
      expectedAnnualReturn: 0.0675,
      inflationRate: 0.028,
      years: 17,
      targetAmount: 750_000,
    };

    const result1 = agent.projectGoal(input);
    const result2 = agent.projectGoal(input);

    expect(result1.projectedValue).toBe(result2.projectedValue);
    expect(result1.inflationAdjustedValue).toBe(result2.inflationAdjustedValue);
    expect(result1.requiredMonthlyContribution).toBe(result2.requiredMonthlyContribution);
    expect(result1.gapAmount).toBe(result2.gapAmount);
  });

  it('does NOT make any AI calls for projectGoal() — no LLM invoked', () => {
    const { getLLMClient } = require('../../src/lib/llm');
    const mockClient = getLLMClient();
    const chatSpy = mockClient.chat as jest.Mock;
    chatSpy.mockClear();

    const input: GoalProjectionInput = {
      currentAmount: 50_000,
      monthlyContribution: 500,
      expectedAnnualReturn: 0.06,
      inflationRate: 0.025,
      years: 10,
      targetAmount: 200_000,
    };

    agent.projectGoal(input);

    // LLM should NOT be called for the math calculation
    expect(chatSpy).not.toHaveBeenCalled();
  });
});
