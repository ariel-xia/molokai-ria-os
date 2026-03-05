// ─────────────────────────────────────────────────────────────
// src/agents/client-facing/goal-calculator.ts
// Deterministic goal projection calculator — NOT AI for math.
// LLM is used only to generate natural language explanations.
// ─────────────────────────────────────────────────────────────

import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import { GoalProjectionInput, GoalProjectionResult } from '../../types/client';

export class GoalCalculatorAgent extends BaseAgent {
  constructor(repId: string = 'system') {
    super(AgentType.CLIENT_FACING, repId);
  }

  async processRequest(input: string, context: TaskContext): Promise<AgentResponse> {
    // Parse projection parameters from natural language if needed
    // For programmatic use, call projectGoal() directly
    const output = await this.callLLM({
      messages: [
        { role: 'system', content: 'You are a goal planning assistant. Help clients understand their financial goals progress using the provided projections.' },
        { role: 'user', content: this.sanitizeInput(input) },
      ],
      context,
      tier: ModelTier.CLIENT_FACING,
      action: 'GOAL_EXPLANATION',
    });
    return this.buildResponse(output);
  }

  /**
   * Deterministic future value calculation.
   * Uses compound interest with monthly contributions.
   * No AI involved — pure math.
   *
   * Formula: FV = PV * (1 + r)^n + PMT * [((1 + r)^n - 1) / r]
   * Where r = monthly rate, n = months, PMT = monthly contribution
   */
  projectGoal(params: GoalProjectionInput): GoalProjectionResult {
    const {
      currentAmount,
      monthlyContribution,
      expectedAnnualReturn,
      inflationRate,
      years,
      targetAmount,
    } = params;

    const monthlyRate = expectedAnnualReturn / 12;
    const months = Math.round(years * 12);
    const realReturnRate = (1 + expectedAnnualReturn) / (1 + inflationRate) - 1;
    const monthlyRealRate = realReturnRate / 12;

    // Nominal projection
    const projectedValue = this.futureValue(currentAmount, monthlyContribution, monthlyRate, months);

    // Inflation-adjusted projection
    const inflationAdjustedValue = this.futureValue(
      currentAmount,
      monthlyContribution,
      monthlyRealRate,
      months,
    );

    const totalContributions = currentAmount + monthlyContribution * months;
    const totalGrowth = projectedValue - totalContributions;
    const onTrack = projectedValue >= targetAmount;
    const gapAmount = targetAmount - projectedValue; // negative = surplus

    // Calculate required monthly contribution to hit target
    const requiredMonthlyContribution = this.requiredMonthlyContribution(
      currentAmount,
      targetAmount,
      monthlyRate,
      months,
    );

    // Year-by-year projection
    const yearByYearProjection = this.buildYearlyProjection(
      currentAmount,
      monthlyContribution,
      monthlyRate,
      years,
    );

    return {
      projectedValue: Math.round(projectedValue * 100) / 100,
      inflationAdjustedValue: Math.round(inflationAdjustedValue * 100) / 100,
      totalContributions: Math.round(totalContributions * 100) / 100,
      totalGrowth: Math.round(totalGrowth * 100) / 100,
      onTrack,
      gapAmount: Math.round(gapAmount * 100) / 100,
      requiredMonthlyContribution: Math.round(requiredMonthlyContribution * 100) / 100,
      yearByYearProjection,
    };
  }

  /**
   * Retirement projection with withdrawal phase.
   */
  projectRetirement(params: {
    currentAge: number;
    retirementAge: number;
    currentSavings: number;
    monthlyContribution: number;
    expectedReturn: number; // accumulation phase
    retirementReturn: number; // distribution phase
    inflationRate: number;
    targetMonthlyIncome: number; // in today's dollars
  }): {
    projectedNestEgg: number;
    inflationAdjustedNestEgg: number;
    monthlyIncomeSupported: number;
    yearsOfIncome: number;
    sustainableWithdrawalRate: number;
    onTrack: boolean;
  } {
    const yearsToRetirement = params.retirementAge - params.currentAge;
    const monthsToRetirement = yearsToRetirement * 12;
    const monthlyRate = params.expectedReturn / 12;

    const nestEgg = this.futureValue(
      params.currentSavings,
      params.monthlyContribution,
      monthlyRate,
      monthsToRetirement,
    );

    // Inflation-adjust the target income
    const inflatedMonthlyIncome =
      params.targetMonthlyIncome * Math.pow(1 + params.inflationRate, yearsToRetirement);
    const annualIncomeNeeded = inflatedMonthlyIncome * 12;

    // Safe withdrawal rate (4% rule as baseline, adjusted for expected return)
    const sustainableWithdrawalRate = Math.min(params.retirementReturn * 0.8, 0.05);
    const monthlyIncomeSupported = (nestEgg * sustainableWithdrawalRate) / 12;

    // Years of income = how long nest egg lasts with withdrawals and growth
    const yearsOfIncome = this.yearsUntilDepletion(
      nestEgg,
      inflatedMonthlyIncome,
      params.retirementReturn / 12,
    );

    const inflationAdjustedNestEgg =
      nestEgg / Math.pow(1 + params.inflationRate, yearsToRetirement);

    return {
      projectedNestEgg: Math.round(nestEgg * 100) / 100,
      inflationAdjustedNestEgg: Math.round(inflationAdjustedNestEgg * 100) / 100,
      monthlyIncomeSupported: Math.round(monthlyIncomeSupported * 100) / 100,
      yearsOfIncome: Math.round(yearsOfIncome * 10) / 10,
      sustainableWithdrawalRate,
      onTrack: monthlyIncomeSupported >= annualIncomeNeeded / 12,
    };
  }

