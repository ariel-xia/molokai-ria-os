// =============================================================================
// Module: Azure Front Door (Standard tier) + WAF Policy
// =============================================================================

param profileName string
param location string
param environment string
param clientPortalHostname string
param advisorHubHostname string

var isProduction = environment == 'prod'
var skuName = isProduction ? 'Premium_AzureFrontDoor' : 'Standard_AzureFrontDoor'

// ---------------------------------------------------------------------------
// WAF Policy
// ---------------------------------------------------------------------------
resource wafPolicy 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name:     'waf${replace(profileName, '-', '')}policy'
  location: 'global'
  sku: {
    name: skuName
  }
  properties: {
    policySettings: {
      enabledState:    'Enabled'
      mode:            isProduction ? 'Prevention' : 'Detection'
      requestBodyCheck: 'Enabled'
    }
    managedRules: {
      managedRuleSets: [
        {
          ruleSetType:    'Microsoft_DefaultRuleSet'
          ruleSetVersion: '2.1'
          ruleSetAction:  'Block'
          ruleGroupOverrides: []
        }
        {
          ruleSetType:    'Microsoft_BotManagerRuleSet'
          ruleSetVersion: '1.1'
          ruleSetAction:  'Block'
          ruleGroupOverrides: []
        }
      ]
    }
    customRules: {
      rules: [
        {
          name:     'RateLimitRule'
          priority: 100
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          rateLimitThreshold:         300
          matchConditions: [
            {
              matchVariable:  'RequestUri'
              operator:       'Contains'
              negateCondition: false
              matchValue:     ['/api/']
              transforms:     ['Lowercase']
            }
          ]
          action: 'Block'
        }
      ]
    }
  }
  tags: {
    project:     'molokai-ria-os'
    environment: environment
  }
}

// ---------------------------------------------------------------------------
// Front Door Profile
// ---------------------------------------------------------------------------
resource frontDoorProfile 'Microsoft.Cdn/profiles@2024-02-01' = {
  name:     profileName
  location: 'global'
  sku: {
    name: skuName
  }
  properties: {}
  tags: {
    project:     'molokai-ria-os'
    environment: environment
  }
}

// ---------------------------------------------------------------------------
// Endpoint
// ---------------------------------------------------------------------------
resource frontDoorEndpoint 'Microsoft.Cdn/profiles/afdEndpoints@2024-02-01' = {
  parent: frontDoorProfile
  name:   'endpoint-${environment}'
  location: 'global'
  properties: {
    enabledState: 'Enabled'
  }
}

// ---------------------------------------------------------------------------
// Origin Group: Client Portal
// ---------------------------------------------------------------------------
resource clientPortalOriginGroup 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  parent: frontDoorProfile
  name:   'client-portal-og'
  properties: {
    loadBalancingSettings: {
      sampleSize:                   4
      successfulSamplesRequired:    3
      additionalLatencyInMilliseconds: 50
    }
    healthProbeSettings: {
      probePath:          '/api/health'
      probeRequestType:   'HEAD'
      probeProtocol:      'Https'
      probeIntervalInSeconds: 30
    }
    sessionAffinityState: 'Disabled'
  }
}

resource clientPortalOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  parent: clientPortalOriginGroup
  name:   'client-portal-origin'
  properties: {
    hostName:                   clientPortalHostname
    httpPort:                   80
    httpsPort:                  443
    originHostHeader:           clientPortalHostname
    priority:                   1
    weight:                     1000
    enabledState:               'Enabled'
    enforceCertificateNameCheck: true
  }
}

// ---------------------------------------------------------------------------
// Origin Group: Advisor Hub
// ---------------------------------------------------------------------------
resource advisorHubOriginGroup 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  parent: frontDoorProfile
  name:   'advisor-hub-og'
  properties: {
    loadBalancingSettings: {
      sampleSize:                   4
      successfulSamplesRequired:    3
      additionalLatencyInMilliseconds: 50
    }
    healthProbeSettings: {
      probePath:          '/api/health'
      probeRequestType:   'HEAD'
      probeProtocol:      'Https'
      probeIntervalInSeconds: 30
    }
    sessionAffinityState: 'Disabled'
  }
}

resource advisorHubOrigin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  parent: advisorHubOriginGroup
  name:   'advisor-hub-origin'
  properties: {
    hostName:                   advisorHubHostname
    httpPort:                   80
    httpsPort:                  443
    originHostHeader:           advisorHubHostname
    priority:                   1
    weight:                     1000
    enabledState:               'Enabled'
    enforceCertificateNameCheck: true
  }
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------
resource clientPortalRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  parent: frontDoorEndpoint
  name:   'client-portal-route'
  properties: {
    originGroup: { id: clientPortalOriginGroup.id }
    supportedProtocols:    ['Http', 'Https']
    patternsToMatch:       ['/portal/*']
    forwardingProtocol:    'HttpsOnly'
    linkToDefaultDomain:   'Enabled'
    httpsRedirect:         'Enabled'
    enabledState:          'Enabled'
    cacheConfiguration: {
      queryStringCachingBehavior: 'UseQueryString'
      compressionSettings: {
        isCompressionEnabled: true
        contentTypesToCompress: [
          'application/javascript'
          'text/css'
          'text/html'
          'application/json'
        ]
      }
    }
  }
  dependsOn: [clientPortalOrigin]
}

resource advisorHubRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  parent: frontDoorEndpoint
  name:   'advisor-hub-route'
  properties: {
    originGroup: { id: advisorHubOriginGroup.id }
    supportedProtocols:    ['Http', 'Https']
    patternsToMatch:       ['/advisor/*', '/*']
    forwardingProtocol:    'HttpsOnly'
    linkToDefaultDomain:   'Enabled'
    httpsRedirect:         'Enabled'
    enabledState:          'Enabled'
    cacheConfiguration: {
      queryStringCachingBehavior: 'UseQueryString'
      compressionSettings: {
        isCompressionEnabled: true
        contentTypesToCompress: [
          'application/javascript'
          'text/css'
          'text/html'
          'application/json'
        ]
      }
    }
  }
  dependsOn: [advisorHubOrigin]
}

// ---------------------------------------------------------------------------
// Security Policy (WAF association)
// ---------------------------------------------------------------------------
resource securityPolicy 'Microsoft.Cdn/profiles/securityPolicies@2024-02-01' = {
  parent: frontDoorProfile
  name:   'security-policy-${environment}'
  properties: {
    parameters: {
      type: 'WebApplicationFirewall'
      wafPolicy: { id: wafPolicy.id }
      associations: [
        {
          domains: [{ id: frontDoorEndpoint.id }]
          patternsToMatch: ['/*']
        }
      ]
    }
  }
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------
output endpointHostname string = frontDoorEndpoint.properties.hostName
output frontDoorId      string = frontDoorProfile.id
output wafPolicyId      string = wafPolicy.id
