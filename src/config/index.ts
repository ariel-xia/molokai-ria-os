// ─────────────────────────────────────────────────────────────
// src/config/index.ts
// Central configuration loader — all values from environment
// NEVER hardcoded secrets. App crashes on missing critical vars.
// ─────────────────────────────────────────────────────────────

import dotenv from 'dotenv';
dotenv.config();

function requireEnv(key: string): string {
  const val = process.env[key];
  if (!val) {
    throw new Error(`[Config] Required environment variable "${key}" is not set. Refusing to start.`);
  }
  return val;
}

function optionalEnv(key: string, defaultValue: string): string {
  return process.env[key] ?? defaultValue;
}

function optionalEnvNum(key: string, defaultValue: number): number {
  const val = process.env[key];
  if (!val) return defaultValue;
  const n = parseFloat(val);
  if (isNaN(n)) throw new Error(`[Config] Environment variable "${key}" must be a number, got "${val}"`);
  return n;
}

export interface AzureConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  openaiEndpoint: string;
  openaiKey: string;
  cosmosEndpoint: string;
  cosmosKey: string;
  blobConnectionString: string;
  keyVaultUrl: string;
}

export interface HubSpotConfig {
  apiKey: string;
  portalId: string;
}

export interface M365Config {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  graphApiEndpoint: string;
}

export interface LLMConfig {
  pplxApiKey: string;
  defaultModel: string;       // GPT-4.1-mini deployment name
  complexModel: string;       // GPT-4o deployment name
  maxTokensPerRequest: number;
  costPerInputTokenMini: number;  // $ per 1k tokens
  costPerOutputTokenMini: number;
  costPerInputTokenFull: number;
  costPerOutputTokenFull: number;
}

export interface AuthConfig {
  b2cTenant: string;
  b2cClientId: string;
  b2cPolicy: string;
  jwtSecret: string;
  tokenExpiry: string;
  refreshTokenExpiry: string;
}

export interface ComplianceConfig {
  retentionDays: number;
  auditSamplingRate: number; // 0-1, e.g. 0.05 = 5%
  piiPatterns: string[];
  autoFlagThreshold: ComplianceSeverity;
}

type ComplianceSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface AppConfig {
  environment: 'development' | 'staging' | 'production';
  port: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  corsOrigins: string[];
  firmId: string;
}

export interface MolokaiConfig {
  azure: AzureConfig;
  hubspot: HubSpotConfig;
  m365: M365Config;
  llm: LLMConfig;
  auth: AuthConfig;
  compliance: ComplianceConfig;
  app: AppConfig;
}

function loadConfig(): MolokaiConfig {
  const env = optionalEnv('NODE_ENV', 'development') as AppConfig['environment'];

  return {
    azure: {
      tenantId: requireEnv('AZURE_TENANT_ID'),
      clientId: requireEnv('AZURE_CLIENT_ID'),
      clientSecret: requireEnv('AZURE_CLIENT_SECRET'),
      openaiEndpoint: requireEnv('AZURE_OPENAI_ENDPOINT'),
      openaiKey: requireEnv('AZURE_OPENAI_KEY'),
      cosmosEndpoint: requireEnv('COSMOS_ENDPOINT'),
      cosmosKey: requireEnv('COSMOS_KEY'),
      blobConnectionString: requireEnv('AZURE_BLOB_CONNECTION_STRING'),
      keyVaultUrl: requireEnv('AZURE_KEYVAULT_URL'),
    },
    hubspot: {
      apiKey: requireEnv('HUBSPOT_API_KEY'),
      portalId: requireEnv('HUBSPOT_PORTAL_ID'),
    },
    m365: {
      tenantId: requireEnv('M365_TENANT_ID'),
      clientId: requireEnv('M365_CLIENT_ID'),
      clientSecret: requireEnv('M365_CLIENT_SECRET'),
      graphApiEndpoint: optionalEnv('GRAPH_API_ENDPOINT', 'https://graph.microsoft.com/v1.0'),
    },
    llm: {
      pplxApiKey: requireEnv('PPLX_API_KEY_MOLOKAI'),
      defaultModel: optionalEnv('LLM_DEFAULT_MODEL', 'gpt-4.1-mini'),
      complexModel: optionalEnv('LLM_COMPLEX_MODEL', 'gpt-4o'),
      maxTokensPerRequest: optionalEnvNum('LLM_MAX_TOKENS', 4096),
      costPerInputTokenMini: optionalEnvNum('COST_INPUT_MINI', 0.00015),   // $0.15/1M
      costPerOutputTokenMini: optionalEnvNum('COST_OUTPUT_MINI', 0.0006),  // $0.60/1M
      costPerInputTokenFull: optionalEnvNum('COST_INPUT_FULL', 0.005),     // $5/1M
      costPerOutputTokenFull: optionalEnvNum('COST_OUTPUT_FULL', 0.015),   // $15/1M
    },
    auth: {
      b2cTenant: requireEnv('B2C_TENANT'),
      b2cClientId: requireEnv('B2C_CLIENT_ID'),
      b2cPolicy: optionalEnv('B2C_POLICY', 'B2C_1_signupsignin'),
      jwtSecret: requireEnv('JWT_SECRET'),
      tokenExpiry: optionalEnv('TOKEN_EXPIRY', '8h'),
      refreshTokenExpiry: optionalEnv('REFRESH_TOKEN_EXPIRY', '30d'),
    },
    compliance: {
      retentionDays: optionalEnvNum('COMPLIANCE_RETENTION_DAYS', 2555), // 7 years
      auditSamplingRate: optionalEnvNum('AUDIT_SAMPLING_RATE', 0.05),
      piiPatterns: [
        '\\d{3}-\\d{2}-\\d{4}',           // SSN
        '\\d{9}',                           // EIN (9 digits)
        '\\b[0-9]{4}[\\s-]?[0-9]{4}[\\s-]?[0-9]{4}[\\s-]?[0-9]{4}\\b', // Credit card
        '\\b\\d{10,17}\\b',               // Account numbers
        '[A-Z]{2}\\d{6,9}',               // Passport-like
      ],
      autoFlagThreshold: (optionalEnv('AUTO_FLAG_THRESHOLD', 'HIGH') as ComplianceSeverity),
    },
    app: {
      environment: env,
      port: optionalEnvNum('PORT', 3000),
      logLevel: optionalEnv('LOG_LEVEL', env === 'production' ? 'info' : 'debug') as AppConfig['logLevel'],
      corsOrigins: optionalEnv('CORS_ORIGINS', 'http://localhost:3001,http://localhost:3002').split(','),
      firmId: requireEnv('FIRM_ID'),
    },
  };
}

// Singleton config — loaded once on startup
let _config: MolokaiConfig | null = null;

export function getConfig(): MolokaiConfig {
  if (!_config) {
    _config = loadConfig();
  }
  return _config;
}

// Allow resetting for tests
export function resetConfig(): void {
  _config = null;
}

export default getConfig;
