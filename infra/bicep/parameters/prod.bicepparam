// Bicep parameter file — Production environment
// Usage: az deployment sub create --template-file ../main.bicep --parameters ./prod.bicepparam

using '../main.bicep'

param environment = 'prod'
param tenantId    = '<YOUR_AZURE_TENANT_ID>'
param adminEmail  = 'millsmj@mac.com'
