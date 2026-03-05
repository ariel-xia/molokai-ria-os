// =============================================================================
// Module: Azure Blob Storage
// =============================================================================

param storageAccountName string
param location string
param environment string
param logAnalyticsWorkspaceId string

var isProduction = environment == 'prod'

resource storageAccount 'Microsoft.Storage/storageAccounts@2023-04-01' = {
  name:     storageAccountName
  location: location
  kind:     'StorageV2'
  sku: {
    name: isProduction ? 'Standard_GRS' : 'Standard_LRS'
  }
  properties: {
    accessTier:                 'Hot'
    supportsHttpsTrafficOnly:   true
    minimumTlsVersion:          'TLS1_2'
    allowBlobPublicAccess:      false
    allowSharedKeyAccess:       true // Required for connection strings
    allowCrossTenantReplication: false
    networkAcls: {
      defaultAction:  'Allow'
      bypass:         'AzureServices,Logging,Metrics'
      ipRules:        []
      virtualNetworkRules: []
    }
    encryption: {
      requireInfrastructureEncryption: isProduction
      services: {
        blob: { enabled: true; keyType: 'Account' }
        file: { enabled: true; keyType: 'Account' }
        table: { enabled: true; keyType: 'Account' }
        queue: { enabled: true; keyType: 'Account' }
      }
      keySource: 'Microsoft.Storage'
    }
  }
  tags: {
    project:     'molokai-ria-os'
    environment: environment
  }
}

// ---------------------------------------------------------------------------
// Blob Service (enable versioning, soft delete)
// ---------------------------------------------------------------------------
resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-04-01' = {
  parent: storageAccount
  name:   'default'
  properties: {
    isVersioningEnabled: true
    deleteRetentionPolicy: {
      enabled: true
      days:    isProduction ? 30 : 7
    }
    containerDeleteRetentionPolicy: {
      enabled: true
      days:    isProduction ? 30 : 7
    }
    cors: {
      corsRules: [
        {
          allowedOrigins:  isProduction ? ['https://app.molokairia.com', 'https://portal.molokairia.com'] : ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002']
          allowedMethods:  ['GET', 'PUT', 'POST', 'DELETE', 'HEAD', 'OPTIONS']
          allowedHeaders:  ['*']
          exposedHeaders:  ['*']
          maxAgeInSeconds: 3600
        }
      ]
    }
  }
}

// ---------------------------------------------------------------------------
// Container: client-documents  (private, client file uploads)
// ---------------------------------------------------------------------------
resource clientDocumentsContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-04-01' = {
  parent: blobService
  name:   'client-documents'
  properties: {
    publicAccess:          'None'
    metadata: {
      purpose:     'client-uploaded-documents'
      environment: environment
    }
  }
}

// ---------------------------------------------------------------------------
// Container: compliance-exports  (private, WORM immutable for prod)
// ---------------------------------------------------------------------------
resource complianceExportsContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-04-01' = {
  parent: blobService
  name:   'compliance-exports'
  properties: {
    publicAccess: 'None'
    metadata: {
      purpose:     'compliance-audit-exports'
      environment: environment
      retention:   '7-years'
    }
  }
}

// ---------------------------------------------------------------------------
// Container: education-library  (private, advisor education content)
// ---------------------------------------------------------------------------
resource educationLibraryContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-04-01' = {
  parent: blobService
  name:   'education-library'
  properties: {
    publicAccess: 'None'
    metadata: {
      purpose:     'advisor-education-content'
      environment: environment
    }
  }
}

// ---------------------------------------------------------------------------
// Container: temp-uploads  (private, short-lived pre-processing)
// ---------------------------------------------------------------------------
resource tempUploadsContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-04-01' = {
  parent: blobService
  name:   'temp-uploads'
  properties: {
    publicAccess: 'None'
    metadata: {
      purpose:     'temporary-processing-buffer'
      environment: environment
    }
  }
}

