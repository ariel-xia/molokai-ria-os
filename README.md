# Molokai RIA OS-in-a-Box

> AI-native operating system for small independent registered investment advisors (3–5 reps). A single-branded platform combining compliance infrastructure, multi-agent AI workflows, CRM automation, and client engagement.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Project Structure](#project-structure)
4. [Prerequisites](#prerequisites)
5. [Quick Start](#quick-start)
6. [Environment Variables](#environment-variables)
7. [API Documentation](#api-documentation)
8. [Agent Architecture](#agent-architecture)
9. [LLM Cost Management](#llm-cost-management)
10. [Compliance Framework](#compliance-framework)
11. [Security](#security)
12. [Deployment](#deployment)
13. [Cost Estimate](#cost-estimate)
14. [Phasing](#phasing)
15. [License](#license)

---

## Overview

Molokai RIA OS replaces the patchwork of disconnected tools that burden small RIA practices — compliance spreadsheets, manual CRM updates, email-only client communication — with a single, coherent operating system built specifically for 3–5 rep independent advisors.

**What it does:**

| Capability | Description |
|---|---|
| **Client Portal** | Branded web portal for clients: portfolio, goals, documents, chat |
| **Advisor Hub** | Internal dashboard: meeting prep, post-meeting summaries, approvals, usage |
| **AI Agent Engine** | Four categories of agents covering front-office, back-office, client-facing, and compliance workflows |
| **Compliance Infrastructure** | 100% communication capture, DLP, eDiscovery, retention policies via Microsoft Purview |
| **CRM Integration** | HubSpot two-way sync: contacts, deals, notes, onboarding pipeline |
| **Cost-Controlled LLM** | Per-rep usage tracking, model tiering, hard limits at $80/rep/month |

**Design philosophy:**

- **Read-only by default.** Agents never write, send, or execute without advisor approval. All consequential actions create an approval request.
- **Compliance-first.** Every agent call is logged with a SHA-256 hash audit trail. PII is stripped before reaching LLM APIs.
- **Azure-native.** Cosmos DB, Azure Blob, Entra ID, Azure OpenAI, Purview — no data leaves US regions.
- **Explainable projections.** Goal calculators use deterministic math; LLMs are used only for natural language explanation, not arithmetic.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      MOLOKAI RIA OS                             │
│                                                                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐ │
│  │Client Portal │  │ Advisor Hub  │  │ Teams Bot (Phase 4)  │ │
│  │(Next.js 14)  │  │ (Next.js 14) │  │ (Bot Framework)      │ │
│  │ Port 3000    │  │ Port 3001    │  │                      │ │
│  └──────┬───────┘  └──────┬───────┘  └──────────┬───────────┘ │
│         │                  │                      │             │
│  ┌──────▼──────────────────▼──────────────────────▼───────────┐│
│  │              API Layer (Express/TypeScript)                  ││
│  │  Port 4000 — all frontends point to this                    ││
│  │  /chat  /portfolio  /documents  /goals  /advisor  /comply   ││
│  │  Auth: Bearer JWT (Entra ID / B2C)                          ││
│  └──────────────────────┬──────────────────────────────────────┘│
│                         │                                       │
│  ┌──────────────────────▼──────────────────────────────────────┐│
│  │              Agent Engine (src/agents/)                      ││
│  │  ┌────────────────┐  ┌─────────────────┐                   ││
│  │  │ Front-Office   │  │  Back-Office    │                   ││
│  │  │ meeting-prep   │  │  onboarding     │                   ││
│  │  │ post-meeting   │  │  doc-manager    │                   ││
│  │  └────────────────┘  │  billing        │                   ││
│  │  ┌────────────────┐  └─────────────────┘                   ││
│  │  │ Client-Facing  │  ┌─────────────────┐                   ││
│  │  │ concierge      │  │  Compliance     │                   ││
│  │  │ goal-calc      │  │  scanner        │                   ││
│  │  └────────────────┘  │  audit-sampler  │                   ││
│  │                       │  evidence-export│                   ││
│  │  All agents extend BaseAgent            └─────────────────┘ ││
│  │  All LLM calls routed through src/lib/llm.ts               ││
│  └──────────────────────┬──────────────────────────────────────┘│
│                         │                                       │
│  ┌──────────────────────▼──────────────────────────────────────┐│
│  │              Data & Services Layer                           ││
│  │  ┌──────────┐ ┌───────────┐ ┌──────────┐ ┌──────────────┐ ││
│  │  │Cosmos DB │ │Azure Blob │ │M365 Graph│ │  HubSpot     │ ││
│  │  │(sessions,│ │(documents,│ │(calendar,│ │  (CRM: cont- │ ││
│  │  │ audit,   │ │compliance │ │ email,   │ │   acts, deals│ ││
│  │  │ usage)   │ │ exports)  │ │ SharePnt)│ │   pipeline)  │ ││
│  │  └──────────┘ └───────────┘ └──────────┘ └──────────────┘ ││
│  │  ┌──────────────────────────────────────────────────────┐  ││
│  │  │  Azure OpenAI (GPT-4.1-mini + GPT-4o deployments)   │  ││
│  │  │  East US region — no data leaves the US              │  ││
│  │  └──────────────────────────────────────────────────────┘  ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │   Compliance: Microsoft Purview                              ││
│  │   DLP policies │ eDiscovery │ Retention (7yr) │ Audit log   ││
│  │   Communication archiving (100% capture via M365)           ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │   Infrastructure: Azure (East US) — Bicep IaC               ││
│  │   App Service │ Key Vault │ App Insights │ Front Door CDN   ││
│  └─────────────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────────────┘
```

**Data flows:**

1. Client sends chat message → Client Portal → API → `ClientConciergeAgent` → `MolokaiLLMClient` → PII sanitized → Azure OpenAI → compliance-scanned → audit-logged → response returned.
2. Advisor requests meeting prep → Advisor Hub → API → `MeetingPrepAgent` → HubSpot + M365 Graph + LLM → draft brief → approval request created → advisor reviews → final brief delivered.
3. Compliance officer runs audit sample → API → `AuditSamplerAgent` → Cosmos DB → sampled sessions → evidence pack exported to Azure Blob.

---

## Project Structure

```
molokai-ria-os/
│
├── client-portal/               # Next.js 14 app — client-facing web portal
│   ├── src/
│   │   ├── app/                 # App Router pages
│   │   │   ├── auth/login/      # B2C login page
│   │   │   ├── chat/            # Client concierge chat
│   │   │   ├── documents/       # Document vault
│   │   │   ├── education/       # Education library (articles, videos)
│   │   │   ├── goals/           # Goal tracking & projection
│   │   │   ├── portfolio/       # Portfolio dashboard
│   │   │   └── layout.tsx       # Root layout with auth wrapper
│   │   ├── components/          # Reusable React components
│   │   │   ├── chat/            # ChatInterface, MessageBubble
│   │   │   ├── documents/       # FileBrowser with upload
│   │   │   ├── goals/           # GoalCard, GoalForm, ProjectionChart
│   │   │   ├── layout/          # Header, Sidebar
│   │   │   ├── portfolio/       # AllocationChart, HoldingsTable, PerformanceChart
│   │   │   └── ui/              # Design system: Button, Card, Badge, Input, Modal
│   │   ├── hooks/               # Custom React hooks
│   │   │   ├── use-auth.ts      # MSAL B2C auth hook
│   │   │   ├── use-chat.ts      # Chat state management
│   │   │   └── use-portfolio.ts # Portfolio data fetching
│   │   └── lib/
│   │       ├── api-client.ts    # Typed API fetch wrapper
│   │       ├── auth-provider.tsx # MSAL React context provider
│   │       └── msal-config.ts   # B2C authority, scopes, redirect URIs
│   ├── next.config.js
│   ├── tailwind.config.ts
│   └── package.json
│
├── advisor-hub/                 # Next.js 14 app — internal advisor dashboard
│   └── (same structure as client-portal, advisor-scoped pages)
│
├── src/                         # API + Agent Engine (Express/TypeScript)
│   ├── agents/                  # AI agent implementations
│   │   ├── base-agent.ts        # Abstract base class for all agents
│   │   ├── front-office/
│   │   │   ├── meeting-prep.ts  # Pre-meeting brief generator
│   │   │   └── post-meeting.ts  # Meeting summary + CRM updater
│   │   ├── back-office/
│   │   │   ├── onboarding.ts    # New client onboarding workflow
│   │   │   ├── document-manager.ts # Document classification + storage
│   │   │   └── billing.ts       # Fee billing summaries
│   │   ├── client-facing/
│   │   │   ├── concierge.ts     # 24/7 client chat agent
│   │   │   └── goal-calculator.ts # Deterministic projections + LLM explanations
│   │   └── compliance/
│   │       ├── scanner.ts       # Ongoing compliance scanning
│   │       ├── audit-sampler.ts # Random-sample communication reviewer
│   │       └── evidence-export.ts # SEC examination evidence packager
│   │
│   ├── api/                     # Express REST API
│   │   ├── server.ts            # Express app entry point, middleware chain
│   │   ├── middleware/
│   │   │   ├── auth.ts          # JWT validation (Entra ID + B2C), RBAC
│   │   │   └── compliance.ts    # Request/response compliance middleware
│   │   └── routes/
│   │       ├── chat.ts          # /api/chat/* — client concierge + history
│   │       ├── portfolio.ts     # /api/portfolio/* — holdings, performance
│   │       ├── documents.ts     # /api/documents/* — upload, list, download
│   │       ├── goals.ts         # /api/goals/* — CRUD, projections
│   │       ├── advisor.ts       # /api/advisor/* — meeting prep, approvals
│   │       ├── compliance.ts    # /api/compliance/* — flags, audit, export
│   │       └── onboarding.ts    # /api/onboarding/* — new client pipeline
│   │
│   ├── lib/                     # Shared service clients
│   │   ├── llm.ts               # MolokaiLLMClient — central LLM gateway
│   │   ├── pii-sanitizer.ts     # PII detection & redaction
│   │   ├── usage-tracker.ts     # Per-rep cost tracking & throttling
│   │   ├── compliance-logger.ts # Audit trail & compliance flag system
│   │   ├── cosmos.ts            # Cosmos DB service wrapper
│   │   ├── graph.ts             # Microsoft Graph client (M365)
│   │   ├── hubspot.ts           # HubSpot CRM client
│   │   ├── auth.ts              # JWT validation utilities
│   │   └── logger.ts            # Winston structured logger
│   │
│   ├── config/
│   │   ├── index.ts             # Configuration loader (env vars + Key Vault)
│   │   └── models.ts            # LLM model configs, tier selection, cost calculation
│   │
│   └── types/                   # Shared TypeScript interfaces
│       ├── agent.ts             # AgentType, AgentResponse, ApprovalRequest
│       ├── auth.ts              # UserRole, AuthUser, JWTPayload
│       ├── client.ts            # ClientProfile, Portfolio, GoalTracker
│       ├── compliance.ts        # ComplianceFlag, AuditLogEntry, ProhibitedPattern
│       ├── usage.ts             # UsageRecord, RepUsageSummary, ThrottleDecision
│       └── index.ts             # Barrel re-export
│
├── tests/                       # Test suite (this directory)
│   ├── unit/                    # Jest unit tests
│   ├── integration/             # Jest integration tests (mocked services)
│   ├── e2e/                     # Playwright end-to-end tests
│   ├── jest.config.ts
│   └── playwright.config.ts
│
├── infra/                       # Infrastructure as Code
│   ├── bicep/
│   │   ├── main.bicep           # Root deployment template (subscription scope)
│   │   ├── modules/
│   │   │   ├── appservice.bicep # App Service Plan + Web Apps (3: API, portal, hub)
│   │   │   ├── cosmos.bicep     # Cosmos DB account + containers
│   │   │   ├── keyvault.bicep   # Key Vault with RBAC access policies
│   │   │   ├── keyvault-access.bicep # MSI access grants
│   │   │   ├── openai.bicep     # Azure OpenAI resource + deployments
│   │   │   ├── storage.bicep    # Blob storage with lifecycle policies
│   │   │   ├── frontdoor.bicep  # Azure Front Door CDN + WAF
│   │   │   ├── appinsights.bicep # Application Insights + Log Analytics
│   │   │   └── loganalytics.bicep
│   │   └── parameters/
│   │       ├── dev.bicepparam
│   │       ├── staging.bicepparam
│   │       └── prod.bicepparam
│   └── scripts/
│       ├── setup-keyvault.sh    # Populates Key Vault from .env file
│       └── setup-purview.ps1    # Configures Purview DLP, retention, eDiscovery
│
├── config/                      # Environment configuration
│   ├── dev/.env.example         # Development env var template
│   ├── staging/.env.example
│   └── prod/.env.example
│
├── .github/
│   └── workflows/
│       ├── ci.yml               # PR: lint, type-check, unit + integration tests
│       ├── deploy-infra.yml     # Bicep deployment workflow
│       ├── deploy-api.yml       # API to Azure App Service
│       ├── deploy-client-portal.yml
│       └── deploy-advisor-hub.yml
│
├── package.json                 # Monorepo root (npm workspaces)
├── tsconfig.base.json           # Shared TypeScript config
├── .eslintrc.json
└── .prettierrc
```

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| **Node.js** | 20 LTS | Runtime for API and Next.js apps |
| **npm** | ≥ 10.0.0 | Package management (workspaces) |
| **Azure CLI** | Latest | Infrastructure deployment |
| **Bicep CLI** | Latest | ARM template compilation (`az bicep install`) |
| **PowerShell Core** | ≥ 7.4 | Purview setup script (`pwsh`) |
| **Git** | Latest | Source control |

**Azure subscription requirements:**

- Contributor role on the target subscription
- Azure OpenAI service enabled (apply via portal if not already provisioned)
- Azure Cosmos DB, Blob Storage, Key Vault, App Service, Application Insights, Front Door available in East US region

**Microsoft 365 requirements:**

- Microsoft 365 E3 or E5 tenant
- Microsoft Purview compliance licenses (included in E5; add-on for E3)
- Global Admin or Compliance Admin role for Purview setup
- Entra ID P1 or P2 for conditional access policies

**HubSpot requirements:**

- HubSpot account (Starter or Professional — Starter is sufficient for 3–5 reps)
- Private App Access Token with scopes: `crm.objects.contacts.read`, `crm.objects.contacts.write`, `crm.objects.deals.read`, `crm.objects.deals.write`, `crm.objects.notes.write`, `timeline`

**GitHub requirements:**

- GitHub repository with Actions enabled
- Environments configured: `dev`, `staging`, `prod`
- Secrets configured per environment (see CI/CD section)

---

## Quick Start

### 1. Clone the repository

```bash
git clone https://github.com/your-org/molokai-ria-os.git
cd molokai-ria-os
```

### 2. Copy environment files

```bash
cp config/dev/.env.example config/dev/.env
cp config/staging/.env.example config/staging/.env
cp config/prod/.env.example config/prod/.env
```

### 3. Fill in all environment variables

Open `config/dev/.env` and fill in every placeholder. See the [Environment Variables](#environment-variables) section for descriptions of each variable. The minimum required for local development:

```bash
# Azure OpenAI — create a resource in East US and deploy both models
AZURE_OPENAI_ENDPOINT=https://your-resource.openai.azure.com/
AZURE_OPENAI_KEY=your_key_here
AZURE_OPENAI_DEPLOYMENT_MINI=gpt-41-mini
AZURE_OPENAI_DEPLOYMENT_4O=gpt-4o

# Cosmos DB — create an account and database named molokai-ria
COSMOS_ENDPOINT=https://your-cosmos.documents.azure.com:443/
COSMOS_KEY=your_primary_key

# Entra ID — create an app registration in your tenant
AZURE_TENANT_ID=your-tenant-id
AZURE_CLIENT_ID=your-client-id
AZURE_CLIENT_SECRET=your-client-secret

# Skip HubSpot for local dev — all CRM calls gracefully degrade
HUBSPOT_API_KEY=optional_for_local_dev
```

### 4. Deploy infrastructure (skip for local dev against manual resources)

This step provisions all Azure resources using Bicep IaC. It creates a resource group, deploys all modules, and outputs connection strings.

```bash
# Preview what will be deployed (dry run)
npm run infra:whatif:dev

# Deploy to dev
az deployment sub create \
  --location eastus \
  --template-file infra/bicep/main.bicep \
  --parameters infra/bicep/parameters/dev.bicepparam

# Or using the npm alias:
npm run infra:deploy:dev
```

After deployment, the outputs (connection strings, endpoints) are printed to the console. Copy them into your `.env` file.

### 5. Populate Key Vault

The setup script reads your `.env` file and writes every value as a Key Vault secret, then configures the App Service to reference secrets via Key Vault references.

```bash
npm run kv:setup:dev
# Equivalent to:
bash infra/scripts/setup-keyvault.sh --environment dev --env-file config/dev/.env
```

> **Note:** Requires `az login` with at least Key Vault Secrets Officer on the Key Vault.

### 6. Configure Microsoft Purview

This script creates DLP policies, communication retention labels (7-year hold), eDiscovery cases, and audit log connectors in your M365 tenant.

```bash
npm run purview:setup:dev
# Equivalent to:
pwsh ./infra/scripts/setup-purview.ps1 -Environment dev -UseDeviceCode
```

You will be prompted for device code authentication with your M365 Global Admin or Compliance Admin account.

### 7. Install dependencies

```bash
npm install
```

This installs dependencies for all three workspaces (`client-portal`, `advisor-hub`, `src`) using npm workspaces.

### 8. Run development servers

```bash
npm run dev
```

This concurrently starts:
- Client Portal at **http://localhost:3000** (Next.js dev server)
- Advisor Hub at **http://localhost:3001** (Next.js dev server)
- API at **http://localhost:4000** (ts-node-dev with hot reload)

### 9. Verify startup

```bash
# Health check
curl http://localhost:4000/health

# Expected response:
# {"status":"ok","environment":"development","timestamp":"..."}
```

Open http://localhost:3000 to access the Client Portal login page.

---

## Environment Variables

### Core / Identity

| Variable | Description | Required | Example |
|----------|-------------|:--------:|---------|
| `NODE_ENV` | Runtime environment | Yes | `development` |
| `PORT` | API server port | No | `4000` |
| `LOG_LEVEL` | Winston log level | No | `debug` |
| `AZURE_TENANT_ID` | Entra ID tenant UUID | Yes | `xxxxxxxx-xxxx-...` |
| `AZURE_CLIENT_ID` | App registration client ID for API service principal | Yes | `xxxxxxxx-xxxx-...` |
| `AZURE_CLIENT_SECRET` | App registration client secret | Yes | `your-secret` |
| `AZURE_SUBSCRIPTION_ID` | Azure subscription ID (infra deployment only) | Infra only | `xxxxxxxx-xxxx-...` |

### Azure OpenAI

| Variable | Description | Required | Example |
|----------|-------------|:--------:|---------|
| `AZURE_OPENAI_ENDPOINT` | Azure OpenAI resource endpoint | Yes | `https://oai-molokai.openai.azure.com/` |
| `AZURE_OPENAI_KEY` | Azure OpenAI API key | Yes | `abc123...` |
| `AZURE_OPENAI_DEPLOYMENT_MINI` | Deployment name for GPT-4.1-mini (ROUTING/STANDARD tier) | Yes | `gpt-41-mini` |
| `AZURE_OPENAI_DEPLOYMENT_4O` | Deployment name for GPT-4o (COMPLEX/CLIENT_FACING tier) | Yes | `gpt-4o` |
| `AZURE_OPENAI_API_VERSION` | API version string | No | `2024-10-21` |

### Cosmos DB

| Variable | Description | Required | Example |
|----------|-------------|:--------:|---------|
| `COSMOS_ENDPOINT` | Cosmos DB account endpoint | Yes | `https://cosmos-molokai.documents.azure.com:443/` |
| `COSMOS_KEY` | Cosmos DB primary key | Yes | `your-key==` |
| `COSMOS_DATABASE` | Database name | Yes | `molokai-ria` |
| `COSMOS_CONNECTION_STRING` | Full connection string (alternative to key) | No | `AccountEndpoint=...` |

**Cosmos containers created at startup:** `agent-sessions`, `audit-logs`, `compliance-flags`, `usage-records`, `approval-requests`, `clients`

### Azure Blob Storage

| Variable | Description | Required | Example |
|----------|-------------|:--------:|---------|
| `BLOB_STORAGE_CONNECTION_STRING` | Storage account connection string | Yes | `DefaultEndpointsProtocol=https;...` |
| `BLOB_STORAGE_ACCOUNT_NAME` | Storage account name | Yes | `stmolokaria` |
| `BLOB_CONTAINER_CLIENT_DOCS` | Container for client documents | No | `client-documents` |
| `BLOB_CONTAINER_COMPLIANCE` | Container for compliance exports | No | `compliance-exports` |
| `BLOB_CONTAINER_EDUCATION` | Container for education library content | No | `education-library` |

### Microsoft 365 / Graph

| Variable | Description | Required | Example |
|----------|-------------|:--------:|---------|
| `M365_TENANT_ID` | M365 tenant UUID (may differ from Entra tenant) | Yes | `xxxxxxxx-xxxx-...` |
| `M365_CLIENT_ID` | App registration with Graph permissions | Yes | `xxxxxxxx-xxxx-...` |
| `M365_CLIENT_SECRET` | Graph app client secret | Yes | `your-secret` |

**Required Graph API permissions (application):** `Calendars.Read`, `Mail.Read`, `Sites.Read.All`, `User.Read.All`, `Files.Read.All`

### Entra External ID (B2C) — Client Portal auth

| Variable | Description | Required | Example |
|----------|-------------|:--------:|---------|
| `ENTRA_B2C_TENANT` | B2C tenant hostname | Yes | `molokairia.onmicrosoft.com` |
| `ENTRA_B2C_CLIENT_ID` | B2C application client ID | Yes | `xxxxxxxx-xxxx-...` |
| `ENTRA_B2C_CLIENT_SECRET` | B2C application client secret | Yes | `your-secret` |
| `ENTRA_B2C_POLICY` | Sign-in user flow name | Yes | `B2C_1_signupsignin` |

### HubSpot CRM

| Variable | Description | Required | Example |
|----------|-------------|:--------:|---------|
| `HUBSPOT_API_KEY` | Private App Access Token | Yes (Phase 2+) | `pat-na1-...` |
| `HUBSPOT_PORTAL_ID` | HubSpot portal (account) ID | Yes (Phase 2+) | `12345678` |

### Application Insights

| Variable | Description | Required | Example |
|----------|-------------|:--------:|---------|
| `APPLICATIONINSIGHTS_CONNECTION_STRING` | Full Application Insights connection string | No | `InstrumentationKey=...` |

### Frontend

| Variable | Description | Required | Example |
|----------|-------------|:--------:|---------|
| `NEXT_PUBLIC_API_BASE_URL` | API base URL as seen from the browser | Yes | `http://localhost:4000` |
| `NEXT_PUBLIC_B2C_CLIENT_ID` | B2C client ID for MSAL in browser | Yes | `xxxxxxxx-xxxx-...` |
| `NEXT_PUBLIC_B2C_AUTHORITY` | B2C authority URL | Yes | `https://molokairia.b2clogin.com/...` |
| `NEXT_PUBLIC_ENTRA_CLIENT_ID` | Entra ID client ID for advisor auth | Yes | `xxxxxxxx-xxxx-...` |
| `NEXT_PUBLIC_ENTRA_AUTHORITY` | Entra ID authority | Yes | `https://login.microsoftonline.com/...` |

### LLM Cost Thresholds (override defaults)

| Variable | Description | Required | Default |
|----------|-------------|:--------:|---------|
| `LLM_SOFT_LIMIT_USD` | Per-rep monthly soft limit (triggers downshift) | No | `60` |
| `LLM_HARD_LIMIT_USD` | Per-rep monthly hard limit (blocks requests) | No | `80` |
| `LLM_COST_INPUT_MINI` | Cost per input token for mini model | No | `0.00000015` |
| `LLM_COST_OUTPUT_MINI` | Cost per output token for mini model | No | `0.0000006` |
| `LLM_COST_INPUT_FULL` | Cost per input token for full model | No | `0.0000025` |
| `LLM_COST_OUTPUT_FULL` | Cost per output token for full model | No | `0.00001` |

---

## API Documentation

All API endpoints require a Bearer JWT token in the `Authorization` header, validated against Entra ID (advisors) or Entra External ID B2C (clients).

**Base URL (dev):** `http://localhost:4000`

**Common error codes:**

| Code | Meaning |
|------|---------|
| `400` | Bad Request — missing or invalid input |
| `401` | Unauthorized — missing or invalid token |
| `403` | Forbidden — insufficient role/permissions |
| `404` | Not Found |
| `429` | Too Many Requests — rate limited |
| `500` | Internal Server Error |
| `503` | Service Unavailable — LLM hard limit reached |

---

### Chat API `/api/chat/*`

#### `POST /api/chat/message`

Send a message to the AI concierge. Returns a response or triggers an approval workflow if the response matches content policy patterns.

**Auth:** CLIENT or higher  
**Permission:** `chat:client_agent`  
**Rate limit:** 20 requests / 15 minutes per user

**Request:**
```json
{
  "message": "What is my current portfolio value?",
  "sessionId": "optional-existing-session-uuid",
  "stream": false
}
```

**Response (non-streaming):**
```json
{
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "message": "Your portfolio is currently valued at $287,432. Your largest holding is VTI at 35% of the portfolio...",
  "approvalRequired": false,
  "approvalRequestId": null,
  "complianceFlagCount": 0,
  "tokensUsed": 412,
  "cost": 0.000062
}
```

**Streaming response (`stream: true`):** Returns `text/event-stream` (SSE). Events are newline-delimited JSON:
```
data: {"type":"chunk","content":"Your portfolio"}
data: {"type":"chunk","content":" is currently valued"}
data: {"type":"done","metadata":{"tokensUsed":412,"cost":0.000062,"sessionId":"..."}}
```

**Error — usage limit:**
```json
{
  "error": "Usage limit reached. Current spend: $81.20 of $80 limit.",
  "code": "USAGE_LIMIT_EXCEEDED"
}
```

---

#### `GET /api/chat/history/:sessionId`

Retrieve message history for a chat session.

**Auth:** CLIENT (own sessions only), ADVISOR (own rep's sessions), COMPLIANCE_OFFICER/ADMIN (all)

**Response:**
```json
{
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "agentType": "CLIENT_FACING",
  "startTime": "2025-06-01T14:30:00.000Z",
  "endTime": null,
  "status": "ACTIVE",
  "messages": [
    {
      "role": "user",
      "content": "What is my current portfolio value?",
      "timestamp": "2025-06-01T14:30:01.000Z"
    },
    {
      "role": "assistant",
      "content": "Your portfolio is currently valued at $287,432...",
      "timestamp": "2025-06-01T14:30:02.000Z"
    }
  ],
  "totalTokens": 412
}
```

---

#### `POST /api/chat/escalate`

Escalate a chat conversation to the advisor for human follow-up.

**Auth:** CLIENT  
**Permission:** `chat:client_agent`

**Request:**
```json
{
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "reason": "I want to change my risk profile",
  "message": "I would like to discuss updating my investment risk tolerance."
}
```

**Response:**
```json
{
  "escalationId": "7f3a9c12-...",
  "message": "Your request has been sent to your advisor. They will follow up with you shortly.",
  "estimatedResponseTime": "1 business day"
}
```

---

### Portfolio API `/api/portfolio/*`

#### `GET /api/portfolio/:clientId`

Retrieve a client's full portfolio including holdings, cash balance, and unrealized gains.

**Auth:** CLIENT (own portfolio), ADVISOR (clients assigned to rep), ADMIN  
**Permission:** `read:client_portfolio`

**Response:**
```json
{
  "clientId": "client-uuid",
  "accountNumber": "****4721",
  "totalValue": 287432.00,
  "totalCostBasis": 235294.24,
  "totalUnrealizedGainLoss": 52137.76,
  "dayChange": 977.26,
  "dayChangePct": 0.34,
  "cashBalance": 28743.20,
  "asOf": "2025-06-01T20:00:00.000Z",
  "custodian": "Schwab",
  "holdings": [
    {
      "symbol": "VTI",
      "name": "Vanguard Total Stock Market ETF",
      "quantity": 200,
      "marketValue": 100601.20,
      "costBasis": 80480.96,
      "unrealizedGainLoss": 20120.24,
      "unrealizedGainLossPct": 25.0,
      "sector": "Diversified",
      "assetClass": "EQUITY",
      "lastPrice": 503.006,
      "priceAsOf": "2025-06-01T20:00:00.000Z"
    }
  ]
}
```

---

#### `GET /api/portfolio/:clientId/performance`

Portfolio performance metrics for a given time period.

**Query params:** `period` — one of `1D`, `1W`, `1M`, `3M`, `6M`, `YTD`, `1Y`, `3Y`, `5Y`, `ALL`

**Response:**
```json
{
  "clientId": "client-uuid",
  "period": "YTD",
  "returnPct": 11.4,
  "returnAbs": 29412.50,
  "benchmarkReturnPct": 9.8,
  "alpha": 1.6,
  "sharpeRatio": 1.42,
  "maxDrawdown": -4.2,
  "startValue": 258019.50,
  "endValue": 287432.00,
  "startDate": "2025-01-01T00:00:00.000Z",
  "endDate": "2025-06-01T20:00:00.000Z"
}
```

---

#### `GET /api/portfolio/:clientId/allocation`

Asset allocation breakdown by class, sector, and geography.

**Response:**
```json
{
  "clientId": "client-uuid",
  "byAssetClass": {
    "EQUITY": 0.55,
    "FIXED_INCOME": 0.25,
    "CASH": 0.10,
    "REAL_ESTATE": 0.10,
    "ALTERNATIVE": 0.00,
    "COMMODITY": 0.00
  },
  "bySector": {
    "Technology": 0.22,
    "Healthcare": 0.13,
    "Financials": 0.12
  },
  "byGeography": {
    "US": 0.70,
    "International Developed": 0.20,
    "Emerging Markets": 0.10
  },
  "targetAllocation": { "EQUITY": 0.60, "FIXED_INCOME": 0.30, "CASH": 0.10 },
  "drift": { "EQUITY": -0.05, "FIXED_INCOME": -0.05, "CASH": 0.00 }
}
```

---

### Documents API `/api/documents/*`

#### `POST /api/documents/upload`

Upload a document to the client vault. Files are stored in Azure Blob, metadata in Cosmos DB.

**Auth:** CLIENT (own documents), ADVISOR (client's documents), ADMIN  
**Permission:** `write:client_documents`  
**Content-Type:** `multipart/form-data`

**Request fields:**
- `file` — the file (PDF, DOC, DOCX, PNG, JPG; max 25 MB)
- `clientId` — target client UUID
- `documentType` — one of `ID`, `ADDRESS_PROOF`, `W9`, `IPS`, `ACCOUNT_FORM`, `RISK_QUESTIONNAIRE`, `OTHER`
- `notes` (optional) — free text description

**Response:**
```json
{
  "docId": "doc-uuid",
  "name": "john-smith-w9.pdf",
  "type": "W9",
  "uploadedAt": "2025-06-01T14:35:00.000Z",
  "sharePointUrl": "https://yourtenant.sharepoint.com/sites/...",
  "verified": false,
  "sizeBytes": 124928
}
```

---

#### `GET /api/documents/:clientId`

List all documents for a client.

**Query params:** `type` (filter by document type), `verified` (`true`/`false`)

**Response:**
```json
{
  "clientId": "client-uuid",
  "documents": [
    {
      "docId": "doc-uuid",
      "name": "john-smith-w9.pdf",
      "type": "W9",
      "uploadedAt": "2025-06-01T14:35:00.000Z",
      "verified": true,
      "verifiedBy": "advisor-uuid",
      "verifiedAt": "2025-06-01T16:00:00.000Z"
    }
  ],
  "total": 1
}
```

---

#### `GET /api/documents/:clientId/:docId/download`

Generate a short-lived (15-minute) SAS URL for downloading a document.

**Auth:** Owner client, assigned advisor, or ADMIN

**Response:**
```json
{
  "downloadUrl": "https://stmolokai.blob.core.windows.net/client-documents/...",
  "expiresAt": "2025-06-01T14:50:00.000Z",
  "fileName": "john-smith-w9.pdf"
}
```

---

### Goals API `/api/goals/*`

#### `POST /api/goals`

Create a new financial goal for a client.

**Auth:** CLIENT (own goals), ADVISOR  
**Permission:** `write:client_goals`

**Request:**
```json
{
  "clientId": "client-uuid",
  "goalType": "RETIREMENT",
  "name": "Retirement at 65",
  "targetAmount": 2000000,
  "targetDate": "2045-01-01",
  "currentAmount": 380000,
  "monthlyContribution": 3500
}
```

**Response:**
```json
{
  "goalId": "goal-uuid",
  "clientId": "client-uuid",
  "goalType": "RETIREMENT",
  "name": "Retirement at 65",
  "targetAmount": 2000000,
  "currentAmount": 380000,
  "targetDate": "2045-01-01T00:00:00.000Z",
  "monthlyContribution": 3500,
  "projectedValue": 2187432.50,
  "onTrack": true,
  "createdAt": "2025-06-01T14:40:00.000Z"
}
```

---

#### `POST /api/goals/:goalId/project`

Run a deterministic projection for a goal with custom parameters.

**Request:**
```json
{
  "currentAmount": 380000,
  "monthlyContribution": 3500,
  "expectedAnnualReturn": 0.07,
  "inflationRate": 0.03,
  "years": 20,
  "targetAmount": 2000000
}
```

**Response:**
```json
{
  "projectedValue": 2187432.50,
  "inflationAdjustedValue": 1211845.30,
  "totalContributions": 1220000,
  "totalGrowth": 967432.50,
  "onTrack": true,
  "gapAmount": -187432.50,
  "requiredMonthlyContribution": 3180.22,
  "yearByYearProjection": [
    { "year": 1, "projectedValue": 424812.34, "contributions": 42000, "growth": 2812.34 },
    { "year": 2, "projectedValue": 472384.67, "contributions": 42000, "growth": 5572.33 }
  ]
}
```

---

#### `GET /api/goals/:clientId`

List all goals for a client with current projection status.

---

#### `PUT /api/goals/:goalId`

Update goal parameters (contribution amount, target date, etc.).

---

#### `DELETE /api/goals/:goalId`

Soft-delete a goal (archived, not permanently removed — data retention rules apply).

---

### Advisor API `/api/advisor/*`

All advisor routes require ADVISOR, ADMIN, or COMPLIANCE_OFFICER role.

#### `GET /api/advisor/clients`

List all clients assigned to the authenticated advisor's rep ID.

**Response:**
```json
{
  "repId": "rep-uuid",
  "clients": [
    {
      "clientId": "client-uuid",
      "hubspotId": "hs-contact-id",
      "firstName": "Jane",
      "lastName": "Smith",
      "email": "jane@example.com",
      "onboardingStatus": "ACTIVE",
      "riskProfile": "MODERATE",
      "aum": 287432.00
    }
  ],
  "total": 12
}
```

---

#### `GET /api/advisor/meeting-prep/:clientId`

Generate an AI-powered pre-meeting brief for a client. Pulls portfolio snapshot, goal status, recent communications, and upcoming calendar events.

**Query params:** `meetingDate` — ISO date string of the scheduled meeting

**Response:**
```json
{
  "sessionId": "session-uuid",
  "clientId": "client-uuid",
  "approvalRequired": false,
  "brief": {
    "clientName": "Jane Smith",
    "meetingDate": "2025-06-05",
    "portfolioSnapshot": "Portfolio at $287,432, up 11.4% YTD, 0.5% above benchmark...",
    "goalStatus": "Retirement goal on track (projected $2.19M vs $2.0M target)...",
    "recentActivity": "Last contact: April 15. Jane inquired about rebalancing...",
    "suggestedAgendaItems": [
      "Review Q2 performance vs benchmark",
      "Discuss rebalancing — equity allocation is 5% below target",
      "Update beneficiary designations (not reviewed in 3 years)"
    ],
    "complianceNotes": "IPS last updated 18 months ago — recommend review"
  },
  "tokensUsed": 1842,
  "cost": 0.00461
}
```

---

#### `POST /api/advisor/post-meeting/:clientId`

Submit meeting notes for AI-powered summary generation, CRM update, and follow-up task creation.

**Request:**
```json
{
  "sessionId": "session-uuid",
  "rawNotes": "Discussed Q2 performance. Client happy with returns. Agreed to rebalance in July. Need to send updated IPS. Client's daughter starting college 2027 — add education goal.",
  "meetingDate": "2025-06-05T14:00:00.000Z"
}
```

**Response:**
```json
{
  "approvalRequired": true,
  "approvalRequestId": "approval-uuid",
  "draftSummary": "Meeting held June 5, 2025. Topics: Q2 performance review...",
  "draftActions": [
    { "task": "Rebalance portfolio", "dueDate": "2025-07-15", "owner": "advisor" },
    { "task": "Send updated IPS to client", "dueDate": "2025-06-12", "owner": "advisor" },
    { "task": "Create education savings goal — college 2027", "dueDate": "2025-06-07", "owner": "system" }
  ],
  "message": "Summary and action items drafted. Please review and approve before CRM update."
}
```

---

#### `GET /api/advisor/approvals`

List pending approval requests for the authenticated advisor.

**Query params:** `status` (`PENDING`, `APPROVED`, `REJECTED`), `limit`, `offset`

**Response:**
```json
{
  "approvals": [
    {
      "requestId": "approval-uuid",
      "agentType": "FRONT_OFFICE",
      "action": "POST_MEETING_CRM_UPDATE",
      "clientId": "client-uuid",
      "priority": "HIGH",
      "createdAt": "2025-06-05T15:30:00.000Z",
      "status": "PENDING",
      "draftContent": "Meeting summary: ...",
      "context": "Post-meeting summary requires advisor review before CRM update"
    }
  ],
  "total": 3
}
```

---

#### `POST /api/advisor/approvals/:requestId/approve`

Approve a pending agent action. For post-meeting summaries, this triggers CRM update. For meeting prep, this marks the brief as reviewed.

**Request:**
```json
{
  "reviewerNotes": "Approved. Looks accurate."
}
```

**Response:**
```json
{
  "requestId": "approval-uuid",
  "status": "APPROVED",
  "resolvedAt": "2025-06-05T15:45:00.000Z",
  "resolvedBy": "rep-uuid",
  "executionResult": "CRM updated with meeting summary and 3 follow-up tasks"
}
```

---

#### `POST /api/advisor/approvals/:requestId/reject`

Reject a pending agent action. The draft is discarded and the reason is logged.

**Request:**
```json
{
  "reviewerNotes": "Summary is inaccurate — do not update CRM."
}
```

---

#### `GET /api/advisor/usage`

View LLM usage and cost for the authenticated advisor for the current month.

**Response:**
```json
{
  "repId": "rep-uuid",
  "month": "2025-06",
  "totalCost": 42.18,
  "softLimit": 60.00,
  "hardLimit": 80.00,
  "warningTriggered": false,
  "hardLimitTriggered": false,
  "totalInteractions": 487,
  "byAgentType": {
    "FRONT_OFFICE": { "cost": 18.40, "interactions": 124 },
    "BACK_OFFICE": { "cost": 8.22, "interactions": 201 },
    "CLIENT_FACING": { "cost": 15.56, "interactions": 162 }
  },
  "byModel": {
    "gpt-4o": { "cost": 33.96, "tokens": 3396000 },
    "gpt-41-mini": { "cost": 8.22, "tokens": 5480000 }
  }
}
```

---

### Compliance API `/api/compliance/*`

All compliance routes require COMPLIANCE_OFFICER or ADMIN role.

#### `GET /api/compliance/flags`

Query compliance flags with filtering. Used by the compliance officer dashboard.

**Query params:** `repId`, `severity` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), `type`, `startDate`, `endDate`, `resolved`, `limit`, `offset`

**Response:**
```json
{
  "flags": [
    {
      "flagId": "flag-uuid",
      "severity": "HIGH",
      "type": "PROHIBITED_LANGUAGE",
      "source": "SCANNER",
      "content": "guaranteed return",
      "context": "...our strategy has a guaranteed return of 8%...",
      "detectedAt": "2025-06-01T09:15:00.000Z",
      "repId": "rep-uuid",
      "resolution": null
    }
  ],
  "total": 1,
  "limit": 50,
  "offset": 0
}
```

---

#### `PUT /api/compliance/flags/:flagId`

Update a compliance flag with a resolution decision.

**Request:**
```json
{
  "resolution": "FALSE_POSITIVE",
  "resolutionNotes": "Context reviewed — this was referring to a historical fixed-rate bond, not an investment promise."
}
```

---

#### `GET /api/compliance/audit-log`

Query the immutable audit log. Entries contain hashes, not raw content.

**Query params:** `actor`, `action`, `startDate`, `endDate`, `limit`, `offset`

**Response:**
```json
{
  "entries": [
    {
      "entryId": "entry-uuid",
      "timestamp": "2025-06-01T14:30:02.000Z",
      "actor": "rep-uuid",
      "actorRole": "CLIENT_FACING",
      "action": "chat_completion",
      "resource": "llm",
      "resourceId": "gpt-4o",
      "inputHash": "sha256:a3f8b2...",
      "outputHash": "sha256:c7d1e4...",
      "modelUsed": "gpt-4o",
      "tokenCount": 412,
      "estimatedCost": 0.000062,
      "sessionId": "session-uuid",
      "approvalStatus": "AUTO"
    }
  ],
  "total": 4821
}
```

---

#### `POST /api/compliance/export`

Generate an evidence pack (zip archive) for SEC examination or legal hold. Creates a tamper-evident export in Azure Blob with SHA-256 checksum.

**Request:**
```json
{
  "dateRangeStart": "2025-01-01",
  "dateRangeEnd": "2025-06-01",
  "repIds": ["rep-uuid-1", "rep-uuid-2"],
  "includedTypes": ["audit-logs", "compliance-flags", "agent-sessions"]
}
```

**Response:**
```json
{
  "packId": "pack-uuid",
  "status": "GENERATING",
  "estimatedCompletionSeconds": 45,
  "message": "Evidence pack generation started. Poll GET /api/compliance/export/pack-uuid for status."
}
```

---

#### `GET /api/compliance/dashboard`

Aggregated compliance metrics for a reporting period.

**Query params:** `period` (YYYY-MM format)

---

### Onboarding API `/api/onboarding/*`

#### `POST /api/onboarding/start`

Initiate a new client onboarding workflow. Creates a HubSpot deal, Cosmos client record, and onboarding checklist.

**Auth:** ADVISOR or ADMIN  
**Permission:** `write:client_onboarding`

**Request:**
```json
{
  "firstName": "John",
  "lastName": "Doe",
  "email": "john.doe@example.com",
  "phone": "+1-555-0100",
  "investableAssets": 500000,
  "investmentHorizonYears": 20,
  "riskProfile": "MODERATE"
}
```

**Response:**
```json
{
  "clientId": "new-client-uuid",
  "hubspotContactId": "hs-id",
  "onboardingStatus": "IN_PROGRESS",
  "nextStep": "KYC_PENDING",
  "documentChecklist": [
    { "type": "ID", "required": true, "uploaded": false },
    { "type": "ADDRESS_PROOF", "required": true, "uploaded": false },
    { "type": "W9", "required": true, "uploaded": false },
    { "type": "RISK_QUESTIONNAIRE", "required": true, "uploaded": false }
  ],
  "onboardingSessionId": "session-uuid"
}
```

---

#### `GET /api/onboarding/:clientId/status`

Check onboarding progress and outstanding checklist items.

#### `POST /api/onboarding/:clientId/complete`

Mark onboarding as complete (after all documents verified and compliance review passed). Activates the client account.

---

## Agent Architecture

All agents extend `BaseAgent`, which provides:
- `callLLM()` — routes through `MolokaiLLMClient` with automatic PII sanitization, cost tracking, and compliance logging
- `buildResponse()` — wraps LLM output in `AgentResponse` type
- `sanitizeInput()` — strips PII before processing
- `createApprovalRequest()` — queues consequential actions for advisor review

### Front-Office Co-Pilot

These agents operate in the Advisor Hub and process advisor-facing workflows.

#### `MeetingPrepAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | Advisor opens meeting prep for a client; scheduled pre-meeting trigger (1 hour before) |
| **Inputs** | Client profile from Cosmos, portfolio snapshot from custodian API, recent HubSpot CRM notes, M365 calendar event metadata, outstanding compliance flags |
| **Outputs** | Structured meeting brief: portfolio summary, goal status, recommended agenda items, compliance notes |
| **Model** | GPT-4o (`COMPLEX` tier) |
| **Approval workflow** | Auto-delivered (read-only, informational output) |
| **Safety rails** | No client data sent without rep authentication; output does not include actionable trade instructions |

#### `PostMeetingAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | Advisor submits raw meeting notes via Advisor Hub |
| **Inputs** | Raw notes text (PII-sanitized before LLM), client context, pre-meeting brief |
| **Outputs** | Structured meeting summary, follow-up action list, draft CRM note, draft compliance attestation |
| **Model** | GPT-4o (`COMPLEX` tier) |
| **Approval workflow** | **Always requires approval.** Draft goes to pending queue; advisor reviews and approves before CRM is updated or tasks are created |
| **Safety rails** | Advisor cannot approve trade instructions; content policy blocks unauthorized advice language |

---

### Back-Office Operations

#### `OnboardingAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | New client created via `POST /api/onboarding/start` |
| **Inputs** | Client profile form data, document upload events |
| **Outputs** | Onboarding checklist generation, document classification, KYC status updates, HubSpot deal progression |
| **Model** | GPT-4.1-mini (`STANDARD` tier) |
| **Approval workflow** | Advisor approval required before final account activation |
| **Safety rails** | Document classification is AI-assisted but verified manually; no PII stored in LLM prompts |

#### `DocumentManagerAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | Document uploaded to client vault |
| **Inputs** | Document metadata, OCR text (via Azure Cognitive Services) |
| **Outputs** | Document type classification, completeness check, SharePoint filing |
| **Model** | GPT-4.1-mini (`ROUTING` tier) |
| **Approval workflow** | Auto (classification only); manual verification for KYC documents |
| **Safety rails** | Raw document content never sent to LLM; only OCR-extracted text after PII sanitization |

#### `BillingAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | Monthly billing cycle trigger |
| **Inputs** | Portfolio AUM values, fee schedule from HubSpot, prior billing records |
| **Outputs** | Draft billing statements, AUM-based fee calculations, billing reminder emails |
| **Model** | GPT-4.1-mini (`STANDARD` tier) |
| **Approval workflow** | Advisor approval required before any billing communications are sent |
| **Safety rails** | Fee calculations use deterministic math; LLM only generates natural language explanations |

---

### Client-Facing 24/7

#### `ClientConciergeAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | Client sends a message via Client Portal chat |
| **Inputs** | Client message (PII-sanitized), conversation history, portfolio snapshot, goal status |
| **Outputs** | Conversational response to portfolio questions, goal inquiries, document requests, general FAQ |
| **Model** | GPT-4o (`CLIENT_FACING` tier, max 4,096 output tokens) |
| **Approval workflow** | Investment advice language triggers content policy → approval queue. Client receives "your advisor will follow up" message |
| **Safety rails** | Cannot give specific investment recommendations. Cannot give account numbers. Cannot access other clients' data. 20 req/15min rate limit per client |

#### `GoalCalculatorAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | Client requests a goal projection; advisor runs goal analysis |
| **Inputs** | Projection parameters (current amount, contribution, rate, years, target) |
| **Outputs** | Deterministic projection (no AI for math), year-by-year chart data, LLM-generated plain-English explanation |
| **Model** | GPT-4o (`CLIENT_FACING` tier) — **for explanation text only** |
| **Approval workflow** | Auto (projections are illustrative, include disclaimer) |
| **Safety rails** | Math is 100% deterministic — compound interest formula only. Disclaimer always appended: "These projections are for illustrative purposes only and are not guaranteed." |

---

### Compliance & Supervision

#### `ComplianceScannerAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | Every LLM response (via `scanForComplianceIssues()` in `compliance-logger.ts`) |
| **Inputs** | LLM output text, conversation context |
| **Outputs** | Compliance flags with severity and pattern match context |
| **Model** | None — regex-based pattern matching (no LLM cost for compliance scanning) |
| **Approval workflow** | CRITICAL/HIGH flags create advisor alert; CRITICAL flags block output delivery |
| **Safety rails** | Runs synchronously before response is returned to client; cannot be bypassed |

**Monitored patterns:**

| Pattern | Severity | Example |
|---------|----------|---------|
| Guaranteed returns | HIGH | "guaranteed return of 8%" |
| Risk-free claims | HIGH | "no-risk investment" |
| Insider trading language | CRITICAL | "insider information about the stock" |
| Direct trade instructions | HIGH | "buy 100 shares of AAPL" |
| Unapproved promotions | MEDIUM | "limited time offer, act now" |
| Performance promises | HIGH | "will definitely perform" |
| PII in output | CRITICAL | SSN, account number detected in LLM output |

#### `AuditSamplerAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | Weekly schedule, or on-demand by compliance officer |
| **Inputs** | Cosmos DB agent sessions from the target period |
| **Outputs** | Random sample of N sessions (SEC-standard 10% or configurable), structured sample report |
| **Model** | GPT-4.1-mini (`ROUTING` tier) — for generating the summary report |
| **Approval workflow** | Compliance officer reviews sampled sessions in the Compliance Dashboard |
| **Safety rails** | Sampling is statistically random; advisor cannot influence which sessions are sampled |

#### `EvidenceExportAgent`

| Property | Detail |
|----------|--------|
| **Trigger** | Compliance officer initiates via `POST /api/compliance/export` |
| **Inputs** | Date range, rep IDs, data types to include |
| **Outputs** | ZIP archive in Azure Blob: audit logs (JSON), compliance flags (CSV), session transcripts (JSONL), SHA-256 manifest |
| **Model** | None — data aggregation and packaging only |
| **Approval workflow** | Download URL expires in 7 days; access is logged; requires COMPLIANCE_OFFICER role |
| **Safety rails** | Exports are write-once (WORM-compliant via Azure Blob immutability). Checksums verified on download |

---

## LLM Cost Management

Molokai RIA OS targets **$80/rep/month** based on ~800 interactions (mix of client chat, meeting prep, and back-office tasks).

### Model Tiering

All LLM calls are routed through `src/lib/llm.ts → MolokaiLLMClient.chat()`. The model selected depends on the agent type and the current rep's usage level.

| Tier | Model | Use Cases | Approx. Cost |
|------|-------|-----------|-------------|
| `ROUTING` | GPT-4.1-mini | Classification, routing, simple Q&A, compliance scanning | ~$0.40/1M input tokens |
| `STANDARD` | GPT-4.1-mini | Document processing, onboarding, back-office tasks | ~$0.40/1M input tokens |
| `COMPLEX` | GPT-4o | Meeting prep, post-meeting summaries, complex analysis | ~$2.50/1M input tokens |
| `CLIENT_FACING` | GPT-4o | Client chat, goal explanations | ~$2.50/1M input tokens |

### Threshold Enforcement

The `checkThrottle()` function in `usage-tracker.ts` is called before every LLM request:

```
Rep monthly spend:

$0 ──────────────── $60 ──────── $80 ────────
  Normal operation    │           │
                   Soft limit  Hard limit
                   (warning +  (requests
                   downshift)   rejected)
```

**$60 soft limit:** Warning alert triggered. All `COMPLEX` and `CLIENT_FACING` tier requests are downshifted to GPT-4.1-mini automatically. Advisor receives a notification.

**$80 hard limit:** All new requests are rejected with HTTP 503. Usage is paused until the billing month resets (1st of next month) or the limit is manually raised by an admin.

**Model downshift logic** (in `checkThrottle()`):

```typescript
// If soft limit reached, pass cheaperModel to checkThrottle
// The function returns:
{
  throttled: false,
  downshift: {
    originalModel: "gpt-4o",
    downshiftedModel: "gpt-41-mini",
    reason: "AT_SOFT_LIMIT",
    currentCost: 62.40,
    threshold: 60.00
  }
}
```

### Monthly Reset

Usage resets on the first of each month. The `currentMonth()` helper generates a `YYYY-MM` key used as a Cosmos DB partition key for usage records. Historical data is retained indefinitely for compliance.

### Cost Estimation Model

| Scenario | Model | Estimated Cost |
|---------|-------|---------------|
| Client chat message (500 tokens in, 300 out) | GPT-4o | $0.0043 |
| Meeting prep brief (2,000 tokens in, 800 out) | GPT-4o | $0.013 |
| Document classification (200 tokens) | GPT-4.1-mini | $0.00008 |
| 800 interactions/month (realistic mix) | Blended | ~$75–$80 |

---

## Compliance Framework

### Regulatory Coverage

| Regulation | Requirement | Implementation |
|------------|-------------|----------------|
| **SEC Rule 17a-4 / Rule 204-2** | Books & records — 7-year retention | Azure Blob WORM + Purview retention labels (2,557 days) |
| **Reg S-P (2024 amendments)** | Client data safeguarding, breach notification | Entra ID MFA, Key Vault secrets, Azure DLP, 30-day breach notification workflow |
| **SEC Marketing Rule (Rule 206(4)-1)** | Advertisements must not contain untrue statements, must include disclosures | Content policy regex (prohibited language + performance claims), approval workflow for all client communications |
| **Communication Archiving** | 100% capture of business communications | M365 communication compliance policy captures all Teams, Exchange, and AI chat sessions |
| **FINRA 3110 (if applicable)** | Supervisory procedures | Audit sampling, approval workflow, exception reports |

### Data Residency

All data is stored in **Azure East US region only**. This is enforced at the infrastructure level via Bicep location parameters. Azure OpenAI calls are made to an East US endpoint.

### Communication Archiving

The Purview setup script creates a **Communication Compliance policy** that captures:
- All M365 Teams messages
- All Exchange emails sent/received by rep mailboxes
- AI chat sessions (archived from Cosmos DB to SharePoint via Logic App)

Archives are retained for 7 years (2,557 days) in immutable storage and indexed for eDiscovery search.

### DLP Policies

Purview DLP is configured to block:
- SSNs, EINs, credit card numbers in outbound emails
- Account numbers in Teams messages
- PII in SharePoint uploads (if unencrypted)

The `pii-sanitizer.ts` module provides a second layer of PII detection that strips PII before any LLM API call.

### Audit Trail

Every agent action creates an `AuditLogEntry` in Cosmos DB containing:
- SHA-256 hash of the sanitized input (not the raw text)
- SHA-256 hash of the output
- Model used, token count, estimated cost
- Approval status and reviewer identity (if applicable)
- Session ID linking to the full conversation

Audit logs are append-only (enforced by Cosmos DB role policy — no update/delete operations granted to the API service principal on the audit-logs container).

---

## Security

### Authentication

| User Type | Identity Provider | Token Type |
|-----------|------------------|------------|
| **Advisors / Internal** | Microsoft Entra ID | Bearer JWT (RS256, validated against JWKS endpoint) |
| **Clients** | Entra External ID (B2C) | Bearer JWT (RS256, B2C policy JWKS) |
| **Service-to-service** | Managed Identity / Client credentials | OBO token |

### Authorization (RBAC)

```typescript
enum UserRole {
  CLIENT = 'CLIENT',
  ADVISOR = 'ADVISOR',
  ADMIN = 'ADMIN',
  COMPLIANCE_OFFICER = 'COMPLIANCE_OFFICER',
}
```

Route-level guards via `requireRoles()` and `requirePermissions()` middleware. Permissions are scoped (e.g., `read:client_portfolio`, `write:client_goals`, `write:compliance_flags`).

### Data Encryption

| Layer | Method |
|-------|--------|
| **At rest — Cosmos DB** | Azure-managed keys (CMK optional for prod) |
| **At rest — Blob Storage** | Azure-managed keys + Blob immutability for compliance containers |
| **In transit** | TLS 1.3 enforced (App Service minimum TLS 1.2, Front Door forces TLS 1.3) |
| **Sensitive fields** | `taxId`, `dateOfBirth` encrypted at the application layer before storage |
| **Secrets** | All stored in Azure Key Vault; App Service reads via Key Vault references (never plain-text env vars in prod) |

### PII Sanitization

`src/lib/pii-sanitizer.ts` runs on every LLM message before it is sent to Azure OpenAI. Detected PII is replaced with typed placeholders (`[REDACTED_SSN]`, `[REDACTED_EMAIL]`, etc.). The original→placeholder mapping is stored encrypted, referenced by a `mappingId`.

Patterns detected:
- Social Security Numbers (XXX-XX-XXXX and 9-digit)
- Employer Identification Numbers (XX-XXXXXXX)
- Credit card numbers (Visa, MC, Amex, Discover)
- Phone numbers (US format)
- Email addresses
- Date of birth (when labeled)
- Passport numbers

### Agent Safety Rails

- **Read-only by default.** Agents have no write permissions to external systems without an approved `ApprovalRequest`.
- **Content policy.** Output is scanned before delivery. Investment advice language triggers approval queue.
- **Compliance logger.** Every LLM call is logged. Cannot be disabled per-call.
- **Rate limiting.** 20 req/15 min for client chat. Per-rep monthly spend limits.
- **Input validation.** All API inputs validated with Zod schemas.

---

## Deployment

### Infrastructure (Bicep IaC)

```
infra/bicep/main.bicep
  └── Subscription-level deployment
      └── Resource Group: rg-molokai-ria-{env}
          ├── App Service Plan (P2v3 for prod, B2 for dev)
          ├── Web Apps: api, client-portal, advisor-hub
          ├── Cosmos DB: molokai-ria database, 6 containers
          ├── Azure OpenAI: gpt-4.1-mini + gpt-4o deployments
          ├── Blob Storage: 3 containers with lifecycle policies
          ├── Key Vault: RBAC-enabled, no access policies
          ├── Application Insights + Log Analytics Workspace
          └── Azure Front Door: CDN + WAF (Standard tier)
```

**Deployment commands:**

```bash
# Deploy to dev
az deployment sub create \
  --location eastus \
  --template-file infra/bicep/main.bicep \
  --parameters infra/bicep/parameters/dev.bicepparam

# Deploy to staging
az deployment sub create \
  --location eastus \
  --template-file infra/bicep/main.bicep \
  --parameters infra/bicep/parameters/staging.bicepparam

# Deploy to prod
az deployment sub create \
  --location eastus \
  --template-file infra/bicep/main.bicep \
  --parameters infra/bicep/parameters/prod.bicepparam
```

### CI/CD (GitHub Actions)

**`ci.yml`** — triggers on every PR to `main`:
1. `npm ci`
2. `npm run lint`
3. `npm run type-check`
4. `npm test` (unit + integration)

**`deploy-infra.yml`** — triggers on push to `main`, manual dispatch:
- Uses OIDC federated identity (no static secrets)
- Deploys Bicep with `--what-if` preview on PRs
- Full deploy on merge

**`deploy-api.yml`**, **`deploy-client-portal.yml`**, **`deploy-advisor-hub.yml`**:
1. `npm run build`
2. Deploy to Azure App Service (production slot → swap after health check)

### Environments

| Environment | Branch | Azure Slot | URL |
|-------------|--------|------------|-----|
| `dev` | `develop` | Direct deploy | `https://api-molokai-ria-dev.azurewebsites.net` |
| `staging` | `main` (staging slot) | Staging slot | `https://api-molokai-ria-staging.azurewebsites.net` |
| `prod` | After slot swap | Production slot | `https://api.molokairia.com` (custom domain) |

### Blue-Green Deployment

Production uses App Service deployment slots:
1. Deploy new version to `staging` slot
2. Run smoke tests against staging slot URL
3. Swap `staging` ↔ `production` (zero-downtime swap)
4. If issues arise, swap back in < 30 seconds

---

## Cost Estimate

Monthly per-rep operational costs (East US pricing, approximate):

| Component | Usage Assumption | Monthly Cost |
|-----------|-----------------|-------------|
| **Azure OpenAI (GPT-4o)** | 400 complex interactions × ~3,000 tokens avg | ~$30.00 |
| **Azure OpenAI (GPT-4.1-mini)** | 400 simple interactions × ~2,000 tokens avg | ~$5.00 |
| **Cosmos DB** (serverless) | ~50,000 RUs/day | ~$3.00 |
| **Azure Blob Storage** | 10 GB documents + compliance exports | ~$2.00 |
| **App Service** (P2v3, shared across 5 reps) | 1/5 share of $300/month | ~$60.00 |
| **Azure OpenAI (service)** | Included above | $0 |
| **Application Insights** | 5 GB log ingestion / month | ~$3.00 |
| **Azure Front Door** | Standard tier, shared | ~$5.00 |
| **Key Vault** | 10,000 operations / month | ~$0.30 |
| **M365 E3 + Purview** | Per-user license (advisor) | ~$36.00 |
| **HubSpot Starter** (shared, 5 reps) | 1/5 share of $50/month | ~$10.00 |
| **Total (infra only, per rep)** | | **~$154/rep/month** |
| **LLM only (within $80 target)** | 800 interactions, blended model | **~$75–$80/rep** |

> App Service, Front Door, and M365 costs are shared across all reps on the platform. The per-rep infrastructure cost decreases significantly as the rep count grows.

**5-rep firm total infrastructure estimate: ~$770/month + LLM costs ($375–$400/month) = ~$1,150–$1,200/month.**

---

## Phasing

### Phase 1 — Months 1–3: Client Portal + Client-Facing Agent
**Goal:** Give clients a branded portal and 24/7 AI concierge.

- Client Portal (Next.js): login, portfolio view, goals, documents, education library
- `ClientConciergeAgent` with compliance guardrails
- Chat API with streaming and escalation
- Basic Cosmos DB data model
- Entra B2C authentication
- Core compliance infrastructure (PII sanitizer, compliance logger, audit trail)

**Success criteria:** 3 pilot clients actively using the portal; 0 compliance incidents; LLM cost < $80/rep.

---

### Phase 2 — Months 4–6: Advisor Hub + Front-Office Co-Pilot
**Goal:** Give advisors a meeting intelligence tool and approval workflow.

- Advisor Hub (Next.js): client list, meeting prep, post-meeting, approvals queue
- `MeetingPrepAgent` and `PostMeetingAgent`
- HubSpot CRM two-way sync
- M365 Graph calendar integration
- Advisor API routes
- Usage tracking dashboard

**Success criteria:** Advisors using meeting prep for 80%+ of client meetings; post-meeting notes time reduced by 50%.

---

### Phase 3 — Months 7–9: Back-Office + Compliance Agents
**Goal:** Automate onboarding and give compliance officer a supervision dashboard.

- `OnboardingAgent`, `DocumentManagerAgent`, `BillingAgent`
- `ComplianceScannerAgent` (already active from Phase 1), `AuditSamplerAgent`, `EvidenceExportAgent`
- Compliance Dashboard in Advisor Hub
- Evidence pack generation
- Full Purview integration

**Success criteria:** Onboarding time < 2 business days end-to-end; compliance officer using dashboard weekly.

---

### Phase 4 — Months 10–12: Teams Integration, Mobile, Power BI
**Goal:** Meet advisors where they work; give firm principals executive visibility.

- Microsoft Teams bot (Bot Framework SDK) for advisor alerts and approval workflow
- Progressive Web App (PWA) for client portal mobile experience
- Power BI dashboard: AUM trends, goal attainment rates, compliance KPIs, LLM cost tracking
- Automated billing workflow
- Custom domain + branded email notifications

**Success criteria:** 90% of approval decisions made via Teams; Power BI dashboard reviewed in monthly firm principal meeting.

---

## License

**Proprietary — Molokai Group. All rights reserved.**

This software is confidential and proprietary to Molokai Group. Unauthorized copying, distribution, modification, or use of this software, via any medium, is strictly prohibited. See your engagement agreement for permitted use terms.
