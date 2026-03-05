import { useAuth } from './auth-provider'

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'https://api.molokairia.com/v1'

// ─── Types ─────────────────────────────────────────────────────────────────────
export interface ApiError {
  status: number
  message: string
  code?: string
}

export class ApiRequestError extends Error {
  status: number
  code?: string
  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
  }
}

// ─── Request Helper ────────────────────────────────────────────────────────────
async function request<T>(
  path: string,
  options: RequestInit = {},
  token: string | null,
  retries = 2
): Promise<T> {
  const url = `${BASE_URL}${path}`
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }
  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`
  }

  const config: RequestInit = { ...options, headers }

  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, config)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new ApiRequestError(
          body?.message || `Request failed: ${res.status} ${res.statusText}`,
          res.status,
          body?.code
        )
      }
      if (res.status === 204) return undefined as unknown as T
      return res.json()
    } catch (err) {
      lastError = err
      if (err instanceof ApiRequestError && err.status < 500) throw err
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 500 * Math.pow(2, attempt)))
      }
    }
  }
  throw lastError
}

// ─── Streaming Helper ──────────────────────────────────────────────────────────
export async function* streamRequest(
  path: string,
  body: Record<string, unknown>,
  token: string | null
): AsyncGenerator<string, void, unknown> {
  const url = `${BASE_URL}${path}`
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  }
  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })

  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({}))
    throw new ApiRequestError(body?.message || 'Stream failed', res.status, body?.code)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6).trim()
          if (data === '[DONE]') return
          try {
            const parsed = JSON.parse(data)
            const chunk = parsed?.choices?.[0]?.delta?.content || parsed?.content || ''
            if (chunk) yield chunk
          } catch {
            if (data) yield data
          }
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}

// ─── API Client Factory ────────────────────────────────────────────────────────
export function createApiClient(getToken: () => Promise<string | null>) {
  const withToken = async <T>(
    fn: (token: string | null) => Promise<T>
  ): Promise<T> => {
    const token = await getToken()
    return fn(token)
  }

  return {
    // ── Chat ────────────────────────────────────────────────────────────────
    chat: {
      getSessions: () =>
        withToken((t) => request<ChatSession[]>('/chat/sessions', {}, t)),

      getMessages: (sessionId: string) =>
        withToken((t) => request<ChatMessage[]>(`/chat/sessions/${sessionId}/messages`, {}, t)),

      createSession: () =>
        withToken((t) =>
          request<ChatSession>('/chat/sessions', { method: 'POST', body: JSON.stringify({}) }, t)
        ),

      sendMessage: async function* (sessionId: string, content: string, attachments?: string[]) {
        const token = await getToken()
        yield* streamRequest(
          `/chat/sessions/${sessionId}/messages`,
          { content, attachments, stream: true },
          token
        )
      },

      deleteSession: (sessionId: string) =>
        withToken((t) =>
          request<void>(`/chat/sessions/${sessionId}`, { method: 'DELETE' }, t)
        ),
    },

    // ── Portfolio ────────────────────────────────────────────────────────────
    portfolio: {
      getSummary: () =>
        withToken((t) => request<PortfolioSummary>('/portfolio/summary', {}, t)),

      getHoldings: () =>
        withToken((t) => request<Holding[]>('/portfolio/holdings', {}, t)),

      getPerformance: (period: string) =>
        withToken((t) =>
          request<PerformanceData[]>(`/portfolio/performance?period=${period}`, {}, t)
        ),

      getAllocation: () =>
        withToken((t) => request<AllocationData[]>('/portfolio/allocation', {}, t)),
    },

    // ── Documents ────────────────────────────────────────────────────────────
    documents: {
      list: (folder?: string) =>
        withToken((t) =>
          request<Document[]>(`/documents${folder ? `?folder=${folder}` : ''}`, {}, t)
        ),

      upload: async (file: File, folder: string, token: string | null) => {
        const formData = new FormData()
        formData.append('file', file)
        formData.append('folder', folder)
        const headers: HeadersInit = {}
        if (token) (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`
        const res = await fetch(`${BASE_URL}/documents`, {
          method: 'POST',
          headers,
          body: formData,
        })
        if (!res.ok) throw new ApiRequestError('Upload failed', res.status)
        return res.json()
      },

      download: (documentId: string) =>
        withToken((t) =>
          request<{ url: string }>(`/documents/${documentId}/download`, {}, t)
        ),

      delete: (documentId: string) =>
        withToken((t) =>
          request<void>(`/documents/${documentId}`, { method: 'DELETE' }, t)
        ),
    },

    // ── Goals ────────────────────────────────────────────────────────────────
    goals: {
      list: () =>
        withToken((t) => request<Goal[]>('/goals', {}, t)),

      create: (goal: CreateGoalInput) =>
        withToken((t) =>
          request<Goal>('/goals', { method: 'POST', body: JSON.stringify(goal) }, t)
        ),

      update: (goalId: string, updates: Partial<CreateGoalInput>) =>
        withToken((t) =>
          request<Goal>(`/goals/${goalId}`, { method: 'PATCH', body: JSON.stringify(updates) }, t)
        ),

      delete: (goalId: string) =>
        withToken((t) =>
          request<void>(`/goals/${goalId}`, { method: 'DELETE' }, t)
        ),

      getProjection: (goalId: string) =>
        withToken((t) => request<ProjectionData[]>(`/goals/${goalId}/projection`, {}, t)),
    },

    // ── Profile ──────────────────────────────────────────────────────────────
    profile: {
      get: () =>
        withToken((t) => request<ClientProfile>('/profile', {}, t)),

      update: (updates: Partial<ClientProfile>) =>
        withToken((t) =>
          request<ClientProfile>('/profile', { method: 'PATCH', body: JSON.stringify(updates) }, t)
        ),
    },

    // ── Notifications ─────────────────────────────────────────────────────────
    notifications: {
      list: () =>
        withToken((t) => request<Notification[]>('/notifications', {}, t)),

      markRead: (id: string) =>
        withToken((t) =>
          request<void>(`/notifications/${id}/read`, { method: 'POST' }, t)
        ),
    },
  }
}

