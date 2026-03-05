// ─────────────────────────────────────────────────────────────
// src/config/models.ts
// LLM model configuration and selection logic
// ─────────────────────────────────────────────────────────────

import { AgentType } from '../types/agent';
import { getConfig } from './index';

export enum ModelTier {
  ROUTING = 'ROUTING',       // cheapest — classification, routing, simple tasks
  STANDARD = 'STANDARD',     // mid-tier — general tasks, document processing
  COMPLEX = 'COMPLEX',       // GPT-4o — complex reasoning, nuanced analysis
  CLIENT_FACING = 'CLIENT_FACING', // GPT-4o with extra care — client comms
}

export interface ModelConfig {
  tier: ModelTier;
  deploymentName: string;    // Azure OpenAI deployment name
  modelName: string;         // underlying model
  maxInputTokens: number;
  maxOutputTokens: number;
  costPerInputToken: number; // $ per token
  costPerOutputToken: number;
  useCases: string[];
  supportsStreaming: boolean;
  supportsVision: boolean;
}

export function getModelConfigs(): Record<ModelTier, ModelConfig> {
  const cfg = getConfig();
  return {
    [ModelTier.ROUTING]: {
      tier: ModelTier.ROUTING,
      deploymentName: cfg.llm.defaultModel,
      modelName: 'gpt-4.1-mini',
      maxInputTokens: 128_000,
      maxOutputTokens: 16_384,
      costPerInputToken: cfg.llm.costPerInputTokenMini,
      costPerOutputToken: cfg.llm.costPerOutputTokenMini,
      useCases: [
        'document classification',
        'routing decisions',
        'simple Q&A',
        'entity extraction',
        'checklist completion',
      ],
      supportsStreaming: true,
      supportsVision: false,
    },
    [ModelTier.STANDARD]: {
      tier: ModelTier.STANDARD,
      deploymentName: cfg.llm.defaultModel,
      modelName: 'gpt-4.1-mini',
      maxInputTokens: 128_000,
      maxOutputTokens: 16_384,
      costPerInputToken: cfg.llm.costPerInputTokenMini,
      costPerOutputToken: cfg.llm.costPerOutputTokenMini,
      useCases: [
        'document summarization',
        'onboarding workflows',
        'general back-office tasks',
        'billing summaries',
        'reminder drafts',
      ],
      supportsStreaming: true,
      supportsVision: false,
    },
    [ModelTier.COMPLEX]: {
      tier: ModelTier.COMPLEX,
      deploymentName: cfg.llm.complexModel,
      modelName: 'gpt-4o',
      maxInputTokens: 128_000,
      maxOutputTokens: 16_384,
      costPerInputToken: cfg.llm.costPerInputTokenFull,
      costPerOutputToken: cfg.llm.costPerOutputTokenFull,
      useCases: [
        'meeting prep briefs',
        'post-meeting summaries',
        'complex financial analysis',
        'multi-document synthesis',
        'advisor hub tasks',
      ],
      supportsStreaming: true,
      supportsVision: true,
    },
    [ModelTier.CLIENT_FACING]: {
      tier: ModelTier.CLIENT_FACING,
      deploymentName: cfg.llm.complexModel,
      modelName: 'gpt-4o',
      maxInputTokens: 128_000,
      maxOutputTokens: 4_096,  // tighter limit for client-facing outputs
      costPerInputToken: cfg.llm.costPerInputTokenFull,
      costPerOutputToken: cfg.llm.costPerOutputTokenFull,
      useCases: [
        'client concierge chat',
        'client-facing explanations',
        'portfolio Q&A for clients',
        'goal progress summaries',
      ],
      supportsStreaming: true,
      supportsVision: false,
    },
  };
}

// Default tier mapping per agent type
export const AGENT_DEFAULT_TIER: Record<AgentType, ModelTier> = {
  [AgentType.FRONT_OFFICE]: ModelTier.COMPLEX,
  [AgentType.BACK_OFFICE]: ModelTier.STANDARD,
  [AgentType.CLIENT_FACING]: ModelTier.CLIENT_FACING,
  [AgentType.COMPLIANCE]: ModelTier.ROUTING,
};

/**
 * Select a model config based on agent type and optional task complexity override.
 * When cost throttling kicks in, always fall back to ROUTING tier.
 */
export function selectModel(
  agentType: AgentType,
  overrideTier?: ModelTier,
  throttled?: boolean,
): ModelConfig {
  const configs = getModelConfigs();

  // If throttled, always use cheapest model
  if (throttled) {
    return configs[ModelTier.ROUTING];
  }

  // Use explicit override if provided
  if (overrideTier) {
    return configs[overrideTier];
  }

  // Default by agent type
  return configs[AGENT_DEFAULT_TIER[agentType]];
}

/**
 * Estimate cost of a request before it runs.
 */
export function estimateCost(
  model: ModelConfig,
  estimatedInputTokens: number,
  estimatedOutputTokens: number,
): number {
  return (
    estimatedInputTokens * model.costPerInputToken +
    estimatedOutputTokens * model.costPerOutputToken
  );
}

/**
 * Calculate actual cost after a call completes.
 */
export function calculateActualCost(
  model: ModelConfig,
  inputTokens: number,
  outputTokens: number,
): number {
  return (
    inputTokens * model.costPerInputToken +
    outputTokens * model.costPerOutputToken
  );
}

/**
 * Determine if a task is high-complexity based on simple heuristics.
 * Used when callers don't explicitly pass a tier.
 */
export function classifyComplexity(
  prompt: string,
  documentCount: number = 0,
): 'simple' | 'moderate' | 'complex' {
  const wordCount = prompt.split(/\s+/).length;
  if (documentCount > 3 || wordCount > 500) return 'complex';
  if (documentCount > 0 || wordCount > 150) return 'moderate';
  return 'simple';
}

export function tierFromComplexity(complexity: ReturnType<typeof classifyComplexity>): ModelTier {
  switch (complexity) {
    case 'complex': return ModelTier.COMPLEX;
    case 'moderate': return ModelTier.STANDARD;
    case 'simple': return ModelTier.ROUTING;
  }
}
