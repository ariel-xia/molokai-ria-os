// ─────────────────────────────────────────────────────────────
// src/lib/usage-tracker.ts
// Per-rep usage tracking with cost enforcement and throttling
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import { AgentType } from '../types/agent';
import { UsageRecord, RepUsageSummary, CostAlert, ThrottleDecision, ModelDownshiftDecision, PowerBIExportRow } from '../types/usage';
import { ModelTier, ModelConfig } from '../config/models';
import logger from './logger';
import { getCosmosService } from './cosmos';
import { getConfig } from '../config';

const SOFT_LIMIT_USD = 60;
const HARD_LIMIT_USD = 80;

// In-memory cache for current month cost per rep (refreshed from Cosmos periodically)
const _repCostCache = new Map<string, { cost: number; cachedAt: number }>();
const CACHE_TTL_MS = 60_000; // 1 minute

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

async function getCachedRepCost(repId: string): Promise<number> {
  const cached = _repCostCache.get(repId);
  const now = Date.now();

  if (cached && now - cached.cachedAt < CACHE_TTL_MS) {
    return cached.cost;
  }

  // Refresh from Cosmos
  try {
    const cosmos = getCosmosService();
    const cost = await cosmos.getRepMonthlyCost(repId, currentMonth());
    _repCostCache.set(repId, { cost, cachedAt: now });
    return cost;
  } catch (err) {
    logger.error('[UsageTracker] Failed to fetch rep cost from Cosmos', { repId, error: String(err) });
    // Return cached value if available, else 0
    return cached?.cost ?? 0;
  }
}

function invalidateCostCache(repId: string): void {
  _repCostCache.delete(repId);
}

/**
 * Record a completed LLM call's usage.
 */
export async function recordUsage(params: {
  repId: string;
  firmId: string;
  agentType: AgentType;
  modelUsed: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCost: number;
  sessionId: string;
  actionId?: string;
}): Promise<UsageRecord> {
  const record: UsageRecord = {
    recordId: uuidv4(),
    repId: params.repId,
    firmId: params.firmId,
    agentType: params.agentType,
    modelUsed: params.modelUsed,
    inputTokens: params.inputTokens,
    outputTokens: params.outputTokens,
    totalTokens: params.inputTokens + params.outputTokens,
    estimatedCost: params.estimatedCost,
    timestamp: new Date(),
    sessionId: params.sessionId,
    actionId: params.actionId,
  };

  // Persist to Cosmos
  try {
    const cosmos = getCosmosService();
    await cosmos.createUsageRecord(record);
  } catch (err) {
    logger.error('[UsageTracker] Failed to persist usage record', { recordId: record.recordId, error: String(err) });
  }

  // Update in-memory cache optimistically
  const cached = _repCostCache.get(params.repId);
  if (cached) {
    cached.cost += params.estimatedCost;
    cached.cachedAt = Date.now();
  } else {
    _repCostCache.set(params.repId, {
      cost: params.estimatedCost,
      cachedAt: Date.now(),
    });
  }

  logger.debug('[UsageTracker] Usage recorded', {
    repId: params.repId,
    tokens: record.totalTokens,
    cost: params.estimatedCost,
    model: params.modelUsed,
  });

  return record;
}

/**
 * Check if a rep is within allowed spend before making an LLM call.
 * Returns a ThrottleDecision describing what action to take.
 */
