// ─────────────────────────────────────────────────────────────
// src/agents/compliance/scanner.ts
// Compliance scanning agent — text analysis, flag creation,
// severity classification, PII detection
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import {
  ComplianceFlag, ComplianceSeverity, ComplianceFlagType, PROHIBITED_PATTERNS,
} from '../../types/compliance';
import { detectPII } from '../../lib/pii-sanitizer';
import { persistComplianceFlags, raiseComplianceAlert } from '../../lib/compliance-logger';
import { getCosmosService } from '../../lib/cosmos';
import logger from '../../lib/logger';

export interface ScanTarget {
  content: string;
  source: string;
  repId: string;
  clientId?: string;
  agentActionId?: string;
  sessionId?: string;
}

export interface ScanReport {
  scanId: string;
  scannedAt: Date;
  targetSource: string;
  totalFlags: number;
  bySeverity: Record<ComplianceSeverity, number>;
  flags: ComplianceFlag[];
  requiresImmediateAction: boolean;
  summary: string;
}

export class ComplianceScannerAgent extends BaseAgent {
  constructor(repId: string = 'compliance-system') {
    super(AgentType.COMPLIANCE, repId);
  }

  async processRequest(input: string, context: TaskContext): Promise<AgentResponse> {
    const target: ScanTarget = {
      content: input,
      source: 'MANUAL_SCAN',
      repId: this.repId,
      clientId: context.clientId,
      sessionId: context.sessionId,
    };

    const report = await this.scanText(target);

    const output = await this.callLLM({
      messages: [
        { role: 'system', content: 'You are a compliance officer assistant. Summarize compliance scan results clearly.' },
        {
          role: 'user',
          content: `Summarize this compliance scan:
Flags found: ${report.totalFlags}
Critical: ${report.bySeverity.CRITICAL}, High: ${report.bySeverity.HIGH}
Medium: ${report.bySeverity.MEDIUM}, Low: ${report.bySeverity.LOW}
Requires immediate action: ${report.requiresImmediateAction}

Flag details:
${report.flags.map((f) => `- [${f.severity}] ${f.type}: ${f.content}`).join('\n')}

Provide a concise 2-3 sentence professional summary.`,
        },
      ],
      context,
      tier: ModelTier.ROUTING,
      action: 'COMPLIANCE_SCAN',
    });

    return this.buildResponse(output);
  }

