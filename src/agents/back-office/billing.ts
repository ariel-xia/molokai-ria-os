// ─────────────────────────────────────────────────────────────
// src/agents/back-office/billing.ts
// Billing agent — fee calculation, invoice data, billing summary
// ─────────────────────────────────────────────────────────────

import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import { getHubSpotService } from '../../lib/hubspot';
import logger from '../../lib/logger';

interface FeeSchedule {
  clientId: string;
  feeType: 'AUM_BASED' | 'FLAT' | 'HOURLY' | 'HYBRID';
  aumRate?: number; // annual rate as decimal, e.g. 0.01 = 1%
  flatFee?: number; // annual flat fee
  billingFrequency: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
  minimumFee?: number;
}

interface InvoiceData {
  clientId: string;
  period: string; // YYYY-MM or YYYY-Q1 etc
  aum: number;
  feeType: string;
  grossFee: number;
  minimumApplied: boolean;
  finalFee: number;
  daysInPeriod: number;
  generatedAt: Date;
}

export class BillingAgent extends BaseAgent {
  constructor(repId: string) {
    super(AgentType.BACK_OFFICE, repId);
  }

  async processRequest(input: string, context: TaskContext): Promise<AgentResponse> {
    const sanitized = this.sanitizeInput(input);

    const output = await this.callLLM({
      messages: [
        {
          role: 'system',
          content: `You are a billing assistant for a registered investment advisor firm.
Help calculate fees, generate billing summaries, and explain fee structures.
Always be accurate with numbers. Do not make recommendations beyond fee calculations.`,
        },
        { role: 'user', content: sanitized },
      ],
      context,
      tier: ModelTier.STANDARD,
      action: 'BILLING_ASSIST',
    });

    return this.buildResponse(output);
  }

  /**
   * Calculate fee for a client based on their AUM and fee schedule.
   * Pure deterministic math — no LLM involved.
   */
  calculateFee(schedule: FeeSchedule, currentAUM: number, periodDays: number): InvoiceData {
    const now = new Date();
    const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    let grossFee = 0;
    const daysPerYear = 365;

    if (schedule.feeType === 'AUM_BASED' && schedule.aumRate) {
      // Pro-rate to the period
      const annualFee = currentAUM * schedule.aumRate;
      grossFee = (annualFee / daysPerYear) * periodDays;
    } else if (schedule.feeType === 'FLAT' && schedule.flatFee) {
      grossFee = (schedule.flatFee / daysPerYear) * periodDays;
    } else if (schedule.feeType === 'HYBRID' && schedule.aumRate && schedule.flatFee) {
      const aumComponent = (currentAUM * schedule.aumRate / daysPerYear) * periodDays;
      const flatComponent = (schedule.flatFee / daysPerYear) * periodDays;
      grossFee = aumComponent + flatComponent;
    }

    const minimumApplied = !!(schedule.minimumFee && grossFee < schedule.minimumFee);
    const finalFee = minimumApplied ? schedule.minimumFee! : grossFee;

    return {
      clientId: schedule.clientId,
      period,
      aum: currentAUM,
      feeType: schedule.feeType,
      grossFee: Math.round(grossFee * 100) / 100,
      minimumApplied,
      finalFee: Math.round(finalFee * 100) / 100,
      daysInPeriod: periodDays,
      generatedAt: now,
    };
  }

  /**
   * Generate a billing summary for a rep's entire book, pending advisor approval.
   */
  async generateBillingSummary(
    clientInvoices: InvoiceData[],
    context: TaskContext,
  ): Promise<AgentResponse> {
    const totalFees = clientInvoices.reduce((sum, inv) => sum + inv.finalFee, 0);
    const totalAUM = clientInvoices.reduce((sum, inv) => sum + inv.aum, 0);

    const summaryData = clientInvoices.map((inv) => ({
      clientId: inv.clientId,
      period: inv.period,
      aum: `$${inv.aum.toLocaleString()}`,
      fee: `$${inv.finalFee.toFixed(2)}`,
      feeType: inv.feeType,
      minimumApplied: inv.minimumApplied ? 'Yes' : 'No',
    }));

    const output = await this.callLLM({
      messages: [
        {
          role: 'system',
          content: 'You are a billing assistant. Generate a professional billing summary for advisor review.',
        },
        {
          role: 'user',
          content: `Generate a professional billing summary for advisor review and approval.

BILLING DATA:
Total Clients: ${clientInvoices.length}
Total AUM: $${totalAUM.toLocaleString()}
Total Fees This Period: $${totalFees.toFixed(2)}

CLIENT BREAKDOWN:
${JSON.stringify(summaryData, null, 2)}

Create a concise billing summary with:
1. Period overview (total fees, total AUM, effective blended rate)
2. Client-by-client table
3. Minimum fee applications
4. Any items needing advisor attention

This is for internal review before invoicing clients.`,
        },
      ],
      context,
      tier: ModelTier.STANDARD,
      action: 'DRAFT_CORRESPONDENCE',
      forceApproval: true, // Billing always requires approval
    });

    return this.buildResponse(output);
  }
}
