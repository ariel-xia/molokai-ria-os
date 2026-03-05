'use client'

import useSWR, { mutate } from 'swr'
import { useState } from 'react'
import { MOCK_APPROVALS } from '@/lib/mock-data'
import type { ApprovalRequest } from '@/lib/api-client'

interface ApprovalsFilter {
  agentType?: string
  priority?: string
  status?: string
}

// In-memory state for optimistic updates
let approvalsState: ApprovalRequest[] = [...MOCK_APPROVALS]

export function useApprovals(filters: ApprovalsFilter = {}) {
  const key = ['approvals', JSON.stringify(filters)]

  const { data, error, isLoading } = useSWR(key, async () => {
    await new Promise(r => setTimeout(r, 350))

    let items = [...approvalsState]

    if (filters.agentType && filters.agentType !== 'all') {
      items = items.filter(a => a.agentType === filters.agentType)
    }

    if (filters.priority && filters.priority !== 'all') {
      items = items.filter(a => a.priority === filters.priority)
    }

    if (filters.status && filters.status !== 'all') {
      items = items.filter(a => a.status === filters.status)
    } else if (!filters.status) {
      items = items.filter(a => a.status === 'pending')
    }

    // Sort: urgent first, then by createdAt desc
    items.sort((a, b) => {
      if (a.priority === 'urgent' && b.priority !== 'urgent') return -1
      if (b.priority === 'urgent' && a.priority !== 'urgent') return 1
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })

    return {
      approvals: items,
      total: items.length,
      pending: approvalsState.filter(a => a.status === 'pending').length,
      urgent: approvalsState.filter(a => a.status === 'pending' && a.priority === 'urgent').length,
    }
  }, {
    revalidateOnFocus: false,
    refreshInterval: 30_000, // Poll every 30s
  })

  const approve = async (approvalId: string) => {
    // Optimistic update
    approvalsState = approvalsState.map(a =>
      a.id === approvalId ? { ...a, status: 'approved' as const } : a
    )
    await mutate(key)
    // Simulate API call
    await new Promise(r => setTimeout(r, 500))
    mutate(key)
  }

  const approveWithEdit = async (approvalId: string, editedContent: unknown) => {
    approvalsState = approvalsState.map(a =>
      a.id === approvalId ? { ...a, status: 'approved' as const, draftContent: editedContent } : a
    )
    await mutate(key)
    await new Promise(r => setTimeout(r, 500))
    mutate(key)
  }

  const reject = async (approvalId: string, _reason: string) => {
    approvalsState = approvalsState.map(a =>
      a.id === approvalId ? { ...a, status: 'rejected' as const } : a
    )
    await mutate(key)
    await new Promise(r => setTimeout(r, 400))
    mutate(key)
  }

  const batchApprove = async (approvalIds: string[]) => {
    approvalsState = approvalsState.map(a =>
      approvalIds.includes(a.id) ? { ...a, status: 'approved' as const } : a
    )
    await mutate(key)
    await new Promise(r => setTimeout(r, 600))
    mutate(key)
  }

  return {
    approvals: data?.approvals ?? [],
    total: data?.total ?? 0,
    pending: data?.pending ?? 0,
    urgent: data?.urgent ?? 0,
    isLoading,
    error,
    approve,
    approveWithEdit,
    reject,
    batchApprove,
    refresh: () => mutate(key),
  }
}
