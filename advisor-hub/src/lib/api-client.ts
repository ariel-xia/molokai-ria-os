import { z } from 'zod'

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'https://api.molokai-ria.com/v1'

// ─── API Error ────────────────────────────────────────────────────────────────

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// ─── Core fetch wrapper ───────────────────────────────────────────────────────

async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string; params?: Record<string, string | number | boolean> } = {}
): Promise<T> {
  const { token, params, ...fetchOptions } = options

  let url = `${API_BASE}${path}`
  if (params) {
    const qs = new URLSearchParams(
      Object.entries(params).reduce((acc, [k, v]) => {
        acc[k] = String(v)
        return acc
      }, {} as Record<string, string>)
    )
    url += `?${qs.toString()}`
  }

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'X-Client': 'advisor-hub/1.0',
    ...(fetchOptions.headers || {}),
  }

  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`
  }

  const response = await fetch(url, { ...fetchOptions, headers })

  if (!response.ok) {
    let errorData: { code?: string; message?: string; details?: unknown } = {}
    try {
      errorData = await response.json()
    } catch {
      // ignore parse errors
    }
    throw new ApiError(
      response.status,
      errorData.code || 'UNKNOWN_ERROR',
      errorData.message || `HTTP ${response.status}`,
      errorData.details
    )
  }

  return response.json() as Promise<T>
}

// ─── API Client factory ───────────────────────────────────────────────────────

export function createApiClient(getToken: () => Promise<string | null>) {
  async function withToken<T>(path: string, options: RequestInit & { params?: Record<string, string | number | boolean> } = {}): Promise<T> {
    const token = await getToken()
    return apiFetch<T>(path, { ...options, token: token || undefined })
  }

  return {
    // ── Clients ───────────────────────────────────────────────────────────────

    clients: {
      list: (params?: { search?: string; status?: string; riskProfile?: string; minAum?: number; maxAum?: number; page?: number; pageSize?: number }) =>
        withToken<ClientListResponse>('/clients', { params: params as Record<string, string | number | boolean> }),

      get: (clientId: string) =>
        withToken<Client>(`/clients/${clientId}`),

      getActivity: (clientId: string) =>
        withToken<ActivityItem[]>(`/clients/${clientId}/activity`),

      getPortfolio: (clientId: string) =>
        withToken<Portfolio>(`/clients/${clientId}/portfolio`),

      getDocuments: (clientId: string) =>
        withToken<Document[]>(`/clients/${clientId}/documents`),

      getGoals: (clientId: string) =>
        withToken<Goal[]>(`/clients/${clientId}/goals`),

      getCommunications: (clientId: string) =>
        withToken<Communication[]>(`/clients/${clientId}/communications`),

      updateNote: (clientId: string, note: string) =>
        withToken<void>(`/clients/${clientId}/notes`, {
          method: 'POST',
          body: JSON.stringify({ content: note }),
        }),
    },

    // ── Meetings ──────────────────────────────────────────────────────────────

    meetings: {
      list: (params?: { startDate?: string; endDate?: string }) =>
        withToken<Meeting[]>('/meetings', { params: params as Record<string, string> }),

      get: (meetingId: string) =>
        withToken<Meeting>(`/meetings/${meetingId}`),

      generatePrepBrief: (meetingId: string) =>
        withToken<PrepBrief>(`/meetings/${meetingId}/prep-brief`, { method: 'POST' }),

      getPrepBrief: (meetingId: string) =>
        withToken<PrepBrief>(`/meetings/${meetingId}/prep-brief`),

      uploadTranscript: (meetingId: string, file: File) => {
        const formData = new FormData()
        formData.append('transcript', file)
        return withToken<TranscriptUploadResult>(`/meetings/${meetingId}/transcript`, {
          method: 'POST',
          body: formData,
          headers: {},  // Let browser set content-type for FormData
        })
      },

      generateSummary: (meetingId: string) =>
        withToken<MeetingSummary>(`/meetings/${meetingId}/summary`, { method: 'POST' }),

      approveActions: (meetingId: string, actionIds: string[]) =>
        withToken<void>(`/meetings/${meetingId}/actions/approve`, {
          method: 'POST',
          body: JSON.stringify({ actionIds }),
        }),
    },

    // ── Approvals ─────────────────────────────────────────────────────────────

    approvals: {
      list: (params?: { agentType?: string; priority?: string; status?: string; page?: number; pageSize?: number }) =>
        withToken<ApprovalListResponse>('/approvals', { params: params as Record<string, string | number> }),

      get: (approvalId: string) =>
        withToken<ApprovalRequest>(`/approvals/${approvalId}`),

      approve: (approvalId: string) =>
        withToken<void>(`/approvals/${approvalId}/approve`, { method: 'POST' }),

      approveWithEdit: (approvalId: string, editedContent: unknown) =>
        withToken<void>(`/approvals/${approvalId}/approve`, {
          method: 'POST',
          body: JSON.stringify({ editedContent }),
        }),

      reject: (approvalId: string, reason: string) =>
        withToken<void>(`/approvals/${approvalId}/reject`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        }),

      batchApprove: (approvalIds: string[]) =>
        withToken<BatchResult>('/approvals/batch/approve', {
          method: 'POST',
          body: JSON.stringify({ approvalIds }),
        }),
    },

    // ── Compliance ────────────────────────────────────────────────────────────

    compliance: {
      listFlags: (params?: { severity?: string; status?: string; startDate?: string; endDate?: string; page?: number }) =>
        withToken<ComplianceFlagListResponse>('/compliance/flags', { params: params as Record<string, string | number> }),

      getFlag: (flagId: string) =>
        withToken<ComplianceFlag>(`/compliance/flags/${flagId}`),

      markReviewed: (flagId: string) =>
        withToken<void>(`/compliance/flags/${flagId}/reviewed`, { method: 'POST' }),

      escalate: (flagId: string, reason: string) =>
        withToken<void>(`/compliance/flags/${flagId}/escalate`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        }),

      dismiss: (flagId: string, reason: string) =>
        withToken<void>(`/compliance/flags/${flagId}/dismiss`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        }),

      getAuditLog: (params?: { startDate?: string; endDate?: string; page?: number }) =>
        withToken<AuditLogResponse>('/compliance/audit-log', { params: params as Record<string, string | number> }),

      exportEvidencePack: (params: { startDate: string; endDate: string }) =>
        withToken<{ downloadUrl: string }>('/compliance/evidence-pack', {
          method: 'POST',
          body: JSON.stringify(params),
        }),
    },

    // ── Dashboard / Usage ─────────────────────────────────────────────────────

    dashboard: {
      getSummary: () =>
        withToken<DashboardSummary>('/dashboard'),

      getUsage: () =>
        withToken<UsageSummary>('/usage'),

      getUsageBreakdown: () =>
        withToken<UsageBreakdown>('/usage/breakdown'),
    },
  }
}

// ─── Response Types ───────────────────────────────────────────────────────────

export interface Client {
  id: string
  firstName: string
  lastName: string
  email: string
  phone: string
  aum: number
  riskProfile: 'Conservative' | 'Moderate' | 'Aggressive' | 'Custom'
  onboardingStatus: 'Prospect' | 'Onboarding' | 'Active' | 'Inactive'
  lastContact: string
  advisor: string
  tags: string[]
  notes?: string
}

export interface ClientListResponse {
  clients: Client[]
  total: number
  page: number
  pageSize: number
}

export interface Portfolio {
  totalValue: number
  cashBalance: number
  unrealizedGains: number
  ytdReturn: number
  holdings: Holding[]
  allocation: AllocationItem[]
  performanceHistory: PerformancePoint[]
}

export interface Holding {
  ticker: string
  name: string
  shares: number
  price: number
  value: number
  weight: number
  dayChange: number
  dayChangePct: number
}

export interface AllocationItem {
  category: string
  value: number
  pct: number
  color: string
}

export interface PerformancePoint {
  date: string
  value: number
  benchmark: number
}

export interface Document {
  id: string
  name: string
  type: string
  size: number
  uploadedAt: string
  uploadedBy: string
  url: string
}

export interface Goal {
  id: string
  name: string
  targetAmount: number
  currentAmount: number
  targetDate: string
  progress: number
  status: 'on-track' | 'at-risk' | 'achieved'
}

export interface Communication {
  id: string
  type: 'email' | 'chat' | 'call'
  subject: string
  preview: string
  date: string
  direction: 'inbound' | 'outbound'
}

export interface ActivityItem {
  id: string
  timestamp: string
  agentType: string
  action: string
  description: string
  status: 'completed' | 'pending' | 'failed'
  userId?: string
}

export interface Meeting {
  id: string
  subject: string
  clientId?: string
  clientName?: string
  startTime: string
  endTime: string
  location?: string
  type: 'review' | 'onboarding' | 'planning' | 'ad-hoc'
  prepStatus: 'not-started' | 'in-progress' | 'ready'
  prepBrief?: PrepBrief
  hasSummary: boolean
}

export interface PrepBrief {
  id: string
  meetingId: string
  generatedAt: string
  clientSummary: string
  portfolioChanges: string
  pendingTasks: string[]
  lifeEvents: string[]
  marketContext: string
  talkingPoints: string[]
  riskAlerts: string[]
}

export interface TranscriptUploadResult {
  transcriptId: string
  status: 'processing' | 'ready'
}

export interface MeetingSummary {
  id: string
  summary: string
  actionItems: ActionItem[]
  keyDecisions: string[]
  followUps: string[]
}

export interface ActionItem {
  id: string
  description: string
  type: 'email' | 'crm-update' | 'trade' | 'document' | 'other'
  assignee: string
  dueDate?: string
  draft?: unknown
}

export interface ApprovalRequest {
  id: string
  agentType: string
  actionType: string
  summary: string
  priority: 'urgent' | 'normal' | 'low'
  status: 'pending' | 'approved' | 'rejected' | 'expired'
  createdAt: string
  expiresAt?: string
  clientId?: string
  clientName?: string
  draftContent: unknown
  riskScore?: number
  autoApproveEligible?: boolean
}

export interface ApprovalListResponse {
  approvals: ApprovalRequest[]
  total: number
  pending: number
  urgent: number
  page: number
  pageSize: number
}

export interface BatchResult {
  approved: number
  failed: number
  errors: string[]
}

export interface ComplianceFlag {
  id: string
  type: string
  source: string
  severity: 'critical' | 'high' | 'medium' | 'low'
  contentPreview: string
  fullContent: string
  originalMessage: string
  detectedAt: string
  status: 'open' | 'reviewed' | 'escalated' | 'dismissed'
  suggestedAction: string
  clientId?: string
  clientName?: string
  agentType?: string
}

export interface ComplianceFlagListResponse {
  flags: ComplianceFlag[]
  total: number
  bySeverity: { critical: number; high: number; medium: number; low: number }
  page: number
  pageSize: number
}

export interface AuditLogResponse {
  entries: AuditEntry[]
  total: number
  page: number
  pageSize: number
}

export interface AuditEntry {
  id: string
  timestamp: string
  userId: string
  userName: string
  action: string
  resource: string
  details: string
  ipAddress: string
}

export interface DashboardSummary {
  totalAum: number
  clientCount: number
  pendingApprovals: number
  urgentApprovals: number
  monthlyRevenue: number
  aiCostMtd: number
  aiCostLimit: number
  todaysMeetings: Meeting[]
  recentActivity: ActivityItem[]
  complianceAlerts: { critical: number; high: number; medium: number; low: number }
}

export interface UsageSummary {
  currentMonth: {
    cost: number
    limit: number
    interactions: number
    startDate: string
    endDate: string
  }
  trend: MonthlyUsage[]
}

export interface MonthlyUsage {
  month: string
  cost: number
  interactions: number
}

export interface UsageBreakdown {
  byAgent: AgentUsage[]
  byDay: DailyUsage[]
}

export interface AgentUsage {
  agentType: string
  cost: number
  interactions: number
  pct: number
}

export interface DailyUsage {
  date: string
  cost: number
  interactions: number
}