export async function checkThrottle(
  repId: string,
  requestedModel: ModelConfig,
  cheaperModel?: ModelConfig,
): Promise<ThrottleDecision> {
  const currentCost = await getCachedRepCost(repId);

  if (currentCost >= HARD_LIMIT_USD) {
    // Hard limit — reject entirely
    logger.warn('[UsageTracker] HARD LIMIT reached', { repId, currentCost, limit: HARD_LIMIT_USD });

    await raiseCostAlert(repId, currentCost, HARD_LIMIT_USD, 'HARD_LIMIT');

    return {
      throttled: true,
      reason: `Monthly usage limit of $${HARD_LIMIT_USD} reached for this advisor. Requests are paused until next billing period or limit is raised.`,
      errorMessage: `Usage limit reached. Current spend: $${currentCost.toFixed(2)} of $${HARD_LIMIT_USD} limit.`,
    };
  }

  if (currentCost >= SOFT_LIMIT_USD) {
    // Soft limit — downshift model if possible
    logger.info('[UsageTracker] Soft limit reached — downshifting model', {
      repId,
      currentCost,
      threshold: SOFT_LIMIT_USD,
      originalModel: requestedModel.deploymentName,
    });

    await raiseCostAlert(repId, currentCost, SOFT_LIMIT_USD, 'WARNING');

    if (cheaperModel && cheaperModel.tier !== requestedModel.tier) {
      const downshift: ModelDownshiftDecision = {
        originalModel: requestedModel.deploymentName,
        downshiftedModel: cheaperModel.deploymentName,
        reason: currentCost >= SOFT_LIMIT_USD * 1.2 ? 'APPROACHING_HARD_LIMIT' : 'AT_SOFT_LIMIT',
        currentCost,
        threshold: SOFT_LIMIT_USD,
      };

      return {
        throttled: false,
        downshift,
        reason: `Approaching usage limit — using optimized model`,
      };
    }

    // No cheaper model available
    if (currentCost >= SOFT_LIMIT_USD * 1.33) {
      return {
        throttled: true,
        reason: `Monthly usage nearing hard limit. Non-urgent requests are queued.`,
        queueRequest: true,
      };
    }
  }

  // Under limit — proceed normally
  return { throttled: false };
}

/**
 * Get a rep's usage summary for a given month.
 */
export async function getRepUsageSummary(repId: string, month?: string): Promise<RepUsageSummary | null> {
  const targetMonth = month ?? currentMonth();
  const cosmos = getCosmosService();
  return cosmos.getRepUsageSummary(repId, targetMonth);
}

/**
 * Build Power BI-ready export rows from usage records.
 */
export async function exportForPowerBI(firmId: string, month?: string): Promise<PowerBIExportRow[]> {
  const targetMonth = month ?? currentMonth();
  const cosmos = getCosmosService();
  const records = await cosmos.aggregateUsageByRepMonth(firmId, targetMonth);

  // Group by repId + date + agentType + model
  const groupMap = new Map<string, PowerBIExportRow>();

  for (const record of records) {
    const date = new Date(record.timestamp).toISOString().split('T')[0] ?? targetMonth;
    const key = `${record.repId}|${date}|${record.agentType}|${record.modelUsed}`;

    const existing = groupMap.get(key);
    if (existing) {
      existing.interactions++;
      existing.inputTokens += record.inputTokens;
      existing.outputTokens += record.outputTokens;
      existing.estimatedCostUSD += record.estimatedCost;
    } else {
      groupMap.set(key, {
        repId: record.repId,
        firmId: record.firmId,
        date,
        agentType: record.agentType,
        model: record.modelUsed,
        interactions: 1,
        inputTokens: record.inputTokens,
        outputTokens: record.outputTokens,
        estimatedCostUSD: record.estimatedCost,
      });
    }
  }

  return Array.from(groupMap.values());
}

// ── Alerts ────────────────────────────────────────────────────

async function raiseCostAlert(
  repId: string,
  currentCost: number,
  threshold: number,
  alertType: 'WARNING' | 'HARD_LIMIT',
): Promise<void> {
  const cfg = getConfig();
  const alert: CostAlert = {
    alertId: uuidv4(),
    repId,
    firmId: cfg.app.firmId,
    currentCost,
    threshold,
    alertType,
    timestamp: new Date(),
    acknowledged: false,
    month: currentMonth(),
  };

  logger.warn('[UsageTracker] Cost alert raised', { ...alert });

  // TODO: wire to Graph API to send Teams message / email to rep
  // graphClient.sendTeamsMessage(repId, `Usage alert: $${currentCost.toFixed(2)} spent this month`)
}
