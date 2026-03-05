'use client'

import useSWR, { mutate } from 'swr'
import { MOCK_MEETINGS, MOCK_PREP_BRIEF } from '@/lib/mock-data'
import type { Meeting, PrepBrief } from '@/lib/api-client'

// In-memory state for prep briefs
const prepBriefs: Record<string, PrepBrief> = {}
const prepStatus: Record<string, 'not-started' | 'in-progress' | 'ready'> = {}

export function useMeetings(startDate?: string, endDate?: string) {
  const key = ['meetings', startDate, endDate]

  const { data, error, isLoading } = useSWR(key, async () => {
    await new Promise(r => setTimeout(r, 400))
    let meetings = [...MOCK_MEETINGS]

    // Apply current prepStatus overrides
    meetings = meetings.map(m => ({
      ...m,
      prepStatus: prepStatus[m.id] ?? m.prepStatus,
      prepBrief: prepBriefs[m.id] ?? m.prepBrief,
    }))

    if (startDate) {
      meetings = meetings.filter(m => m.startTime >= startDate)
    }
    if (endDate) {
      meetings = meetings.filter(m => m.startTime <= endDate)
    }

    return meetings
  }, {
    revalidateOnFocus: false,
  })

  const generatePrepBrief = async (meetingId: string) => {
    // Set in-progress
    prepStatus[meetingId] = 'in-progress'
    mutate(key)

    // Simulate AI generation (3 seconds)
    await new Promise(r => setTimeout(r, 3000))

    // Store the brief
    prepBriefs[meetingId] = { ...MOCK_PREP_BRIEF, meetingId, generatedAt: new Date().toISOString() }
    prepStatus[meetingId] = 'ready'
    mutate(key)
  }

  const getPrepBrief = (meetingId: string): PrepBrief | undefined => {
    return prepBriefs[meetingId]
  }

  return {
    meetings: data ?? [],
    isLoading,
    error,
    generatePrepBrief,
    getPrepBrief,
    refresh: () => mutate(key),
  }
}

export function useMeeting(meetingId: string | null) {
  const { data, error, isLoading } = useSWR(
    meetingId ? `meeting-${meetingId}` : null,
    async () => {
      await new Promise(r => setTimeout(r, 200))
      const meeting = MOCK_MEETINGS.find(m => m.id === meetingId)
      if (!meeting) throw new Error('Meeting not found')
      return {
        ...meeting,
        prepStatus: prepStatus[meeting.id] ?? meeting.prepStatus,
        prepBrief: prepBriefs[meeting.id],
      }
    },
    { revalidateOnFocus: false }
  )

  return { meeting: data ?? null, isLoading, error }
}
