'use client'

import { useState } from 'react'
import {
  CalendarIcon,
  ClockIcon,
  MapPinIcon,
  SparklesIcon,
  DocumentTextIcon,
  ChevronRightIcon,
} from '@heroicons/react/24/outline'
import type { Meeting, PrepBrief } from '@/lib/api-client'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Modal } from '@/components/ui/modal'
import { MeetingPrepBrief } from './prep-brief'
import { PostMeetingPanel } from './post-meeting-panel'
import { formatTime, getMeetingTypeLabel, cn } from '@/lib/utils'

interface MeetingCardProps {
  meeting: Meeting
  onGeneratePrep: (meetingId: string) => void
  getPrepBrief: (meetingId: string) => PrepBrief | undefined
}

export function MeetingCard({ meeting, onGeneratePrep, getPrepBrief }: MeetingCardProps) {
  const [prepOpen, setPrepOpen] = useState(false)
  const [postMeetingOpen, setPostMeetingOpen] = useState(false)
  const brief = getPrepBrief(meeting.id)

  const prepColors = {
    ready: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'in-progress': 'bg-amber-50 text-amber-700 border-amber-200',
    'not-started': 'bg-slate-50 text-slate-500 border-slate-200',
  }

  const typeColors: Record<string, string> = {
    review: 'bg-blue-50 text-blue-700',
    onboarding: 'bg-purple-50 text-purple-700',
    planning: 'bg-emerald-50 text-emerald-700',
    'ad-hoc': 'bg-slate-50 text-slate-600',
  }

  const currentPrepStatus = meeting.prepStatus

  return (
    <>
      <div className="bg-white border border-slate-200 rounded-xl p-5 hover:border-slate-300 hover:shadow-card-hover transition-all">
        <div className="flex items-start justify-between gap-4">
          {/* Left: Meeting Info */}
          <div className="flex gap-4 flex-1 min-w-0">
            {/* Time Block */}
            <div className="text-center min-w-[56px] bg-slate-50 rounded-lg px-2 py-2 border border-slate-100">
              <div className="text-sm font-bold text-molokai-navy">{formatTime(meeting.startTime)}</div>
              <div className="text-[10px] text-molokai-slate leading-tight mt-0.5">
                {formatTime(meeting.endTime)}
              </div>
            </div>

            {/* Details */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h3 className="font-heading font-bold text-molokai-navy text-sm leading-tight">
                  {meeting.clientName || meeting.subject}
                </h3>
                <span className={cn('text-[11px] font-medium px-2 py-0.5 rounded-full', typeColors[meeting.type] || 'bg-slate-50 text-slate-600')}>
                  {getMeetingTypeLabel(meeting.type)}
                </span>
              </div>

              {meeting.subject !== meeting.clientName && (
                <p className="text-xs text-molokai-slate mb-1.5 truncate">{meeting.subject}</p>
              )}

              <div className="flex items-center gap-3 text-xs text-molokai-slate">
                {meeting.location && (
                  <span className="flex items-center gap-1">
                    <MapPinIcon className="w-3 h-3" />
                    {meeting.location}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <ClockIcon className="w-3 h-3" />
                  {Math.round((new Date(meeting.endTime).getTime() - new Date(meeting.startTime).getTime()) / 60000)} min
                </span>
              </div>
            </div>
          </div>

          {/* Right: Prep Status + Actions */}
          <div className="flex flex-col items-end gap-2 shrink-0">
            {/* Prep Status Badge */}
            <div className={cn('text-[11px] font-semibold px-2.5 py-1 rounded-full border', prepColors[currentPrepStatus])}>
              {currentPrepStatus === 'ready' ? '● Prep Ready' :
               currentPrepStatus === 'in-progress' ? '◌ Generating...' :
               '○ No Prep'}
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              {currentPrepStatus === 'ready' && (
                <Button
                  variant="gold"
                  size="xs"
                  icon={<DocumentTextIcon className="w-3.5 h-3.5" />}
                  onClick={() => setPrepOpen(true)}
                >
                  View Brief
                </Button>
              )}
              {currentPrepStatus === 'not-started' && (
                <Button
                  variant="secondary"
                  size="xs"
                  icon={<SparklesIcon className="w-3.5 h-3.5" />}
                  onClick={() => onGeneratePrep(meeting.id)}
                >
                  Generate Prep
                </Button>
              )}
              {currentPrepStatus === 'in-progress' && (
                <Button variant="ghost" size="xs" loading>
                  Generating...
                </Button>
              )}
              <Button
                variant="ghost"
                size="xs"
                icon={<ChevronRightIcon className="w-3.5 h-3.5" />}
                iconPosition="right"
                onClick={() => setPostMeetingOpen(true)}
              >
                Post-Meeting
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Prep Brief Modal */}
      <Modal
        open={prepOpen}
        onClose={() => setPrepOpen(false)}
        title={`Prep Brief — ${meeting.clientName}`}
        size="xl"
      >
        {brief && <MeetingPrepBrief brief={brief} />}
      </Modal>

      {/* Post-Meeting Modal */}
      <Modal
        open={postMeetingOpen}
        onClose={() => setPostMeetingOpen(false)}
        title={`Post-Meeting — ${meeting.clientName}`}
        size="lg"
      >
        <PostMeetingPanel
          meetingId={meeting.id}
          clientName={meeting.clientName || meeting.subject}
          onClose={() => setPostMeetingOpen(false)}
        />
      </Modal>
    </>
  )
}
