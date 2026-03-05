'use client'

import useSWR, { mutate } from 'swr'
import { MOCK_FLAGS } from '@/lib/mock-data'
import type { ComplianceFlag } from '@/lib/api-client'

// In-memory state
let flagsState: ComplianceFlag[] = [...MOCK_FLAGS]

interface ComplianceFilters {
  severity?: string
  status?: string
  search?: string
}

export function useCompliance(filters: ComplianceFilters = {}) {
  const key = ['compliance', JSON.stringify(filters)]

  const { data, error, isLoading } = useSWR(key, async () => {
    await new Promise(r => setTimeout(r, 350))

    let flags = [...flagsState]

    if (filters.severity && filters.severity !== 'all') {
      flags = flags.filter(f => f.severity === filters.severity)
    }

    if (filters.status && filters.status !== 'all') {
      flags = flags.filter(f => f.status === filters.status)
    }

    if (filters.search) {
      const q = filters.search.toLowerCase()
      flags = flags.filter(f =>
        f.type.toLowerCase().includes(q) ||
        f.contentPreview.toLowerCase().includes(q) ||
        (f.clientName || '').toLowerCase().includes(q) ||
        f.agentType?.toLowerCase().includes(q)
      )
    }

    // Sort: critical first, then by detectedAt desc
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 }
    flags.sort((a, b) => {
      const sA = severityOrder[a.severity] ?? 4
      const sB = severityOrder[b.severity] ?? 4
      if (sA !== sB) return sA - sB
      return new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime()
    })

    const bySeverity = {
      critical: flagsState.filter(f => f.severity === 'critical' && f.status === 'open').length,
      high: flagsState.filter(f => f.severity === 'high' && f.status === 'open').length,
      medium: flagsState.filter(f => f.severity === 'medium' && f.status === 'open').length,
      low: flagsState.filter(f => f.severity === 'low' && f.status === 'open').length,
    }

    return { flags, bySeverity, total: flags.length }
  }, {
    revalidateOnFocus: false,
    refreshInterval: 60_000,
  })

  const markReviewed = async (flagId: string) => {
    flagsState = flagsState.map(f =>
      f.id === flagId ? { ...f, status: 'reviewed' as const } : f
    )
    await mutate(key)
    await new Promise(r => setTimeout(r, 300))
    mutate(key)
  }

  const escalate = async (flagId: string, _reason: string) => {
    flagsState = flagsState.map(f =>
      f.id === flagId ? { ...f, status: 'escalated' as const } : f
    )
    await mutate(key)
    await new Promise(r => setTimeout(r, 300))
    mutate(key)
  }

  const dismiss = async (flagId: string, _reason: string) => {
    flagsState = flagsState.map(f =>
      f.id === flagId ? { ...f, status: 'dismissed' as const } : f
    )
    await mutate(key)
    await new Promise(r => setTimeout(r, 300))
    mutate(key)
  }

  return {
    flags: data?.flags ?? [],
    bySeverity: data?.bySeverity ?? { critical: 0, high: 0, medium: 0, low: 0 },
    total: data?.total ?? 0,
    isLoading,
    error,
    markReviewed,
    escalate,
    dismiss,
    refresh: () => mutate(key),
  }
}
