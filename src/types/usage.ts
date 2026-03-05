// ─────────────────────────────────────────────────────────────
// src/types/usage.ts
// Cost tracking and usage types
// ─────────────────────────────────────────────────────────────

import { AgentType } from './agent';

export interface UsageRecord {
  recordId: string;
  repId: string;
  firmId: string;
  agentType: AgentType;
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCost: number; // USD
  timestamp: Date;
  sessionId: string;
  actionId?: string;
}

export interface RepUsageSummary {
  repId: string;
  firmId: string;
  month: string; // YYYY-MM
  totalInteractions: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  totalCost: number; // USD
  costLimit: number; // hard limit USD (default $80)
  warningThreshold: number; // soft warning USD (default $60)
  isThrottled: boolean;
  throttledAt?: Date;
  byAgentType: Record<AgentType, { interactions: number; tokens: number; cost: number }>;
  byModel: Record<string, { interactions: number; tokens: number; cost: number }>;
  dailyBreakdown: Array<{
    date: string; // YYYY-MM-DD
    interactions: number;
    tokens: number;
    cost: number;
  }>;
}

export interface FirmUsageSummary {
  firmId: string;
  month: string; // YYYY-MM
  totalReps: number;
  activeReps: number;
  totalInteractions: number;
  totalTokens: number;
  totalCost: number;
  throttledReps: number;
  repSummaries: RepUsageSummary[];
}

export interface CostAlert {
  alertId: string;
  repId: string;
  firmId: string;
  currentCost: number;
  threshold: number;
  alertType: 'WARNING' | 'HARD_LIMIT';
  timestamp: Date;
  acknowledged: boolean;
  acknowledgedAt?: Date;
  acknowledgedBy?: string;
  month: string; // YYYY-MM
}

export interface ModelDownshiftDecision {
  originalModel: string;
  downshiftedModel: string;
  reason: 'APPROACHING_SOFT_LIMIT' | 'AT_SOFT_LIMIT' | 'APPROACHING_HARD_LIMIT';
  currentCost: number;
  threshold: number;
}

export interface ThrottleDecision {
  throttled: boolean;
  reason?: string;
  downshift?: ModelDownshiftDecision;
  queueRequest?: boolean;
  errorMessage?: string;
}

export interface PowerBIExportRow {
  repId: string;
  firmId: string;
  date: string;
  agentType: string;
  model: string;
  interactions: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUSD: number;
}
