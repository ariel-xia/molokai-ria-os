// ─────────────────────────────────────────────────────────────
// src/types/compliance.ts
// Compliance and audit types
// ─────────────────────────────────────────────────────────────

export type ComplianceSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ComplianceFlagType =
  | 'PROHIBITED_LANGUAGE'
  | 'PII_LEAK'
  | 'MISSING_DISCLOSURE'
  | 'OFF_CHANNEL'
  | 'SUITABILITY'
  | 'TRADE_INSTRUCTION'
  | 'UNAPPROVED_PROMOTION'
  | 'INSIDER_LANGUAGE'
  | 'DATA_RETENTION';

export type FlagResolution =
  | 'CLEARED'
  | 'ESCALATED'
  | 'CORRECTED'
  | 'ACCEPTED_RISK'
  | 'FALSE_POSITIVE';

export interface ComplianceFlag {
  flagId: string;
  severity: ComplianceSeverity;
  type: ComplianceFlagType;
  source: string; // agentType or 'MANUAL' or 'SCANNER'
  content: string; // the flagged text snippet (sanitized)
  context: string; // surrounding context
  detectedAt: Date;
  reviewedAt?: Date;
  reviewedBy?: string;
  resolution?: FlagResolution;
  resolutionNotes?: string;
  agentActionId?: string;
  sessionId?: string;
  repId: string;
  clientId?: string;
}

export interface AuditLogEntry {
  entryId: string;
  timestamp: Date;
  actor: string; // userId or systemId
  actorRole: string;
  action: string;
  resource: string;
  resourceId?: string;
  details: Record<string, unknown>;
  inputHash?: string; // SHA-256 of sanitized input (not raw)
  outputHash?: string;
  modelUsed?: string;
  tokenCount?: number;
  estimatedCost?: number;
  ipAddress?: string;
  sessionId?: string;
  approvalStatus?: string;
  complianceFlagIds?: string[];
}

export interface RetentionPolicy {
  policyId: string;
  name: string;
  description: string;
  retentionDays: number;
  applyTo: ('CHAT_SESSIONS' | 'AUDIT_LOGS' | 'COMPLIANCE_FLAGS' | 'DOCUMENTS' | 'AGENT_ACTIONS')[];
  autoDelete: boolean;
  legalHold: boolean; // if true, override autoDelete
  createdAt: Date;
  updatedAt: Date;
  firmId: string;
}

export interface ComplianceDashboardData {
  period: string; // YYYY-MM
  totalFlags: number;
  bySeverity: Record<ComplianceSeverity, number>;
  byType: Record<ComplianceFlagType, number>;
  openFlags: number;
  resolvedFlags: number;
  avgResolutionHours: number;
  auditLogCount: number;
  sampledCommunicationsCount: number;
  piiIncidents: number;
  trends: Array<{ date: string; count: number; severity: ComplianceSeverity }>;
}

export interface EvidencePack {
  packId: string;
  requestedBy: string;
  requestedAt: Date;
  dateRangeStart: Date;
  dateRangeEnd: Date;
  repIds?: string[];
  clientIds?: string[];
  includedTypes: string[];
  auditLogCount: number;
  flagCount: number;
  sessionCount: number;
  blobUrl: string;
  sha256Checksum: string;
  expiresAt: Date;
}

export interface ProhibitedPattern {
  id: string;
  pattern: RegExp | string;
  category: ComplianceFlagType;
  severity: ComplianceSeverity;
  description: string;
  requiresEscalation: boolean;
}

export const PROHIBITED_PATTERNS: ProhibitedPattern[] = [
  {
    id: 'GUARANTEED_RETURNS',
    pattern: /guaranteed?\s+(return|profit|gain|income)/i,
    category: 'PROHIBITED_LANGUAGE',
    severity: 'HIGH',
    description: 'Guarantee of investment returns',
    requiresEscalation: true,
  },
  {
    id: 'NO_RISK',
    pattern: /no[\s-]risk|risk[\s-]free|zero[\s-]risk/i,
    category: 'PROHIBITED_LANGUAGE',
    severity: 'HIGH',
    description: 'Risk-free investment claim',
    requiresEscalation: true,
  },
  {
    id: 'INSIDER_INFO',
    pattern: /insider\s+(information|info|tip|trade|trading)/i,
    category: 'INSIDER_LANGUAGE',
    severity: 'CRITICAL',
    description: 'Insider trading language',
    requiresEscalation: true,
  },
  {
    id: 'CONFIDENTIAL_TIP',
    pattern: /confidential\s+(tip|information|source|insider)/i,
    category: 'INSIDER_LANGUAGE',
    severity: 'CRITICAL',
    description: 'Confidential tip reference',
    requiresEscalation: true,
  },
  {
    id: 'TRADE_INSTRUCTION',
    pattern: /\b(buy|sell|purchase|short)\s+(\d+\s+shares?|positions?)\b/i,
    category: 'TRADE_INSTRUCTION',
    severity: 'HIGH',
    description: 'Direct trade instruction',
    requiresEscalation: false,
  },
  {
    id: 'UNAPPROVED_PROMO',
    pattern: /limited\s+time\s+offer|exclusive\s+opportunity|act\s+now/i,
    category: 'UNAPPROVED_PROMOTION',
    severity: 'MEDIUM',
    description: 'Unapproved promotional language',
    requiresEscalation: false,
  },
  {
    id: 'PERFORMANCE_PROMISE',
    pattern: /will\s+(definitely|certainly|surely)\s+(perform|return|grow)/i,
    category: 'PROHIBITED_LANGUAGE',
    severity: 'HIGH',
    description: 'Performance promise',
    requiresEscalation: true,
  },
  {
    id: 'MISSING_DISC_PAST_PERF',
    pattern: /past\s+performance\s+(shows?|demonstrates?|proves?|indicates?)/i,
    category: 'MISSING_DISCLOSURE',
    severity: 'MEDIUM',
    description: 'Past performance reference without disclosure',
    requiresEscalation: false,
  },
];