// ---------------------------------------------------------------------------
// Lifecycle Management Policy
// ---------------------------------------------------------------------------
resource lifecyclePolicy 'Microsoft.Storage/storageAccounts/managementPolicies@2023-04-01' = {
  parent: storageAccount
  name:   'default'
  properties: {
    policy: {
      rules: [
        {
          name:    'tier-client-docs-to-cool'
          enabled: true
          type:    'Lifecycle'
          definition: {
            filters: {
              blobTypes:    ['blockBlob']
              prefixMatch:  ['client-documents/']
            }
            actions: {
              baseBlob: {
                tierToCool:   { daysAfterModificationGreaterThan: 90  }
                tierToArchive: { daysAfterModificationGreaterThan: 365 }
                delete:        { daysAfterModificationGreaterThan: isProduction ? 2555 : 365 } // 7 years prod
              }
              snapshot: {
                delete: { daysAfterCreationGreaterThan: isProduction ? 90 : 30 }
              }
            }
          }
        }
        {
          name:    'delete-temp-uploads'
          enabled: true
          type:    'Lifecycle'
          definition: {
            filters: {
              blobTypes:   ['blockBlob']
              prefixMatch: ['temp-uploads/']
            }
            actions: {
              baseBlob: {
                delete: { daysAfterModificationGreaterThan: 1 }
              }
            }
          }
        }
        {
          name:    'tier-compliance-exports'
          enabled: true
          type:    'Lifecycle'
          definition: {
            filters: {
              blobTypes:   ['blockBlob']
              prefixMatch: ['compliance-exports/']
            }
            actions: {
              baseBlob: {
                tierToCool:    { daysAfterModificationGreaterThan: 30  }
                tierToArchive: { daysAfterModificationGreaterThan: 180 }
                // No delete — compliance WORM policy handles retention
              }
            }
          }
        }
        {
          name:    'tier-education-library'
          enabled: true
          type:    'Lifecycle'
          definition: {
            filters: {
              blobTypes:   ['blockBlob']
              prefixMatch: ['education-library/']
            }
            actions: {
              baseBlob: {
                tierToCool:    { daysAfterLastAccessTimeGreaterThan: 60  }
                tierToArchive: { daysAfterLastAccessTimeGreaterThan: 180 }
              }
            }
          }
        }
      ]
    }
  }
}

// ---------------------------------------------------------------------------
// Immutable Storage (WORM) for compliance-exports — prod only
// Applied at account level via management lock; container-level via policy
// ---------------------------------------------------------------------------
resource complianceImmutabilityPolicy 'Microsoft.Storage/storageAccounts/blobServices/containers/immutabilityPolicies@2023-04-01' = if (isProduction) {
  parent: complianceExportsContainer
  name:   'default'
  properties: {
    immutabilityPeriodSinceCreationInDays: 2555 // 7 years
    allowProtectedAppendWrites:             true
  }
}

// ---------------------------------------------------------------------------
// Diagnostic Settings
// ---------------------------------------------------------------------------
resource storageDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name:  'diag-storage'
  scope: storageAccount
  properties: {
    workspaceId: logAnalyticsWorkspaceId
    metrics: [
      {
        category: 'Transaction'
        enabled:  true
        retentionPolicy: { days: isProduction ? 90 : 30; enabled: true }
      }
      {
        category: 'Capacity'
        enabled:  true
        retentionPolicy: { days: isProduction ? 90 : 30; enabled: true }
      }
    ]
  }
}

resource blobDiagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name:  'diag-blob'
  scope: blobService
  properties: {
    workspaceId: logAnalyticsWorkspaceId
    logs: [
      { category: 'StorageRead';   enabled: true; retentionPolicy: { days: 30; enabled: true } }
      { category: 'StorageWrite';  enabled: true; retentionPolicy: { days: 30; enabled: true } }
      { category: 'StorageDelete'; enabled: true; retentionPolicy: { days: 90; enabled: true } }
    ]
    metrics: [
      { category: 'Transaction'; enabled: true; retentionPolicy: { days: 30; enabled: true } }
    ]
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------
output storageAccountName   string = storageAccount.name
output storageAccountId     string = storageAccount.id
output primaryBlobEndpoint  string = storageAccount.properties.primaryEndpoints.blob
output connectionString     string = 'DefaultEndpointsProtocol=https;AccountName=${storageAccount.name};AccountKey=${storageAccount.listKeys().keys[0].value};EndpointSuffix=core.windows.net'
