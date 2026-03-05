// =============================================================================
// Module: App Service Plan + App Services (client-portal & advisor-hub)
// =============================================================================

param planName string
param clientPortalName string
param advisorHubName string
param location string
param environment string
param keyVaultName string
param appInsightsConnectionString string
param appInsightsInstrumentationKey string
param cosmosEndpoint string
param storageConnectionString string
param openAiEndpoint string
param logAnalyticsWorkspaceId string

var isProduction = environment == 'prod'

// ---------------------------------------------------------------------------
// App Service Plan — Linux B2
// ---------------------------------------------------------------------------
resource appServicePlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name:     planName
  location: location
  kind:     'linux'
  sku: {
    name:     'B2'
    tier:     'Basic'
    size:     'B2'
    family:   'B'
    capacity: isProduction ? 2 : 1
  }
  properties: {
    reserved: true // Required for Linux
    perSiteScaling: false
    elasticScaleEnabled: false
  }
  tags: {
    project:     'molokai-ria-os'
    environment: environment
  }
}

// ---------------------------------------------------------------------------
// Shared app settings builder (Key Vault references)
// ---------------------------------------------------------------------------
var sharedAppSettings = [
  {
    name:  'APPLICATIONINSIGHTS_CONNECTION_STRING'
    value: appInsightsConnectionString
  }
  {
    name:  'APPINSIGHTS_INSTRUMENTATIONKEY'
    value: appInsightsInstrumentationKey
  }
  {
    name:  'ApplicationInsightsAgent_EXTENSION_VERSION'
    value: '~3'
  }
  {
    name:  'PPLX_API_KEY_MOLOKAI'
    value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=PPLX-API-KEY-MOLOKAI)'
  }
  {
    name:  'HUBSPOT_API_KEY'
    value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=HUBSPOT-API-KEY)'
  }
  {
    name:  'HUBSPOT_PORTAL_ID'
    value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=HUBSPOT-PORTAL-ID)'
  }
  {
    name:  'M365_CLIENT_SECRET'
    value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=M365-CLIENT-SECRET)'
  }
  {
    name:  'COSMOS_CONNECTION_STRING'
    value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=COSMOS-CONNECTION-STRING)'
  }
  {
    name:  'COSMOS_ENDPOINT'
    value: cosmosEndpoint
  }
  {
    name:  'COSMOS_DATABASE'
    value: 'molokai-ria'
  }
  {
    name:  'BLOB_STORAGE_CONNECTION_STRING'
    value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=BLOB-STORAGE-CONNECTION-STRING)'
  }
  {
    name:  'AZURE_OPENAI_ENDPOINT'
    value: openAiEndpoint
  }
  {
    name:  'AZURE_OPENAI_KEY'
    value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=AZURE-OPENAI-KEY)'
  }
  {
    name:  'ENTRA_B2C_CLIENT_SECRET'
    value: '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=ENTRA-B2C-CLIENT-SECRET)'
  }
  {
    name:  'NODE_ENV'
    value: environment == 'prod' ? 'production' : environment
  }
  {
    name:  'LOG_LEVEL'
    value: environment == 'prod' ? 'warn' : 'debug'
  }
  {
    name:  'WEBSITE_NODE_DEFAULT_VERSION'
    value: '~20'
  }
]

// ---------------------------------------------------------------------------
// Client Portal App Service
// ---------------------------------------------------------------------------
resource clientPortal 'Microsoft.Web/sites@2023-12-01' = {
  name:     clientPortalName
  location: location
  kind:     'app,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly:    true
    siteConfig: {
      linuxFxVersion:     'NODE|20-lts'
      alwaysOn:           true
      ftpsState:          'Disabled'
      minTlsVersion:      '1.2'
      http20Enabled:      true
      healthCheckPath:    '/api/health'
      numberOfWorkers:    1
      appSettings:        concat(sharedAppSettings, [
        {
          name:  'NEXT_PUBLIC_APP_NAME'
          value: 'Molokai RIA Client Portal'
        }
        {
          name:  'NEXT_PUBLIC_PORTAL_TYPE'
          value: 'client'
        }
        {
          name:  'PORT'
          value: '8080'
        }
      ])
      cors: {
        allowedOrigins: isProduction ? [
          'https://app.molokairia.com'
          'https://portal.molokairia.com'
        ] : [
          'http://localhost:3000'
          'http://localhost:3001'
          'https://app-client-portal-staging-*'
        ]
        supportCredentials: true
      }
    }
  }
  tags: {
    project:     'molokai-ria-os'
    environment: environment
    app:         'client-portal'
  }
}

// ---------------------------------------------------------------------------
// Client Portal Staging Slot (prod only)
// ---------------------------------------------------------------------------
resource clientPortalStagingSlot 'Microsoft.Web/sites/slots@2023-12-01' = if (isProduction) {
  parent: clientPortal
  name:   'staging'
  location: location
  kind:     'app,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly:    true
    siteConfig: {
      linuxFxVersion:  'NODE|20-lts'
      alwaysOn:        true
      ftpsState:       'Disabled'
      minTlsVersion:   '1.2'
      http20Enabled:   true
      healthCheckPath: '/api/health'
      appSettings:     concat(sharedAppSettings, [
        {
          name:  'NEXT_PUBLIC_APP_NAME'
          value: 'Molokai RIA Client Portal (Staging)'
        }
        {
          name:  'NEXT_PUBLIC_PORTAL_TYPE'
          value: 'client'
        }
        {
          name:  'PORT'
          value: '8080'
        }
        {
          name:  'NODE_ENV'
          value: 'staging'
        }
      ])
    }
  }
}

