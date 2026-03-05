// =============================================================================
// Module: Azure OpenAI
// Deploys GPT-4.1-mini (high capacity / cost-optimized) and GPT-4o (quality)
// East US only — OpenAI availability constraint
// =============================================================================

param accountName string
param location string
param environment string
param logAnalyticsWorkspaceId string

var isProduction = environment == 'prod'

resource openAiAccount 'Microsoft.CognitiveServices/accounts@2024-04-01-preview' = {
  name:     accountName
  location: location
  kind:     'OpenAI'
  sku: {
    name: 'S0'
  }
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    customSubDomainName:    accountName
    publicNetworkAccess:    'Enabled'
    disableLocalAuth:       false
    restrictOutboundNetworkAccess: false
    networkAcls: {
      defaultAction: 'Allow'
      ipRules:       []
      virtualNetworkRules: []
    }
  }
  tags: {
    project:     'molokai-ria-os'
    environment: environment
  }
}

// ---------------------------------------------------------------------------
// Deployment: GPT-4.1-mini — high throughput, cost-optimized
// Used for: email drafting, document summarization, routine agent tasks
// ---------------------------------------------------------------------------
resource gpt41MiniDeployment 'Microsoft.CognitiveServices/accounts/deployments@2024-04-01-preview' = {
  parent: openAiAccount
  name:   'gpt-41-mini'
  sku: {
    name:     'Standard'
    capacity: isProduction ? 80 : 20  // TPM in thousands
  }
  properties: {
    model: {
      format:  'OpenAI'
      name:    'gpt-4.1-mini'
      version: '2025-04-14'
    }
    versionUpgradeOption: 'OnceCurrentVersionExpired'
    raiPolicyName:        'molokai-ria-content-policy'
    currentCapacity:      isProduction ? 80 : 20
  }
}

// ---------------------------------------------------------------------------
// Deployment: GPT-4o — quality-optimized
// Used for: compliance review, complex financial reasoning, final report generation
// ---------------------------------------------------------------------------
resource gpt4oDeployment 'Microsoft.CognitiveServices/accounts/deployments@2024-04-01-preview' = {
  parent: openAiAccount
  name:   'gpt-4o'
  sku: {
    name:     'Standard'
    capacity: isProduction ? 30 : 10  // TPM in thousands
  }
  properties: {
    model: {
      format:  'OpenAI'
      name:    'gpt-4o'
      version: '2024-08-06'
    }
    versionUpgradeOption: 'OnceCurrentVersionExpired'
    raiPolicyName:        'molokai-ria-content-policy'
    currentCapacity:      isProduction ? 30 : 10
  }
  dependsOn: [gpt41MiniDeployment]
}

// ---------------------------------------------------------------------------
// Content Filtering Policy (Responsible AI)
// ---------------------------------------------------------------------------
resource contentFilterPolicy 'Microsoft.CognitiveServices/accounts/raiPolicies@2024-04-01-preview' = {
  parent: openAiAccount
  name:   'molokai-ria-content-policy'
  properties: {
    mode:      'Blocking'
    basePolicyName: 'Microsoft.DefaultV2'
    contentFilters: [
      {
        name:    'hate'
        blocking: true
        enabled:  true
        allowedContentLevel: 'Low'
        source:              'Prompt'
      }
      {
        name:    'hate'
        blocking: true
        enabled:  true
        allowedContentLevel: 'Low'
        source:              'Completion'
      }
      {
        name:    'sexual'
        blocking: true
        enabled:  true
        allowedContentLevel: 'Low'
        source:              'Prompt'
      }
      {
        name:    'sexual'
        blocking: true
        enabled:  true
        allowedContentLevel: 'Low'
        source:              'Completion'
      }
      {
        name:    'violence'
        blocking: true
        enabled:  true
        allowedContentLevel: 'Medium'
        source:              'Prompt'
      }
      {
        name:    'violence'
        blocking: true
        enabled:  true
        allowedContentLevel: 'Medium'
        source:              'Completion'
      }
      {
        name:    'selfharm'
        blocking: true
        enabled:  true
        allowedContentLevel: 'Low'
        source:              'Prompt'
      }
      {
        name:    'selfharm'
        blocking: true
        enabled:  true
        allowedContentLevel: 'Low'
        source:              'Completion'
      }
    ]
  }
}

// ---------------------------------------------------------------------------
// Diagnostic Settings
// ---------------------------------------------------------------------------
resource diagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name:  'diag-openai'
  scope: openAiAccount
  properties: {
    workspaceId: logAnalyticsWorkspaceId
    logs: [
      {
        category: 'Audit'
        enabled:  true
        retentionPolicy: { days: isProduction ? 365 : 90; enabled: true }
      }
      {
        category: 'RequestResponse'
        enabled:  false // Disabled: contains PII/client data; use App Insights traces instead
        retentionPolicy: { days: 30; enabled: true }
      }
    ]
    metrics: [
      {
        category: 'AllMetrics'
        enabled:  true
        retentionPolicy: { days: isProduction ? 90 : 30; enabled: true }
      }
    ]
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------
output endpoint          string = openAiAccount.properties.endpoint
output accountName       string = openAiAccount.name
output gpt41MiniModel    string = gpt41MiniDeployment.name
output gpt4oModel        string = gpt4oDeployment.name
output principalId       string = openAiAccount.identity.principalId
