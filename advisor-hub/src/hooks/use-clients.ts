'use client'

import useSWR, { mutate } from 'swr'
import { MOCK_CLIENTS, MOCK_CLIENT_ACTIVITY, MOCK_PORTFOLIO, MOCK_GOALS, MOCK_COMMUNICATIONS, MOCK_DOCUMENTS } from '@/lib/mock-data'
import type { Client, Portfolio, Goal, Communication, ActivityItem, Document } from '@/lib/api-client'

interface ClientFilters {
  search?: string
  status?: string
  riskProfile?: string
  minAum?: number
  maxAum?: number
}

// Hook for client list
export function useClients(filters: ClientFilters = {}) {
  const key = ['clients', JSON.stringify(filters)]

  const { data, error, isLoading } = useSWR(key, async () => {
    // Simulate API delay
    await new Promise(r => setTimeout(r, 400))

    let clients = [...MOCK_CLIENTS]

    if (filters.search) {
      const q = filters.search.toLowerCase()
      clients = clients.filter(c =>
        `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      )
    }

    if (filters.status && filters.status !== 'all') {
      clients = clients.filter(c => c.onboardingStatus === filters.status)
    }

    if (filters.riskProfile && filters.riskProfile !== 'all') {
      clients = clients.filter(c => c.riskProfile === filters.riskProfile)
    }

    if (filters.minAum !== undefined) {
      clients = clients.filter(c => c.aum >= filters.minAum!)
    }

    if (filters.maxAum !== undefined) {
      clients = clients.filter(c => c.aum <= filters.maxAum!)
    }

    return { clients, total: clients.length }
  }, {
    revalidateOnFocus: false,
    dedupingInterval: 5000,
  })

  return {
    clients: data?.clients ?? [],
    total: data?.total ?? 0,
    isLoading,
    error,
    refresh: () => mutate(key),
  }
}

// Hook for single client
export function useClient(clientId: string | null) {
  const { data, error, isLoading } = useSWR(
    clientId ? `client-${clientId}` : null,
    async () => {
      await new Promise(r => setTimeout(r, 300))
      const client = MOCK_CLIENTS.find(c => c.id === clientId)
      if (!client) throw new Error('Client not found')
      return client
    },
    { revalidateOnFocus: false }
  )

  return { client: data ?? null, isLoading, error }
}

// Hook for client portfolio
export function useClientPortfolio(clientId: string | null) {
  const { data, error, isLoading } = useSWR(
    clientId ? `portfolio-${clientId}` : null,
    async () => {
      await new Promise(r => setTimeout(r, 600))
      return MOCK_PORTFOLIO as Portfolio
    },
    { revalidateOnFocus: false }
  )

  return { portfolio: data ?? null, isLoading, error }
}

// Hook for client goals
export function useClientGoals(clientId: string | null) {
  const { data, error, isLoading } = useSWR(
    clientId ? `goals-${clientId}` : null,
    async () => {
      await new Promise(r => setTimeout(r, 300))
      return MOCK_GOALS as Goal[]
    },
    { revalidateOnFocus: false }
  )

  return { goals: data ?? [], isLoading, error }
}

// Hook for client communications
export function useClientCommunications(clientId: string | null) {
  const { data, error, isLoading } = useSWR(
    clientId ? `comms-${clientId}` : null,
    async () => {
      await new Promise(r => setTimeout(r, 350))
      return MOCK_COMMUNICATIONS as Communication[]
    },
    { revalidateOnFocus: false }
  )

  return { communications: data ?? [], isLoading, error }
}

// Hook for client activity
export function useClientActivity(clientId: string | null) {
  const { data, error, isLoading } = useSWR(
    clientId ? `activity-${clientId}` : null,
    async () => {
      await new Promise(r => setTimeout(r, 300))
      return MOCK_CLIENT_ACTIVITY as ActivityItem[]
    },
    { revalidateOnFocus: false }
  )

  return { activity: data ?? [], isLoading, error }
}

// Hook for client documents
export function useClientDocuments(clientId: string | null) {
  const { data, error, isLoading } = useSWR(
    clientId ? `docs-${clientId}` : null,
    async () => {
      await new Promise(r => setTimeout(r, 300))
      return MOCK_DOCUMENTS as Document[]
    },
    { revalidateOnFocus: false }
  )

  return { documents: data ?? [], isLoading, error }
}
