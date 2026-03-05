// ─────────────────────────────────────────────────────────────
// src/lib/compliance-logger.ts
// Compliance logging service — persists to Cosmos + M365 audit
// Every agent action must flow through this.
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import { AuditLogEntry, ComplianceFlag, ComplianceSeverity, ComplianceFlagType, PROHIBITED_PATTERNS } from '../types/compliance';
import { AgentAction, ApprovalStatus } from '../types/agent';
import { hashContent, detectPII } from './pii-sanitizer';
import logger from './logger';

// Forward-declare cosmos to avoid circular dep — injected at runtime
let _cosmosClient: import('./cosmos').CosmosService | null = null;

export function injectCosmosClient(cosmos: import('./cosmos').CosmosService): void {
  _cosmosClient = cosmos;
}

export interface LogActionParams {
  actor: string; // userId
  actorRole: string;
  agentType: string;
  action: string;
  resource: string;
  resourceId?: string;
  sanitizedInput: string; // PII already removed
  rawOutput: string;
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCost: number;
  sessionId: string;
  repId: string;
  clientId?: string;
  ipAddress?: string;
  approvalStatus?: ApprovalStatus;
}

export interface ScanResult {
  flags: ComplianceFlag[];
  hasCritical: boolean;
  hasHigh: boolean;
  requiresApproval: boolean;
}

/**
 * Log an agent action to the audit trail.
 * Only hashes of input/output are stored — not raw content.
 */
export async function logAgentAction(params: LogActionParams): Promise<AuditLogEntry> {
  const entry: AuditLogEntry = {
    entryId: uuidv4(),
    timestamp: new Date(),
    actor: params.actor,
    actorRole: params.actorRole,
    action: params.action,
    resource: params.resource,
    resourceId: params.resourceId,
    details: {
      agentType: params.agentType,
      repId: params.repId,
      clientId: params.clientId,
    },
    inputHash: hashContent(params.sanitizedInput),
    outputHash: hashContent(params.rawOutput),
    modelUsed: params.modelUsed,
    tokenCount: params.inputTokens + params.outputTokens,
    estimatedCost: params.estimatedCost,
    ipAddress: params.ipAddress,
    sessionId: params.sessionId,
    approvalStatus: params.approvalStatus,
  };

  // Persist to Cosmos DB
  if (_cosmosClient) {
    try {
      await _cosmosClient.createAuditLogEntry(entry);
    } catch (err) {
      logger.error('[ComplianceLogger] Failed to persist audit log entry', {
        entryId: entry.entryId,
        error: String(err),
      });
    }
  } else {
    logger.warn('[ComplianceLogger] Cosmos client not injected — audit entry not persisted', {
      entryId: entry.entryId,
    });
  }

  logger.info('[ComplianceLogger] Agent action logged', {
    entryId: entry.entryId,
    actor: params.actor,
    action: params.action,
    modelUsed: params.modelUsed,
    cost: params.estimatedCost,
  });

  return entry;
}

/**
 * Scan text for compliance issues.
 * Returns flags but does NOT persist them — caller decides.
 */
export function scanForComplianceIssues(
  text: string,
  context: string,
  repId: string,
  clientId?: string,
  source: string = 'SCANNER',
): ScanResult {
  const flags: ComplianceFlag[] = [];

  // 1. Check prohibited language patterns
  for (const prohibited of PROHIBITED_PATTERNS) {
    const regex = prohibited.pattern instanceof RegExp
      ? prohibited.pattern
      : new RegExp(prohibited.pattern, 'gi');
    regex.lastIndex = 0;

    const match = regex.exec(text);
    if (match) {
      const snippet = text.substring(
        Math.max(0, match.index - 50),
        Math.min(text.length, match.index + match[0].length + 50),
      );

      flags.push({
        flagId: uuidv4(),
        severity: prohibited.severity,
        type: prohibited.category,
        source,
        content: match[0],
        context: snippet,
        detectedAt: new Date(),
        repId,
        clientId,
      });
    }
    regex.lastIndex = 0;
  }

  // 2. Check for PII leaks in output (output should never contain PII)
  const piiMatches = detectPII(text);
  for (const piiMatch of piiMatches) {
    flags.push({
      flagId: uuidv4(),
      severity: 'CRITICAL',
      type: 'PII_LEAK',
      source,
      content: piiMatch.placeholder, // don't store actual PII in the flag
      context: context,
      detectedAt: new Date(),
      repId,
      clientId,
    });
  }

  // 3. Check for suitability-related recommendations without disclosures
  const suitabilityPatterns = [
    /\byou should (invest|buy|sell|put your money)/i,
    /\bi recommend (buying|selling|investing)/i,
    /\bthe best investment for you is/i,
  ];
  for (const pattern of suitabilityPatterns) {
    if (pattern.test(text)) {
      flags.push({
        flagId: uuidv4(),
        severity: 'HIGH',
        type: 'SUITABILITY',
        source,
        content: text.match(pattern)?.[0] ?? 'suitability recommendation detected',
        context,
        detectedAt: new Date(),
        repId,
        clientId,
      });
    }
  }

  const hasCritical = flags.some((f) => f.severity === 'CRITICAL');
  const hasHigh = flags.some((f) => f.severity === 'HIGH');
  const requiresApproval = hasCritical || hasHigh;

  return { flags, hasCritical, hasHigh, requiresApproval };
}

/**
 * Persist compliance flags to Cosmos DB.
 */
export async function persistComplianceFlags(flags: ComplianceFlag[]): Promise<void> {
  if (!_cosmosClient || flags.length === 0) return;

  try {
    for (const flag of flags) {
      await _cosmosClient.createComplianceFlag(flag);
    }
    logger.info('[ComplianceLogger] Persisted compliance flags', { count: flags.length });
  } catch (err) {
    logger.error('[ComplianceLogger] Failed to persist compliance flags', { error: String(err) });
  }
}

/**
 * Generate a HIGH severity alert for immediate review items.
 */
export async function raiseComplianceAlert(
  flag: ComplianceFlag,
  message: string,
): Promise<void> {
  logger.warn('[COMPLIANCE ALERT]', {
    flagId: flag.flagId,
    severity: flag.severity,
    type: flag.type,
    repId: flag.repId,
    message,
  });

  // In production: send to M365 Security & Compliance Center webhook,
  // create Teams alert card, email compliance officer
  if (_cosmosClient) {
    await _cosmosClient.createComplianceFlag(flag);
  }
}

/**
 * Classify severity from content (backup for when pattern match doesn't apply).
 */
export function classifySeverity(text: string): ComplianceSeverity {
  if (
    /\b(fraud|money laundering|insider trading|illegal)\b/i.test(text) ||
    detectPII(text).length > 0
  ) {
    return 'CRITICAL';
  }
  if (
    /\b(guaranteed|no risk|risk-free|certain returns|definite profit)\b/i.test(text)
  ) {
    return 'HIGH';
  }
  if (
    /\b(past performance|historical returns|we expect|likely to)\b/i.test(text)
  ) {
    return 'MEDIUM';
  }
  return 'LOW';
}
