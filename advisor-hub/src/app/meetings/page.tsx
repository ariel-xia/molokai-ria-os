'use client'

import { useMeetings } from '@/hooks/use-meetings'
import { MeetingCard } from '@/components/meetings/meeting-card'
import { CalendarIcon } from '@heroicons/react/24/outline'
import { formatDate, cn } from '@/lib/utils'

export default function MeetingsPage() {
  const { meetings, isLoading, generatePrepBrief, getPrepBrief } = useMeetings()

  // Group meetings by date
  const byDate: Record<string, typeof meetings> = {}
  for (const m of meetings) {
    const dateKey = m.startTime.slice(0, 10)
    if (!byDate[dateKey]) byDate[dateKey] = []
    byDate[dateKey].push(m)
  }

  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-heading font-bold text-2xl text-molokai-navy">Meetings</h1>
          <p className="text-sm text-molokai-slate mt-1">
            Calendar synced from Microsoft 365 · {meetings.length} upcoming
          </p>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-xs text-molokai-slate">
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500" /> Prep Ready
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-amber-400" /> Generating
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-slate-300" /> No Prep
        </span>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1,2,3].map(i => <div key={i} className="skeleton h-24 rounded-xl" />)}
        </div>
      ) : meetings.length === 0 ? (
        <div className="text-center py-16">
          <CalendarIcon className="w-10 h-10 text-slate-200 mx-auto mb-3" />
          <p className="text-molokai-slate">No upcoming meetings found.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(byDate).sort().map(([date, dateMeetings]) => (
            <div key={date}>
              <div className={cn(
                'flex items-center gap-3 mb-3',
              )}>
                <div className={cn(
                  'px-3 py-1 rounded-lg text-xs font-bold',
                  date === today ? 'bg-molokai-navy text-molokai-gold' : 'bg-slate-100 text-molokai-slate'
                )}>
                  {date === today ? 'TODAY' : formatDate(date + 'T00:00:00', 'EEE, MMM d')}
                </div>
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-xs text-molokai-slate">{dateMeetings.length} meeting{dateMeetings.length !== 1 ? 's' : ''}</span>
              </div>

              <div className="space-y-3">
                {dateMeetings.map(meeting => (
                  <MeetingCard
                    key={meeting.id}
                    meeting={meeting}
                    onGeneratePrep={generatePrepBrief}
                    getPrepBrief={getPrepBrief}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
