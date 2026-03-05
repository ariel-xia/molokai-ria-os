// =============================================================================
// Module: Log Analytics Workspace
// =============================================================================

param name string
param location string
param environment string

var isProduction = environment == 'prod'

resource logAnalyticsWorkspace 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name:     name
  location: location
  properties: {
    sku: {
      name: 'PerGB2018'
    }
    retentionInDays: isProduction ? 90 : 30
    features: {
      enableLogAccessUsingOnlyResourcePermissions: true
    }
    workspaceCapping: {
      dailyQuotaGb: isProduction ? -1 : 2
    }
    publicNetworkAccessForIngestion: 'Enabled'
    publicNetworkAccessForQuery:     'Enabled'
  }
  tags: {
    project:     'molokai-ria-os'
    environment: environment
  }
}

output workspaceId   string = logAnalyticsWorkspace.id
output workspaceName string = logAnalyticsWorkspace.name
output customerId    string = logAnalyticsWorkspace.properties.customerId