  /**
   * Full compliance scan of a text block.
   * Returns structured ScanReport with all detected flags.
   */
  async scanText(target: ScanTarget): Promise<ScanReport> {
    const scanId = uuidv4();
    const flags: ComplianceFlag[] = [];

    // 1. Pattern-based prohibited language scan
    for (const prohibited of PROHIBITED_PATTERNS) {
      const regex = prohibited.pattern instanceof RegExp
        ? prohibited.pattern
        : new RegExp(prohibited.pattern, 'gi');
      regex.lastIndex = 0;

      let match: RegExpExecArray | null;
      while ((match = regex.exec(target.content)) !== null) {
        const contextStart = Math.max(0, match.index - 80);
        const contextEnd = Math.min(target.content.length, match.index + match[0].length + 80);

        flags.push({
          flagId: uuidv4(),
          severity: prohibited.severity,
          type: prohibited.category,
          source: target.source,
          content: match[0],
          context: target.content.substring(contextStart, contextEnd),
          detectedAt: new Date(),
          repId: target.repId,
          clientId: target.clientId,
          agentActionId: target.agentActionId,
          sessionId: target.sessionId,
        });
      }
      regex.lastIndex = 0;
    }

    // 2. PII detection (CRITICAL severity)
    const piiMatches = detectPII(target.content);
    for (const piiMatch of piiMatches) {
      flags.push({
        flagId: uuidv4(),
        severity: 'CRITICAL',
        type: 'PII_LEAK',
        source: target.source,
        content: piiMatch.placeholder, // store placeholder, not actual PII
        context: `PII type: ${piiMatch.type} detected at position ${piiMatch.startIndex}`,
        detectedAt: new Date(),
        repId: target.repId,
        clientId: target.clientId,
        agentActionId: target.agentActionId,
        sessionId: target.sessionId,
      });
    }

    // 3. Suitability patterns
    const suitabilityPatterns = [
      { pattern: /\byou should (invest|buy|sell|put your money in)\b/i, severity: 'HIGH' as ComplianceSeverity },
      { pattern: /\bi recommend (buying|selling|investing in)\b/i, severity: 'HIGH' as ComplianceSeverity },
      { pattern: /\bthe best (investment|option|choice) for you\b/i, severity: 'HIGH' as ComplianceSeverity },
      { pattern: /\bgiven your (situation|goals|risk), you should\b/i, severity: 'HIGH' as ComplianceSeverity },
    ];

    for (const { pattern, severity } of suitabilityPatterns) {
      pattern.lastIndex = 0;
      const match = target.content.match(pattern);
      if (match) {
        flags.push({
          flagId: uuidv4(),
          severity,
          type: 'SUITABILITY',
          source: target.source,
          content: match[0],
          context: target.content.substring(
            Math.max(0, (target.content.indexOf(match[0])) - 80),
            Math.min(target.content.length, (target.content.indexOf(match[0])) + match[0].length + 80),
          ),
          detectedAt: new Date(),
          repId: target.repId,
          clientId: target.clientId,
        });
      }
      pattern.lastIndex = 0;
    }

    // 4. Off-channel communication detection
    const offChannelPatterns = [
      /\btext me\s+(at|on)?\s+[\d\s()\-+]{7,}/i,
      /\bwhatsapp\b.*\bportfolio\b/i,
      /\bpersonal email\b.*\baccount\b/i,
    ];

    for (const pattern of offChannelPatterns) {
      if (pattern.test(target.content)) {
        flags.push({
          flagId: uuidv4(),
          severity: 'HIGH',
          type: 'OFF_CHANNEL',
          source: target.source,
          content: target.content.match(pattern)?.[0] ?? 'off-channel detected',
          context: target.content.substring(0, 200),
          detectedAt: new Date(),
          repId: target.repId,
          clientId: target.clientId,
        });
      }
    }

    // Build severity summary
    const bySeverity: Record<ComplianceSeverity, number> = {
      LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0,
    };
    for (const flag of flags) {
      bySeverity[flag.severity]++;
    }

    const requiresImmediateAction = bySeverity.CRITICAL > 0 || bySeverity.HIGH > 0;

    // Persist all flags
    if (flags.length > 0) {
      await persistComplianceFlags(flags);

      // Raise alerts for critical/high flags
      for (const flag of flags.filter((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH')) {
        await raiseComplianceAlert(
          flag,
          `${flag.severity} compliance issue detected in ${target.source}: ${flag.type}`,
        );
      }
    }

    const summary = flags.length === 0
      ? `Scan complete. No compliance issues detected in ${target.source}.`
      : `Found ${flags.length} compliance flag(s): ${bySeverity.CRITICAL} critical, ${bySeverity.HIGH} high, ${bySeverity.MEDIUM} medium, ${bySeverity.LOW} low. ${requiresImmediateAction ? 'IMMEDIATE REVIEW REQUIRED.' : 'Routine review recommended.'}`;

    logger.info('[ComplianceScanner] Scan complete', {
      scanId, source: target.source, totalFlags: flags.length, bySeverity,
    });

    return {
      scanId,
      scannedAt: new Date(),
      targetSource: target.source,
      totalFlags: flags.length,
      bySeverity,
      flags,
      requiresImmediateAction,
      summary,
    };
  }

  /**
   * Scan a batch of texts (e.g., email thread, multiple sessions).
   */
  async batchScan(targets: ScanTarget[]): Promise<ScanReport[]> {
    const reports: ScanReport[] = [];
    for (const target of targets) {
      const report = await this.scanText(target);
      reports.push(report);
    }
    return reports;
  }
}
