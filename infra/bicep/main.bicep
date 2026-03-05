// =============================================================================
// Molokai RIA OS — Main Bicep Orchestration
// Deploys all Azure resources for all environments (dev / staging / prod)
// Region: East US only
// =============================================================================

targetScope = 'subscription'

// ---------------------------------------------------------------------------
// Parameters
// ---------------------------------------------------------------------------
@allowed(['dev', 'staging', 'prod'])
param environment string

@description('Azure AD tenant ID for the subscription')
param tenantId string

@description('Administrator email used for alerts and Key Vault access policies')
param adminEmail string

@description('Deployment timestamp used to produce unique name suffixes')
param deploymentTime string = utcNow()

// ---------------------------------------------------------------------------
// Variables
// ---------------------------------------------------------------------------
var location = 'eastus'
var prefix   = 'molokai-ria'
var suffix   = take(uniqueString(subscription().subscriptionId, environment), 6)

var resourceGroupName          = 'rg-${prefix}-${environment}'
var appServicePlanName         = 'asp-${prefix}-${environment}-${suffix}'
var clientPortalName           = 'app-client-portal-${environment}-${suffix}'
var advisorHubName             = 'app-advisor-hub-${environment}-${suffix}'
var cosmosAccountName          = 'cosmos-${prefix}-${environment}-${suffix}'
var keyVaultName               = 'kv-${prefix}-${environment}-${suffix}'
var storageAccountName         = 'st${replace(prefix, '-', '')}${environment}${suffix}'
var openAiAccountName          = 'oai-${prefix}-${environment}-${suffix}'
var appInsightsName            = 'ai-${prefix}-${environment}-${suffix}'
var logAnalyticsName           = 'law-${prefix}-${environment}-${suffix}'
var frontDoorProfileName       = 'fd-${prefix}-${environment}-${suffix}'

// ---------------------------------------------------------------------------
// Resource Group
// ---------------------------------------------------------------------------
resource rg 'Microsoft.Resources/resourceGroups@2023-07-01' = {
  name:     resourceGroupName
  location: location
  tags: {
    project:     'molokai-ria-os'
    environment: environment
    managedBy:   'bicep'
    deployedAt:  deploymentTime
  }
}

// ---------------------------------------------------------------------------
// Log Analytics Workspace (prerequisite for App Insights + diagnostics)
// ---------------------------------------------------------------------------
module logAnalytics 'modules/loganalytics.bicep' = {
  name: 'deploy-loganalytics'
  scope: rg
  params: {
    name:        logAnalyticsName
    location:    location
    environment: environment
  }
}

// ---------------------------------------------------------------------------
// Application Insights
// ---------------------------------------------------------------------------
module appInsights 'modules/appinsights.bicep' = {
  name: 'deploy-appinsights'
  scope: rg
  params: {
    name:                appInsightsName
    location:            location
    environment:         environment
    logAnalyticsId:      logAnalytics.outputs.workspaceId
  }
}

// ---------------------------------------------------------------------------
// Key Vault
// ---------------------------------------------------------------------------
module keyVault 'modules/keyvault.bicep' = {
  name: 'deploy-keyvault'
  scope: rg
  params: {
    name:                  keyVaultName
    location:              location
    environment:           environment
    tenantId:              tenantId
    logAnalyticsWorkspaceId: logAnalytics.outputs.workspaceId
  }
}

// ---------------------------------------------------------------------------
// Cosmos DB
// ---------------------------------------------------------------------------
module cosmos 'modules/cosmos.bicep' = {
  name: 'deploy-cosmos'
  scope: rg
  params: {
    accountName:             cosmosAccountName
    location:                location
    environment:             environment
    logAnalyticsWorkspaceId: logAnalytics.outputs.workspaceId
  }
}

// ---------------------------------------------------------------------------
// Blob Storage
// ---------------------------------------------------------------------------
module storage 'modules/storage.bicep' = {
  name: 'deploy-storage'
  scope: rg
  params: {
    storageAccountName:      storageAccountName
    location:                location
    environment:             environment
    logAnalyticsWorkspaceId: logAnalytics.outputs.workspaceId
  }
}

// ---------------------------------------------------------------------------
// Azure OpenAI
// ---------------------------------------------------------------------------
module openAi 'modules/openai.bicep' = {
  name: 'deploy-openai'
  scope: rg
  params: {
    accountName:             openAiAccountName
    location:                location
    environment:             environment
    logAnalyticsWorkspaceId: logAnalytics.outputs.workspaceId
  }
}

// ---------------------------------------------------------------------------
// App Service Plan + App Services
// ---------------------------------------------------------------------------
module appService 'modules/appservice.bicep' = {
  name: 'deploy-appservice'
  scope: rg
  params: {
    planName:                appServicePlanName
    clientPortalName:        clientPortalName
    advisorHubName:          advisorHubName
    location:                location
    environment:             environment
    keyVaultName:            keyVaultName
    appInsightsConnectionString: appInsights.outputs.connectionString
    appInsightsInstrumentationKey: appInsights.outputs.instrumentationKey
    cosmosEndpoint:          cosmos.outputs.endpoint
    storageConnectionString: storage.outputs.connectionString
    openAiEndpoint:          openAi.outputs.endpoint
    logAnalyticsWorkspaceId: logAnalytics.outputs.workspaceId
  }
  dependsOn: [keyVault, cosmos, storage, openAi, appInsights]
}

// ---------------------------------------------------------------------------
// Grant App Service managed identities access to Key Vault
// ---------------------------------------------------------------------------
module kvAccessClient 'modules/keyvault-access.bicep' = {
  name: 'kv-access-client-portal'
  scope: rg
  params: {
    keyVaultName:     keyVaultName
    principalId:      appService.outputs.clientPortalPrincipalId
    principalType:    'ServicePrincipal'
  }
  dependsOn: [keyVault, appService]
}

module kvAccessAdvisor 'modules/keyvault-access.bicep' = {
  name: 'kv-access-advisor-hub'
  scope: rg
  params: {
    keyVaultName:     keyVaultName
    principalId:      appService.outputs.advisorHubPrincipalId
    principalType:    'ServicePrincipal'
  }
  dependsOn: [keyVault, appService]
}

// ---------------------------------------------------------------------------
// Azure Front Door (CDN + WAF)
// ---------------------------------------------------------------------------
module frontDoor 'modules/frontdoor.bicep' = {
  name: 'deploy-frontdoor'
  scope: rg
  params: {
    profileName:       frontDoorProfileName
    location:          'global'
    environment:       environment
    clientPortalHostname: appService.outputs.clientPortalHostname
    advisorHubHostname:   appService.outputs.advisorHubHostname
  }
  dependsOn: [appService]
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------
output resourceGroupName       string = rg.name
output clientPortalUrl         string = 'https://${appService.outputs.clientPortalHostname}'
output advisorHubUrl           string = 'https://${appService.outputs.advisorHubHostname}'
output cosmosEndpoint          string = cosmos.outputs.endpoint
output keyVaultUri             string = keyVault.outputs.vaultUri
output storageAccountName      string = storage.outputs.storageAccountName
output openAiEndpoint          string = openAi.outputs.endpoint
output appInsightsConnectionString string = appInsights.outputs.connectionString
output frontDoorEndpoint       string = frontDoor.outputs.endpointHostname
