// =============================================================================
// Module: Application Insights
// =============================================================================

param name string
param location string
param environment string
param logAnalyticsId string

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name:     name
  location: location
  kind:     'web'
  properties: {
    Application_Type:             'web'
    WorkspaceResourceId:          logAnalyticsId
    RetentionInDays:              environment == 'prod' ? 90 : 30
    IngestionMode:                'LogAnalytics'
    publicNetworkAccessForIngestion: 'Enabled'
    publicNetworkAccessForQuery:     'Enabled'
    DisableIpMasking:                false
    SamplingPercentage:              environment == 'prod' ? 100 : 50
  }
  tags: {
    project:     'molokai-ria-os'
    environment: environment
  }
}

output instrumentationKey  string = appInsights.properties.InstrumentationKey
output connectionString    string = appInsights.properties.ConnectionString
output appInsightsId       string = appInsights.id
output appInsightsName     string = appInsights.name