  /**
   * Education savings calculator.
   */
  projectEducationSavings(params: {
    childAge: number;
    collegeStartAge: number;
    currentSavings: number;
    monthlyContribution: number;
    expectedReturn: number;
    annualCollegeCostToday: number;
    yearsInCollege: number;
    educationInflationRate: number;
  }): {
    projectedSavings: number;
    projectedCollegeCost: number;
    gap: number;
    requiredMonthlySaving: number;
    onTrack: boolean;
  } {
    const yearsToCollege = params.collegeStartAge - params.childAge;
    const monthsToCollege = yearsToCollege * 12;
    const monthlyRate = params.expectedReturn / 12;

    const projectedSavings = this.futureValue(
      params.currentSavings,
      params.monthlyContribution,
      monthlyRate,
      monthsToCollege,
    );

    // Project college cost with education inflation
    const projectedCollegeCostPerYear =
      params.annualCollegeCostToday * Math.pow(1 + params.educationInflationRate, yearsToCollege);
    const totalProjectedCollegeCost = projectedCollegeCostPerYear * params.yearsInCollege;

    const gap = totalProjectedCollegeCost - projectedSavings;
    const requiredMonthlySaving = this.requiredMonthlyContribution(
      params.currentSavings,
      totalProjectedCollegeCost,
      monthlyRate,
      monthsToCollege,
    );

    return {
      projectedSavings: Math.round(projectedSavings * 100) / 100,
      projectedCollegeCost: Math.round(totalProjectedCollegeCost * 100) / 100,
      gap: Math.round(gap * 100) / 100,
      requiredMonthlySaving: Math.round(requiredMonthlySaving * 100) / 100,
      onTrack: projectedSavings >= totalProjectedCollegeCost,
    };
  }

  /**
   * Generate a natural language explanation of a projection using LLM.
   * This is the ONLY place LLM touches goal calculations.
   */
  async explainProjection(
    projection: GoalProjectionResult,
    goalName: string,
    context: TaskContext,
  ): Promise<string> {
    const result = await this.callLLM({
      messages: [
        {
          role: 'system',
          content: `You are explaining a financial goal projection to a client. 
Be clear, encouraging, and factual. Use plain English.
Do not give investment advice. Do not suggest specific investments.
Always add: "These projections are for illustrative purposes only and are not guaranteed."`,
        },
        {
          role: 'user',
          content: `Explain this goal projection for "${goalName}" in plain language:

Projected Value: $${projection.projectedValue.toLocaleString()}
Target Amount: $${(projection.projectedValue - projection.gapAmount).toLocaleString()}
On Track: ${projection.onTrack}
Gap/Surplus: $${Math.abs(projection.gapAmount).toLocaleString()} (${projection.gapAmount < 0 ? 'surplus' : 'shortfall'})
Required Monthly if off-track: $${projection.requiredMonthlyContribution.toLocaleString()}
Inflation-Adjusted Value: $${projection.inflationAdjustedValue.toLocaleString()}

Keep the explanation to 2-3 paragraphs, conversational tone.`,
        },
      ],
      context,
      tier: ModelTier.CLIENT_FACING,
      maxTokens: 512,
      temperature: 0.4,
      action: 'GOAL_EXPLANATION',
    });

    return result.output;
  }

  // ── Math helpers ──────────────────────────────────────────

  private futureValue(
    presentValue: number,
    monthlyContribution: number,
    monthlyRate: number,
    months: number,
  ): number {
    if (monthlyRate === 0) {
      return presentValue + monthlyContribution * months;
    }
    const growthFactor = Math.pow(1 + monthlyRate, months);
    const pvGrowth = presentValue * growthFactor;
    const contributionGrowth = monthlyContribution * ((growthFactor - 1) / monthlyRate);
    return pvGrowth + contributionGrowth;
  }

  private requiredMonthlyContribution(
    presentValue: number,
    targetValue: number,
    monthlyRate: number,
    months: number,
  ): number {
    if (monthlyRate === 0) {
      return Math.max(0, (targetValue - presentValue) / months);
    }
    const growthFactor = Math.pow(1 + monthlyRate, months);
    const pvFV = presentValue * growthFactor;
    const needed = Math.max(0, targetValue - pvFV);
    if (needed === 0) return 0;
    return needed / ((growthFactor - 1) / monthlyRate);
  }

  private yearsUntilDepletion(
    balance: number,
    monthlyWithdrawal: number,
    monthlyReturn: number,
  ): number {
    if (monthlyWithdrawal <= 0) return Infinity;
    if (monthlyReturn >= monthlyWithdrawal / balance) return Infinity; // never depletes

    let b = balance;
    let months = 0;
    const maxMonths = 100 * 12;

    while (b > 0 && months < maxMonths) {
      b = b * (1 + monthlyReturn) - monthlyWithdrawal;
      months++;
    }

    return months / 12;
  }

  private buildYearlyProjection(
    start: number,
    monthlyContribution: number,
    monthlyRate: number,
    years: number,
  ): GoalProjectionResult['yearByYearProjection'] {
    const result: GoalProjectionResult['yearByYearProjection'] = [];
    let balance = start;

    for (let year = 1; year <= Math.ceil(years); year++) {
      const prevBalance = balance;
      const yearlyContributions = monthlyContribution * 12;
      const monthsThisYear = year <= Math.floor(years) ? 12 : Math.round((years % 1) * 12);

      balance = this.futureValue(balance, monthlyContribution, monthlyRate, monthsThisYear);
      const growth = balance - prevBalance - yearlyContributions;

      result.push({
        year,
        projectedValue: Math.round(balance * 100) / 100,
        contributions: Math.round(yearlyContributions * 100) / 100,
        growth: Math.round(growth * 100) / 100,
      });
    }

    return result;
  }
}
