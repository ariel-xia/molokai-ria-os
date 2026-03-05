// Bicep parameter file — Staging environment
// Usage: az deployment sub create --template-file ../main.bicep --parameters ./staging.bicepparam

using '../main.bicep'

param environment = 'staging'
param tenantId    = '<YOUR_AZURE_TENANT_ID>'
param adminEmail  = 'millsmj@mac.com'
