// Bicep parameter file — Development environment
// Usage: az deployment sub create --template-file ../main.bicep --parameters ./dev.bicepparam

using '../main.bicep'

param environment = 'dev'
param tenantId    = '<YOUR_AZURE_TENANT_ID>'
param adminEmail  = 'millsmj@mac.com'
