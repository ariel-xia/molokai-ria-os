// =============================================================================
// Module: Key Vault RBAC Access Policy
// Grants "Key Vault Secrets User" role to a managed identity principal
// =============================================================================

param keyVaultName string
param principalId string
param principalType string = 'ServicePrincipal'

// Key Vault Secrets User role definition ID
var kvSecretsUserRoleId = '4633458b-17de-408a-b874-0445c86b69e6'

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

resource roleAssignment 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name:  guid(keyVault.id, principalId, kvSecretsUserRoleId)
  scope: keyVault
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', kvSecretsUserRoleId)
    principalId:      principalId
    principalType:    principalType
  }
}

output roleAssignmentId string = roleAssignment.id
