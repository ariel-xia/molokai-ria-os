// =============================================================================
// Module: Cosmos DB
// =============================================================================

param accountName string
param location string
param environment string
param logAnalyticsWorkspaceId string

var databaseName = 'molokai-ria'

// Serverless for dev/staging; provisioned throughput for prod
var isProduction = environment == 'prod'

resource cosmosAccount 'Microsoft.DocumentDB/databaseAccounts@2024-02-15-preview' = {
  name:     accountName
  location: location
  kind:     'GlobalDocumentDB'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    databaseAccountOfferType: 'Standard'
    consistencyPolicy: {
      defaultConsistencyLevel: isProduction ? 'Session' : 'Eventual'
    }
    locations: [
      {
        locationName:     location
        failoverPriority: 0
        isZoneRedundant:  isProduction
      }
    ]
    capabilities: isProduction ? [] : [
      { name: 'EnableServerless' }
    ]
    enableAutomaticFailover:    isProduction
    enableMultipleWriteLocations: false
    backupPolicy: {
      type: isProduction ? 'Continuous' : 'Periodic'
      periodicModeProperties: isProduction ? null : {
        backupIntervalInMinutes:        240
        backupRetentionIntervalInHours: 720
        backupStorageRedundancy:        'Local'
      }
    }
    publicNetworkAccess: 'Enabled'
    disableLocalAuth:    false
    minimalTlsVersion:   'Tls12'
    cors: []
  }
  tags: {
    project:     'molokai-ria-os'
    environment: environment
  }
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------
resource database 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-02-15-preview' = {
  parent: cosmosAccount
  name:   databaseName
  properties: {
    resource: {
      id: databaseName
    }
    options: isProduction ? {
      autoscaleSettings: {
        maxThroughput: 4000
      }
    } : {}
  }
}

// ---------------------------------------------------------------------------
// Container: agentSessions  (partition: /sessionId)
// ---------------------------------------------------------------------------
resource agentSessionsContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-02-15-preview' = {
  parent: database
  name:   'agentSessions'
  properties: {
    resource: {
      id:           'agentSessions'
      partitionKey: {
        paths: ['/sessionId']
        kind:  'Hash'
        version: 2
      }
      defaultTtl: 2592000 // 30 days
      indexingPolicy: {
        indexingMode: 'consistent'
        includedPaths: [
          { path: '/sessionId/?' }
          { path: '/repId/?' }
          { path: '/clientId/?' }
          { path: '/createdAt/?' }
          { path: '/status/?' }
        ]
        excludedPaths: [
          { path: '/messages/*' }
          { path: '/_etag/?' }
        ]
      }
      conflictResolutionPolicy: {
        mode: 'LastWriterWins'
        conflictResolutionPath: '/_ts'
      }
    }
    options: isProduction ? {
      autoscaleSettings: { maxThroughput: 1000 }
    } : {}
  }
}

// ---------------------------------------------------------------------------
// Container: complianceLogs  (partition: /flagId)
// ---------------------------------------------------------------------------
resource complianceLogsContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-02-15-preview' = {
  parent: database
  name:   'complianceLogs'
  properties: {
    resource: {
      id:           'complianceLogs'
      partitionKey: {
        paths: ['/flagId']
        kind:  'Hash'
        version: 2
      }
      defaultTtl: -1 // No expiry — compliance records retained indefinitely
      indexingPolicy: {
        indexingMode: 'consistent'
        includedPaths: [
          { path: '/flagId/?' }
          { path: '/repId/?' }
          { path: '/clientId/?' }
          { path: '/severity/?' }
          { path: '/flagType/?' }
          { path: '/createdAt/?' }
          { path: '/resolvedAt/?' }
          { path: '/status/?' }
        ]
        excludedPaths: [
          { path: '/rawContent/*' }
          { path: '/_etag/?' }
        ]
      }
      conflictResolutionPolicy: {
        mode: 'LastWriterWins'
        conflictResolutionPath: '/_ts'
      }
    }
    options: isProduction ? {
      autoscaleSettings: { maxThroughput: 1000 }
    } : {}
  }
}

// ---------------------------------------------------------------------------
// Container: usageTracking  (partition: /repId)
// ---------------------------------------------------------------------------
resource usageTrackingContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-02-15-preview' = {
  parent: database
  name:   'usageTracking'
  properties: {
    resource: {
      id:           'usageTracking'
      partitionKey: {
        paths: ['/repId']
        kind:  'Hash'
        version: 2
      }
      defaultTtl: 94608000 // 3 years (regulatory retention)
      indexingPolicy: {
        indexingMode: 'consistent'
        includedPaths: [
          { path: '/repId/?' }
          { path: '/agentId/?' }
          { path: '/eventType/?' }
          { path: '/timestamp/?' }
          { path: '/tokensUsed/?' }
          { path: '/costUsd/?' }
        ]
        excludedPaths: [
          { path: '/requestPayload/*' }
          { path: '/_etag/?' }
        ]
      }
      conflictResolutionPolicy: {
        mode: 'LastWriterWins'
        conflictResolutionPath: '/_ts'
      }
    }
    options: isProduction ? {
      autoscaleSettings: { maxThroughput: 1000 }
    } : {}
  }
}

// ---------------------------------------------------------------------------
// Container: approvalQueue  (partition: /requestId)
// ---------------------------------------------------------------------------
resource approvalQueueContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-02-15-preview' = {
  parent: database
  name:   'approvalQueue'
  properties: {
    resource: {
      id:           'approvalQueue'
      partitionKey: {
        paths: ['/requestId']
        kind:  'Hash'
        version: 2
      }
      defaultTtl: 7776000 // 90 days
      indexingPolicy: {
        indexingMode: 'consistent'
        includedPaths: [
          { path: '/requestId/?' }
          { path: '/repId/?' }
          { path: '/clientId/?' }
          { path: '/requestType/?' }
          { path: '/status/?' }
          { path: '/priority/?' }
          { path: '/createdAt/?' }
          { path: '/expiresAt/?' }
        ]
        excludedPaths: [
          { path: '/payload/*' }
          { path: '/_etag/?' }
        ]
      }
      conflictResolutionPolicy: {
        mode: 'LastWriterWins'
        conflictResolutionPath: '/_ts'
      }
    }
    options: isProduction ? {
      autoscaleSettings: { maxThroughput: 1000 }
    } : {}
  }
}

// ---------------------------------------------------------------------------
// Diagnostic Settings
// ---------------------------------------------------------------------------
resource diagnostics 'Microsoft.Insights/diagnosticSettings@2021-05-01-preview' = {
  name:  'diag-cosmos'
  scope: cosmosAccount
  properties: {
    workspaceId: logAnalyticsWorkspaceId
    logs: [
      {
        category: 'DataPlaneRequests'
        enabled:  true
        retentionPolicy: { days: isProduction ? 90 : 30, enabled: true }
      }
      {
        category: 'QueryRuntimeStatistics'
        enabled:  true
        retentionPolicy: { days: isProduction ? 90 : 30, enabled: true }
      }
      {
        category: 'ControlPlaneRequests'
        enabled:  true
        retentionPolicy: { days: isProduction ? 90 : 30, enabled: true }
      }
    ]
    metrics: [
      {
        category: 'Requests'
        enabled:  true
        retentionPolicy: { days: isProduction ? 90 : 30, enabled: true }
      }
    ]
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------
output endpoint         string = cosmosAccount.properties.documentEndpoint
output accountName      string = cosmosAccount.name
output databaseName     string = database.name
output principalId      string = cosmosAccount.identity.principalId
