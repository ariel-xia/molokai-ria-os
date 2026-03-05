'use client'

import { useState } from 'react'
import { FunnelIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { useCompliance } from '@/hooks/use-compliance'
import { FlagDetail } from './flag-detail'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import type { ComplianceFlag } from '@/lib/api-client'
import { formatRelative, cn } from '@/lib/utils'

const SEVERITY_STYLES: Record<string, { row: string; dot: string; label: string }> = {
  critical: { row: 'flag-critical-pulse border-l-4 border-l-red-500', dot: 'bg-red-500', label: 'Critical' },
  high: { row: 'border-l-4 border-l-orange-500', dot: 'bg-orange-500', label: 'High' },
  medium: { row: 'border-l-4 border-l-amber-500', dot: 'bg-amber-500', label: 'Medium' },
  low: { row: 'border-l-4 border-l-emerald-500', dot: 'bg-emerald-500', label: 'Low' },
}

export function FlagList() {
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('open')
  const [selectedFlag, setSelectedFlag] = useState<ComplianceFlag | null>(null)

  const { flags, bySeverity, isLoading, markReviewed, escalate, dismiss } = useCompliance({
    severity: severityFilter !== 'all' ? severityFilter : undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    search: search || undefined,
  })

  return (
    <div className="space-y-4">
      {/* Severity Summary Cards */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { key: 'critical', label: 'Critical', count: bySeverity.critical, bg: 'bg-red-50 border-red-200', text: 'text-red-700', badge: 'bg-red-500' },
          { key: 'high', label: 'High', count: bySeverity.high, bg: 'bg-orange-50 border-orange-200', text: 'text-orange-700', badge: 'bg-orange-500' },
          { key: 'medium', label: 'Medium', count: bySeverity.medium, bg: 'bg-amber-50 border-amber-200', text: 'text-amber-700', badge: 'bg-amber-500' },
          { key: 'low', label: 'Low', count: bySeverity.low, bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-700', badge: 'bg-emerald-500' },
        ].map(({ key, label, count, bg, text, badge }) => (
          <button
            key={key}
            onClick={() => setSeverityFilter(severityFilter === key ? 'all' : key)}
            className={cn(
              'rounded-xl border p-4 text-left transition-all hover:shadow-card',
              bg,
              severityFilter === key ? 'ring-2 ring-offset-1 ring-current' : ''
            )}
          >
            <div className="flex items-center justify-between mb-1">
              <span className={cn('text-xs font-bold uppercase tracking-wide', text)}>{label}</span>
              <span className={cn('w-2.5 h-2.5 rounded-full', badge)} />
            </div>
            <div className={cn('text-3xl font-heading font-bold', text)}>{count}</div>
            <div className="text-xs opacity-70 mt-0.5">open flags</div>
          </button>
        ))}
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-3">
        <Input
          leftIcon={<MagnifyingGlassIcon className="w-4 h-4" />}
          placeholder="Search flags..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <Select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'all', label: 'All Statuses' },
            { value: 'reviewed', label: 'Reviewed' },
            { value: 'escalated', label: 'Escalated' },
            { value: 'dismissed', label: 'Dismissed' },
          ]}
          wrapperClassName="min-w-[140px]"
        />
        <div className="flex-1" />
        <Button variant="secondary" size="sm">
          Export Evidence Pack
        </Button>
      </div>

      {/* Flags Table */}
      {isLoading ? (
        <div className="space-y-2">
          {[1,2,3].map(i => <div key={i} className="skeleton h-16 rounded-xl" />)}
        </div>
      ) : flags.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200">
          <p className="font-semibold text-molokai-navy">No flags found</p>
          <p className="text-sm text-molokai-slate mt-1">
            {statusFilter === 'open' ? 'All clear — no open compliance flags.' : 'No flags match your search criteria.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {flags.map(flag => {
            const style = SEVERITY_STYLES[flag.severity] || SEVERITY_STYLES.low
            const isOpen = flag.status === 'open'

            return (
              <div
                key={flag.id}
                className={cn(
                  'bg-white rounded-xl border border-slate-200 overflow-hidden cursor-pointer hover:shadow-card transition-all',
                  style.row,
                  !isOpen && 'opacity-70'
                )}
                onClick={() => setSelectedFlag(flag)}
              >
                <div className="flex items-center gap-4 p-4">
                  {/* Severity Dot */}
                  <div className={cn('w-2.5 h-2.5 rounded-full shrink-0', style.dot)} />

                  {/* Type & Source */}
                  <div className="min-w-[160px]">
                    <div className="text-sm font-semibold text-molokai-navy">{flag.type}</div>
                    <div className="text-xs text-molokai-slate">{flag.agentType || flag.source}</div>
                  </div>

                  {/* Content Preview */}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-molokai-slate italic truncate">{flag.contentPreview}</p>
                    {flag.clientName && (
                      <p className="text-xs text-molokai-slate mt-0.5">Client: {flag.clientName}</p>
                    )}
                  </div>

                  {/* Badges */}
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge
                      variant={flag.severity as 'critical' | 'high' | 'medium' | 'low'}
                      size="sm"
                      dot
                    >
                      {style.label}
                    </Badge>
                    <Badge
                      variant={flag.status === 'open' ? 'warning' : flag.status === 'escalated' ? 'danger' : 'success'}
                      size="sm"
                    >
                      {flag.status.charAt(0).toUpperCase() + flag.status.slice(1)}
                    </Badge>
                  </div>

                  {/* Time */}
                  <div className="text-xs text-molokai-slate shrink-0 min-w-[80px] text-right">
                    {formatRelative(flag.detectedAt)}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Detail Panel */}
      {selectedFlag && (
        <FlagDetail
          flag={selectedFlag}
          onClose={() => setSelectedFlag(null)}
          onMarkReviewed={markReviewed}
          onEscalate={escalate}
          onDismiss={dismiss}
        />
      )}
    </div>
  )
}
