'use client'

import useSWR from 'swr'
import { MOCK_USAGE, MOCK_USAGE_BREAKDOWN } from '@/lib/mock-data'

export function useUsage() {
  const { data, error, isLoading } = useSWR('usage', async () => {
    await new Promise(r => setTimeout(r, 300))
    return MOCK_USAGE
  }, {
    revalidateOnFocus: false,
    refreshInterval: 300_000, // Refresh every 5 minutes
  })

  return {
    usage: data ?? null,
    currentMonth: data?.currentMonth ?? null,
    trend: data?.trend ?? [],
    isLoading,
    error,
  }
}

export function useUsageBreakdown() {
  const { data, error, isLoading } = useSWR('usage-breakdown', async () => {
    await new Promise(r => setTimeout(r, 400))
    return MOCK_USAGE_BREAKDOWN
  }, {
    revalidateOnFocus: false,
  })

  return {
    breakdown: data ?? null,
    byAgent: data?.byAgent ?? [],
    byDay: data?.byDay ?? [],
    isLoading,
    error,
  }
}

export function useUsageSummary() {
  const { currentMonth, isLoading } = useUsage()

  if (!currentMonth) {
    return { cost: 0, limit: 80, pct: 0, isLoading }
  }

  const pct = (currentMonth.cost / currentMonth.limit) * 100

  return {
    cost: currentMonth.cost,
    limit: currentMonth.limit,
    pct,
    interactions: currentMonth.interactions,
    level: pct >= 90 ? 'danger' : pct >= 70 ? 'warning' : 'safe',
    isLoading,
  }
}
