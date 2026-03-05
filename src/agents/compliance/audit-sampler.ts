// ─────────────────────────────────────────────────────────────
// src/agents/compliance/audit-sampler.ts
// Audit sampling agent — random sample selection, compliance check,
// report generation per regulatory sampling requirements
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import { ComplianceScannerAgent, ScanReport } from './scanner';
import { getCosmosService } from '../../lib/cosmos';
import { getConfig } from '../../config';
import logger from '../../lib/logger';
import { AuditLogEntry } from '../../types/compliance';

export interface AuditSample {
  sampleId: string;
  period: string; // YYYY-MM
  sampledAt: Date;
  totalCommunications: number;
  sampleSize: number;
  samplingRate: number;
  sampledEntries: AuditLogEntry[];
  scanReports: ScanReport[];
  issuesFound: number;
  requiresEscalation: boolean;
}

export interface AuditReport {
  reportId: string;
  period: string;
  generatedAt: Date;
  generatedBy: string;
  sample: AuditSample;
  overallRating: 'SATISFACTORY' | 'NEEDS_ATTENTION' | 'REQUIRES_IMMEDIATE_ACTION';
  findings: string[];
  recommendations: string[];
  nextAuditDate: Date;
}

export class AuditSamplerAgent extends BaseAgent {
  constructor(repId: string = 'compliance-system') {
    super(AgentType.COMPLIANCE, repId);
  }

  async processRequest(input: string, context: TaskContext): Promise<AgentResponse> {
    const output = await this.callLLM({
      messages: [
        { role: 'system', content: 'You are an audit assistant. Help with compliance audit sampling and reporting.' },
        { role: 'user', content: this.sanitizeInput(input) },
      ],
      context,
      tier: ModelTier.ROUTING,
      action: 'AUDIT_ASSIST',
    });
    return this.buildResponse(output);
  }

  /**
   * Select a random sample of communications for a given period.
   * Sample size based on configured audit sampling rate (default 5%).
   */
  async selectSample(period: string, repId?: string): Promise<AuditSample> {
    const cfg = getConfig();
    const samplingRate = cfg.compliance.auditSamplingRate;

    const cosmos = getCosmosService();
    const startDate = new Date(`${period}-01`);
    const endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);

    // Fetch all audit log entries for the period
    const { entries, total } = await cosmos.queryAuditLog({
      actor: repId,
      startDate,
      endDate,
      limit: 10_000, // fetch all for sampling
    });

    const sampleSize = Math.max(5, Math.ceil(entries.length * samplingRate));
    const sampledEntries = this.randomSample(entries, sampleSize);

    logger.info('[AuditSampler] Sample selected', {
      period, total, sampleSize, samplingRate,
    });

    // Scan sampled entries for compliance issues
    const scanner = new ComplianceScannerAgent(this.repId);
    const scanReports: ScanReport[] = [];
    let issuesFound = 0;

    for (const entry of sampledEntries) {
      if (entry.action && entry.details) {
        const report = await scanner.scanText({
          content: JSON.stringify(entry.details),
          source: `AUDIT_SAMPLE_${period}`,
          repId: repId ?? entry.actor,
          agentActionId: entry.entryId,
          sessionId: entry.sessionId,
        });
        scanReports.push(report);
        issuesFound += report.totalFlags;
      }
    }

    return {
      sampleId: uuidv4(),
      period,
      sampledAt: new Date(),
      totalCommunications: total,
      sampleSize: sampledEntries.length,
      samplingRate,
      sampledEntries,
      scanReports,
      issuesFound,
      requiresEscalation: scanReports.some((r) => r.requiresImmediateAction),
    };
  }

  /**
   * Generate a full audit report from a sample.
   */
  async generateAuditReport(
    sample: AuditSample,
    context: TaskContext,
  ): Promise<AuditReport> {
    const overallRating = this.rateAuditResult(sample);
    const criticalCount = sample.scanReports.filter((r) => r.bySeverity.CRITICAL > 0).length;
    const highCount = sample.scanReports.filter((r) => r.bySeverity.HIGH > 0).length;

    // Use LLM to generate findings and recommendations narrative
    const narrativeOutput = await this.callLLM({
      messages: [
        {
          role: 'system',
          content: `You are a compliance auditor. Generate findings and recommendations based on audit data.
Be specific, actionable, and professional. Format recommendations as numbered list.
Do not speculate beyond the data provided.`,
        },
        {
          role: 'user',
          content: `Generate audit findings and recommendations for:

Period: ${sample.period}
Total communications reviewed: ${sample.totalCommunications}
Sample reviewed: ${sample.sampleSize} (${(sample.samplingRate * 100).toFixed(1)}%)
Issues found: ${sample.issuesFound}
Critical issues: ${criticalCount}
High-priority issues: ${highCount}
Overall rating: ${overallRating}

Issue breakdown:
${sample.scanReports.map((r) => `- ${r.targetSource}: ${r.totalFlags} flags (${r.summary})`).join('\n')}

Provide:
1. 3-5 specific findings (what was observed)
2. 3-5 actionable recommendations
Keep each finding/recommendation to 1-2 sentences.`,
        },
      ],
      context,
      tier: ModelTier.ROUTING,
      action: 'AUDIT_REPORT',
    });

    const nextAuditDate = new Date();
    nextAuditDate.setMonth(nextAuditDate.getMonth() + 1);

    const report: AuditReport = {
      reportId: uuidv4(),
      period: sample.period,
      generatedAt: new Date(),
      generatedBy: this.repId,
      sample,
      overallRating,
      findings: this.parseListFromLLMOutput(narrativeOutput.output, 'findings'),
      recommendations: this.parseListFromLLMOutput(narrativeOutput.output, 'recommendations'),
      nextAuditDate,
    };

    logger.info('[AuditSampler] Report generated', {
      reportId: report.reportId,
      period: sample.period,
      rating: overallRating,
    });

    return report;
  }

  private rateAuditResult(sample: AuditSample): AuditReport['overallRating'] {
    if (sample.requiresEscalation) return 'REQUIRES_IMMEDIATE_ACTION';
    const issueRate = sample.sampleSize > 0 ? sample.issuesFound / sample.sampleSize : 0;
    if (issueRate > 0.1) return 'NEEDS_ATTENTION';
    return 'SATISFACTORY';
  }

  private randomSample<T>(array: T[], size: number): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    return shuffled.slice(0, Math.min(size, shuffled.length));
  }

  private parseListFromLLMOutput(text: string, _section: string): string[] {
    const lines = text.split('\n');
    const items: string[] = [];
    for (const line of lines) {
      const trimmed = line.replace(/^\d+\.\s*/, '').replace(/^[-•]\s*/, '').trim();
      if (trimmed.length > 20) {
        items.push(trimmed);
      }
    }
    return items.slice(0, 5);
  }
}
