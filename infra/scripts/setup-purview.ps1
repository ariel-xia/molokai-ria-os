#Requires -Version 7.0
#Requires -Modules @{ModuleName='ExchangeOnlineManagement'; ModuleVersion='3.0.0'}
<#
.SYNOPSIS
    Configures Microsoft 365 Purview compliance policies for Molokai RIA OS.

.DESCRIPTION
    Sets up the following Purview / M365 compliance features:
      - Retention labels and policies (7-year, 3-year, 1-year)
      - Communication compliance policy for RIA supervision
      - DLP policies for SSN, account numbers, and financial PII
      - eDiscovery case template for regulatory investigations

.PARAMETER TenantId
    Azure AD / M365 tenant ID.

.PARAMETER ClientId
    App registration client ID with compliance admin permissions.

.PARAMETER ClientSecret
    App registration client secret (or use -UseDeviceCode for interactive).

.PARAMETER UseDeviceCode
    Use device code flow instead of client credentials.

.PARAMETER Environment
    Target environment: dev, staging, or prod.

.PARAMETER WhatIf
    Show what would happen without making changes.

.EXAMPLE
    ./setup-purview.ps1 -TenantId "xxxx" -ClientId "yyyy" -ClientSecret "zzzz" -Environment prod
#>

[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory)][string]$TenantId,
    [Parameter(Mandatory)][string]$ClientId,
    [Parameter()][string]$ClientSecret,
    [Parameter()][switch]$UseDeviceCode,
    [Parameter()][ValidateSet('dev','staging','prod')][string]$Environment = 'dev',
    [Parameter()][switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# ─── Colours ─────────────────────────────────────────────────────────────────
function Write-Info  { param([string]$Msg) Write-Host "[INFO]  $Msg" -ForegroundColor Cyan }
function Write-Ok    { param([string]$Msg) Write-Host "[OK]    $Msg" -ForegroundColor Green }
function Write-Warn  { param([string]$Msg) Write-Host "[WARN]  $Msg" -ForegroundColor Yellow }
function Write-Err   { param([string]$Msg) Write-Host "[ERROR] $Msg" -ForegroundColor Red }

# ─── Module check ────────────────────────────────────────────────────────────
$requiredModules = @(
    'ExchangeOnlineManagement'   # Covers compliance cmdlets (Security & Compliance PowerShell)
)
foreach ($mod in $requiredModules) {
    if (-not (Get-Module -ListAvailable -Name $mod)) {
        Write-Info "Installing module: $mod"
        Install-Module -Name $mod -Scope CurrentUser -Force -AllowClobber -Repository PSGallery
    }
}

# ─── Connect ──────────────────────────────────────────────────────────────────
Write-Info "Connecting to Security & Compliance Center (Tenant: $TenantId)..."

if ($UseDeviceCode) {
    Connect-IPPSSession -UseDeviceAuthentication
} else {
    if ([string]::IsNullOrEmpty($ClientSecret)) {
        throw "Provide -ClientSecret or use -UseDeviceCode"
    }
    $secureSecret = ConvertTo-SecureString $ClientSecret -AsPlainText -Force
    $credential   = New-Object PSCredential($ClientId, $secureSecret)
    Connect-IPPSSession -AppId $ClientId -Organization "$TenantId" -CertificateThumbprint $null -Credential $credential
}

Write-Ok "Connected to compliance endpoint."

# ─── Helper ───────────────────────────────────────────────────────────────────
function Invoke-ComplianceAction {
    param([string]$Description, [scriptblock]$Action)
    if ($DryRun) {
        Write-Warn "[DRY-RUN] Would execute: $Description"
        return
    }
    Write-Info "Executing: $Description"
    try {
        & $Action
        Write-Ok "Completed: $Description"
    } catch {
        Write-Warn "Non-fatal error in '$Description': $_"
    }
}

# =============================================================================
# 1. RETENTION LABELS
# =============================================================================
Write-Host "`n═══ RETENTION LABELS ═══" -ForegroundColor Magenta

# 7-Year Retention (SEC Rule 17a-4, FINRA Rule 4511)
Invoke-ComplianceAction -Description "Create 7-Year Retention Label" -Action {
    $existing = Get-ComplianceTag -Identity "RIA-Retention-7Year" -ErrorAction SilentlyContinue
    if (-not $existing) {
        New-ComplianceTag `
            -Name                      "RIA-Retention-7Year" `
            -Comment                   "SEC Rule 17a-4 / FINRA 4511 — 7 year retention for trade records, correspondence, and client account records" `
            -RetentionAction           "Keep" `
            -RetentionDuration         2556 `
            -RetentionType             "CreationAgeInDays" `
            -IsRecordLabel             $true `
            -Regulatory                $false
    } else {
        Write-Info "Label 'RIA-Retention-7Year' already exists, skipping."
    }
}

# 3-Year Retention (FINRA Rule 4512 — Customer account info)
Invoke-ComplianceAction -Description "Create 3-Year Retention Label" -Action {
    $existing = Get-ComplianceTag -Identity "RIA-Retention-3Year" -ErrorAction SilentlyContinue
    if (-not $existing) {
        New-ComplianceTag `
            -Name             "RIA-Retention-3Year" `
            -Comment          "FINRA Rule 4512 — 3 year retention for customer account information" `
            -RetentionAction  "Keep" `
            -RetentionDuration 1095 `
            -RetentionType    "CreationAgeInDays" `
            -IsRecordLabel    $false
    } else {
        Write-Info "Label 'RIA-Retention-3Year' already exists, skipping."
    }
}

# 1-Year Retention (General operational records)
Invoke-ComplianceAction -Description "Create 1-Year Retention Label" -Action {
    $existing = Get-ComplianceTag -Identity "RIA-Retention-1Year" -ErrorAction SilentlyContinue
    if (-not $existing) {
        New-ComplianceTag `
            -Name             "RIA-Retention-1Year" `
            -Comment          "General operational records — 1 year minimum retention" `
            -RetentionAction  "Keep" `
            -RetentionDuration 365 `
            -RetentionType    "CreationAgeInDays" `
            -IsRecordLabel    $false
    } else {
        Write-Info "Label 'RIA-Retention-1Year' already exists, skipping."
    }
}

# Publish retention labels across Exchange, SharePoint, OneDrive, Teams
Invoke-ComplianceAction -Description "Publish retention labels" -Action {
    $policyName = "Molokai-RIA-Retention-Policy-${Environment}"
    $existing = Get-RetentionCompliancePolicy -Identity $policyName -ErrorAction SilentlyContinue
    if (-not $existing) {
        New-RetentionCompliancePolicy `
            -Name             $policyName `
            -Comment          "Auto-applies Molokai RIA retention labels across M365 workloads" `
            -ExchangeLocation All `
            -SharePointLocation All `
            -OneDriveLocation All `
            -TeamsChannelLocation All `
            -TeamsChatLocation All `
            -Enabled          $true

        New-RetentionComplianceRule `
            -Name                 "${policyName}-Rule" `
            -Policy               $policyName `
            -PublishComplianceTag "RIA-Retention-7Year"
    } else {
        Write-Info "Retention policy '$policyName' already exists, skipping."
    }
}

# =============================================================================
# 2. COMMUNICATION COMPLIANCE (Supervision)
# =============================================================================
Write-Host "`n═══ COMMUNICATION COMPLIANCE ═══" -ForegroundColor Magenta

Invoke-ComplianceAction -Description "Create RIA communication compliance policy" -Action {
    $policyName = "Molokai-RIA-CommCompliance-${Environment}"
    $existing = Get-SupervisoryReviewPolicyV2 -Identity $policyName -ErrorAction SilentlyContinue
    if (-not $existing) {
        # Create the supervisory review policy
        New-SupervisoryReviewPolicyV2 `
            -Name     $policyName `
            -Comment  "Monitors advisor communications for FINRA/SEC compliance — investment advice, suitability, and prohibited content" `
            -Reviewers @("millsmj@mac.com")  # Update with actual compliance officers

        # Add rule: capture all advisor email and Teams messages, 10% sample
        New-SupervisoryReviewRule `
            -Name              "${policyName}-Rule" `
            -Policy            $policyName `
            -SamplingRate      10 `
            -Condition         "((NOT(Reviewee:ComplianceOfficer)) AND (Subject:investment OR Subject:portfolio OR Subject:recommendation OR Subject:trade OR Subject:performance OR Body:guaranteed OR Body:'risk-free' OR Body:'no risk'))"
    } else {
        Write-Info "Communication compliance policy '$policyName' already exists, skipping."
    }
}

# =============================================================================
# 3. DLP POLICIES
# =============================================================================
Write-Host "`n═══ DATA LOSS PREVENTION POLICIES ═══" -ForegroundColor Magenta

# DLP Policy: SSN + Financial PII
Invoke-ComplianceAction -Description "Create DLP policy for SSN and financial account numbers" -Action {
    $policyName = "Molokai-RIA-DLP-Financial-PII-${Environment}"
    $existing = Get-DlpCompliancePolicy -Identity $policyName -ErrorAction SilentlyContinue
    if (-not $existing) {
        New-DlpCompliancePolicy `
            -Name             $policyName `
            -Comment          "Prevents sharing of SSNs, bank account numbers, and credit card numbers outside the organization" `
            -ExchangeLocation All `
            -SharePointLocation All `
            -OneDriveLocation All `
            -TeamsLocation    All `
            -Mode             $(if ($Environment -eq 'prod') { 'Enable' } else { 'TestWithNotifications' })

        # Rule: Block external sharing of SSN + financial data
        New-DlpComplianceRule `
            -Name                           "${policyName}-SSN-External" `
            -Policy                         $policyName `
            -ContentContainsSensitiveInformation @(
                @{ Name = "U.S. Social Security Number (SSN)";     minCount = 1 },
                @{ Name = "U.S. Bank Account Number";              minCount = 1 },
                @{ Name = "Credit Card Number";                    minCount = 1 },
                @{ Name = "U.S. Individual Taxpayer Identification Number (ITIN)"; minCount = 1 }
            ) `
            -SentTo                         "NotInOrganization" `
            -BlockAccess                    $true `
            -BlockAccessScope               "All" `
            -NotifyUser                     @("SiteAdmin") `
            -NotifyEmailMessage             "You attempted to share content containing sensitive financial information (SSN, bank account, or credit card numbers) outside the organization. This action was blocked per Molokai RIA compliance policy." `
            -GenerateAlert                  "SiteAdmin" `
            -IncidentReportContent          @("Title", "Severity", "Service", "Rules", "SensitiveInformation") `
            -ReportSeverityLevel            "High"
    } else {
        Write-Info "DLP policy '$policyName' already exists, skipping."
    }
}

# DLP Policy: Investment Account Numbers
Invoke-ComplianceAction -Description "Create DLP policy for investment account numbers" -Action {
    $policyName = "Molokai-RIA-DLP-InvAccounts-${Environment}"
    $existing = Get-DlpCompliancePolicy -Identity $policyName -ErrorAction SilentlyContinue
    if (-not $existing) {
        New-DlpCompliancePolicy `
            -Name             $policyName `
            -Comment          "Prevents unauthorized sharing of investment account numbers and brokerage credentials" `
            -ExchangeLocation All `
            -SharePointLocation All `
            -OneDriveLocation All `
            -TeamsLocation    All `
            -Mode             $(if ($Environment -eq 'prod') { 'Enable' } else { 'TestWithNotifications' })

        New-DlpComplianceRule `
            -Name                           "${policyName}-AcctNumbers" `
            -Policy                         $policyName `
            -ContentContainsSensitiveInformation @(
                @{ Name = "U.S. Financial Account Number"; minCount = 1 }
            ) `
            -SentTo                         "NotInOrganization" `
            -BlockAccess                    $true `
            -BlockAccessScope               "All" `
            -NotifyUser                     @("SiteAdmin") `
            -GenerateAlert                  "SiteAdmin" `
            -ReportSeverityLevel            "Medium"
    } else {
        Write-Info "DLP policy '$policyName' already exists, skipping."
    }
}

# =============================================================================
# 4. eDISCOVERY CASE TEMPLATE
# =============================================================================
Write-Host "`n═══ eDISCOVERY CASE TEMPLATE ═══" -ForegroundColor Magenta

Invoke-ComplianceAction -Description "Create eDiscovery case template for regulatory investigations" -Action {
    $caseName = "Molokai-RIA-Regulatory-Template-${Environment}"
    $existing = Get-ComplianceCase -Identity $caseName -ErrorAction SilentlyContinue
    if (-not $existing) {
        # Create the template case
        New-ComplianceCase `
            -Name        $caseName `
            -Description "Template case for SEC/FINRA regulatory investigations. Clone this case when opening a new regulatory inquiry. Pre-configured search queries and legal holds for standard RIA investigation patterns." `
            -CaseType    eDiscovery

        Write-Info "Created eDiscovery case: $caseName"

        # Add a content search for standard RIA investigation patterns
        New-ComplianceSearch `
            -Name          "${caseName}-StandardSearch" `
            -Case          $caseName `
            -ExchangeLocation All `
            -SharePointLocation All `
            -OneDriveLocation All `
            -TeamsLocation All `
            -ContentMatchQuery "(investment OR portfolio OR recommendation OR trade OR 'front running' OR 'insider' OR churning OR suitability OR 'best interest') AND (Date: 2020-01-01..2030-12-31)"

        Write-Info "Created template search query in case."
    } else {
        Write-Info "eDiscovery case '$caseName' already exists, skipping."
    }
}

# =============================================================================
# Summary
# =============================================================================
Write-Host "`n═══ PURVIEW SETUP COMPLETE ═══" -ForegroundColor Green
Write-Ok "Environment: $Environment"
Write-Ok "Retention labels:           RIA-Retention-7Year, RIA-Retention-3Year, RIA-Retention-1Year"
Write-Ok "Retention policy:           Molokai-RIA-Retention-Policy-${Environment}"
Write-Ok "Communication compliance:   Molokai-RIA-CommCompliance-${Environment}"
Write-Ok "DLP — Financial PII:        Molokai-RIA-DLP-Financial-PII-${Environment}"
Write-Ok "DLP — Investment Accounts:  Molokai-RIA-DLP-InvAccounts-${Environment}"
Write-Ok "eDiscovery template:        Molokai-RIA-Regulatory-Template-${Environment}"

if ($Environment -ne 'prod') {
    Write-Warn "DLP policies are in TestWithNotifications mode for $Environment."
    Write-Warn "Run with -Environment prod to enable enforcement mode."
}

# Disconnect
Disconnect-ExchangeOnline -Confirm:$false 2>/dev/null
Write-Ok "Disconnected from compliance endpoint."