// ---------------------------------------------------------------------------
// Advisor Hub App Service
// ---------------------------------------------------------------------------
resource advisorHub 'Microsoft.Web/sites@2023-12-01' = {
  name:     advisorHubName
  location: location
  kind:     'app,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly:    true
    siteConfig: {
      linuxFxVersion:     'NODE|20-lts'
      alwaysOn:           true
      ftpsState:          'Disabled'
      minTlsVersion:      '1.2'
      http20Enabled:      true
      healthCheckPath:    '/api/health'
      numberOfWorkers:    1
      appSettings:        concat(sharedAppSettings, [
        {
          name:  'NEXT_PUBLIC_APP_NAME'
          value: 'Molokai RIA Advisor Hub'
        }
        {
          name:  'NEXT_PUBLIC_PORTAL_TYPE'
          value: 'advisor'
        }
        {
          name:  'PORT'
          value: '8080'
        }
      ])
      cors: {
        allowedOrigins: isProduction ? [
          'https://advisor.molokairia.com'
          'https://hub.molokairia.com'
        ] : [
          'http://localhost:3000'
          'http://localhost:3002'
          'https://app-advisor-hub-staging-*'
        ]
        supportCredentials: true
      }
    }
  }
  tags: {
    project:     'molokai-ria-os'
    environment: environment
    app:         'advisor-hub'
  }
}

// ---------------------------------------------------------------------------
// Advisor Hub Staging Slot (prod only)
// ---------------------------------------------------------------------------
resource advisorHubStagingSlot 'Microsoft.Web/sites/slots@2023-12-01' = if (isProduction) {
  parent: advisorHub
  name:   'staging'
  location: location
  kind:     'app,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly:    true
    siteConfig: {
      linuxFxVersion:  'NODE|20-lts'
      alwaysOn:        true
      ftpsState:       'Disabled'
      minTlsVersion:   '1.2'
      http20Enabled:   true
      healthCheckPath: '/api/health'
      appSettings:     concat(sharedAppSettings, [
        {
          name:  'NEXT_PUBLIC_APP_NAME'
          value: 'Molokai RIA Advisor Hub (Staging)'
        }
        {
          name:  'NEXT_PUBLIC_PORTAL_TYPE'
          value: 'advisor'
        }
        {
          name:  'PORT'
          value: '8080'
        }
        {
          name:  'NODE_ENV'
          value: 'staging'
        }
      ])
    }
  }
}

// ---------------------------------------------------------------------------
// Diagnostic Settings for both App Services
// ---------------------------------------------------------------------------
resource clientPortalDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name:  'diag-client-portal'
  scope: clientPortal
  properties: {
    workspaceId: logAnalyticsWorkspaceId
    logs: [
      { category: 'AppServiceHTTPLogs';            enabled: true; retentionPolicy: { days: 30; enabled: true } }
      { category: 'AppServiceConsoleLogs';         enabled: true; retentionPolicy: { days: 30; enabled: true } }
      { category: 'AppServiceAppLogs';             enabled: true; retentionPolicy: { days: 30; enabled: true } }
      { category: 'AppServiceAuditLogs';           enabled: true; retentionPolicy: { days: 90; enabled: true } }
      { category: 'AppServiceIPSecAuditLogs';      enabled: true; retentionPolicy: { days: 90; enabled: true } }
      { category: 'AppServicePlatformLogs';        enabled: true; retentionPolicy: { days: 30; enabled: true } }
    ]
    metrics: [
      { category: 'AllMetrics'; enabled: true; retentionPolicy: { days: 30; enabled: true } }
    ]
  }
}

resource advisorHubDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name:  'diag-advisor-hub'
  scope: advisorHub
  properties: {
    workspaceId: logAnalyticsWorkspaceId
    logs: [
      { category: 'AppServiceHTTPLogs';       enabled: true; retentionPolicy: { days: 30; enabled: true } }
      { category: 'AppServiceConsoleLogs';    enabled: true; retentionPolicy: { days: 30; enabled: true } }
      { category: 'AppServiceAppLogs';        enabled: true; retentionPolicy: { days: 30; enabled: true } }
      { category: 'AppServiceAuditLogs';      enabled: true; retentionPolicy: { days: 90; enabled: true } }
      { category: 'AppServiceIPSecAuditLogs'; enabled: true; retentionPolicy: { days: 90; enabled: true } }
      { category: 'AppServicePlatformLogs';   enabled: true; retentionPolicy: { days: 30; enabled: true } }
    ]
    metrics: [
      { category: 'AllMetrics'; enabled: true; retentionPolicy: { days: 30; enabled: true } }
    ]
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------
output clientPortalHostname     string = clientPortal.properties.defaultHostName
output advisorHubHostname       string = advisorHub.properties.defaultHostName
output clientPortalPrincipalId  string = clientPortal.identity.principalId
output advisorHubPrincipalId    string = advisorHub.identity.principalId
output clientPortalId           string = clientPortal.id
output advisorHubId             string = advisorHub.id
output appServicePlanId         string = appServicePlan.id