// ─── API Types ─────────────────────────────────────────────────────────────────
export interface ChatSession {
  id: string
  createdAt: string
  updatedAt: string
  messageCount: number
  lastMessage?: string
}

export interface ChatMessage {
  id: string
  sessionId: string
  role: 'user' | 'assistant' | 'system'
  content: string
  attachments?: string[]
  escalated?: boolean
  createdAt: string
}

export interface PortfolioSummary {
  totalValue: number
  dayChange: number
  dayChangePercent: number
  ytdReturn: number
  ytdReturnPercent: number
  totalGainLoss: number
  totalGainLossPercent: number
  lastUpdated: string
}

export interface Holding {
  id: string
  ticker: string
  name: string
  assetClass: string
  sector: string
  shares: number
  purchasePrice: number
  currentPrice: number
  marketValue: number
  dayChange: number
  dayChangePercent: number
  totalGainLoss: number
  totalGainLossPercent: number
  weight: number
}

export interface PerformanceData {
  date: string
  value: number
  benchmarkValue?: number
}

export interface AllocationData {
  name: string
  value: number
  percentage: number
  color: string
}

export interface Document {
  id: string
  name: string
  folder: string
  mimeType: string
  size: number
  uploadedAt: string
  uploadedBy: string
  url?: string
}

export interface Goal {
  id: string
  name: string
  type: 'retirement' | 'education' | 'home' | 'emergency' | 'custom'
  targetAmount: number
  currentAmount: number
  monthlyContribution: number
  targetDate: string
  status: 'on_track' | 'behind' | 'at_risk' | 'achieved'
  projectedOutcome: number
  createdAt: string
}

export interface CreateGoalInput {
  name: string
  type: Goal['type']
  targetAmount: number
  currentAmount: number
  monthlyContribution: number
  targetDate: string
}

export interface ProjectionData {
  year: number
  projected: number
  required: number
  contributions: number
}

export interface ClientProfile {
  id: string
  firstName: string
  lastName: string
  email: string
  phone?: string
  advisorId?: string
  advisorName?: string
  onboardingComplete: boolean
}

export interface Notification {
  id: string
  type: 'info' | 'alert' | 'document' | 'meeting'
  title: string
  body: string
  read: boolean
  createdAt: string
}

// ─── React Hook Integration ────────────────────────────────────────────────────
let _clientInstance: ReturnType<typeof createApiClient> | null = null

export function useApiClient() {
  const { getToken } = useAuth()

  if (!_clientInstance) {
    _clientInstance = createApiClient(getToken)
  }

  return _clientInstance
}
