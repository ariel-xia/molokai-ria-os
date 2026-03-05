'use client'

import { useState } from 'react'
import { XMarkIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline'
import type { ComplianceFlag } from '@/lib/api-client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn, formatDateTime } from '@/lib/utils'

interface FlagDetailProps {
  flag: ComplianceFlag
  onClose: () => void
  onMarkReviewed: (id: string) => Promise<void>
  onEscalate: (id: string, reason: string) => Promise<void>
  onDismiss: (id: string, reason: string) => Promise<void>
}

const SEVERITY_HEADER: Record<string, string> = {
  critical: 'bg-red-600 text-white',
  high: 'bg-orange-500 text-white',
  medium: 'bg-amber-500 text-white',
  low: 'bg-emerald-500 text-white',
}

export function FlagDetail({ flag, onClose, onMarkReviewed, onEscalate, onDismiss }: FlagDetailProps) {
  const [action, setAction] = useState<'escalate' | 'dismiss' | null>(null)
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  const handleAction = async () => {
    if (!reason.trim() || !action) return
    setLoading(true)
    if (action === 'escalate') {
      await onEscalate(flag.id, reason)
    } else {
      await onDismiss(flag.id, reason)
    }
    setDone(true)
    setLoading(false)
    setTimeout(onClose, 1500)
  }

  const handleReviewed = async () => {
    setLoading(true)
    await onMarkReviewed(flag.id)
    setDone(true)
    setLoading(false)
    setTimeout(onClose, 1000)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end">
      {/* Overlay */}
      <div className="absolute inset-0 bg-black/20" onClick={onClose} />

      {/* Panel */}
      <div className="relative w-full max-w-2xl h-full bg-white shadow-2xl overflow-y-auto animate-slide-in">
        {/* Header */}
        <div className={cn('px-6 py-4 flex items-center justify-between', SEVERITY_HEADER[flag.severity])}>
          <div className="flex items-center gap-2">
            <ExclamationTriangleIcon className="w-5 h-5" />
            <h2 className="font-heading font-bold text-lg">{flag.type}</h2>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-white/20 rounded-lg transition-colors">
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {done && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-sm font-semibold text-emerald-700 text-center">
              ✓ Action recorded
            </div>
          )}

          {/* Meta Info */}
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: 'Severity', value: <Badge variant={flag.severity as 'critical' | 'high' | 'medium' | 'low'} dot>{flag.severity.toUpperCase()}</Badge> },
              { label: 'Status', value: <Badge variant={flag.status === 'open' ? 'warning' : 'success'}>{flag.status}</Badge> },
              { label: 'Source', value: flag.agentType || flag.source },
              { label: 'Detected', value: formatDateTime(flag.detectedAt) },
              { label: 'Client', value: flag.clientName || '—' },
            ].map(({ label, value }) => (
              <div key={label}>
                <div className="text-xs font-bold text-molokai-slate uppercase tracking-wide mb-0.5">{label}</div>
                <div className="text-sm text-molokai-navy">{value}</div>
              </div>
            ))}
          </div>

          {/* Full Description */}
          <div>
            <h3 className="text-xs font-bold text-molokai-slate uppercase tracking-wide mb-2">Description</h3>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-molokai-navy leading-relaxed">
              {flag.fullContent}
            </div>
          </div>

          {/* Original Message */}
          <div>
            <h3 className="text-xs font-bold text-molokai-slate uppercase tracking-wide mb-2">Original Message</h3>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs font-mono text-molokai-navy leading-relaxed whitespace-pre-wrap">
              {flag.originalMessage}
            </div>
          </div>

          {/* Suggested Action */}
          <div>
            <h3 className="text-xs font-bold text-molokai-slate uppercase tracking-wide mb-2">Suggested Action</h3>
            <div className={cn(
              'p-4 rounded-xl text-sm font-medium border',
              flag.severity === 'critical' ? 'bg-red-50 border-red-200 text-red-800' :
              flag.severity === 'high' ? 'bg-orange-50 border-orange-200 text-orange-800' :
              'bg-amber-50 border-amber-200 text-amber-800'
            )}>
              {flag.suggestedAction}
            </div>
          </div>

          {/* Action Form */}
          {action && (
            <div className={cn(
              'rounded-xl border p-4 space-y-3',
              action === 'escalate' ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'
            )}>
              <label className="text-sm font-bold text-molokai-navy">
                {action === 'escalate' ? 'Escalation note (required)' : 'Dismissal reason (required)'}
              </label>
              <textarea
                value={reason}
                onChange={e => setReason(e.target.value)}
                placeholder={action === 'escalate' ? 'Describe why this needs escalation and any immediate actions taken...' : 'Explain why this flag is being dismissed...'}
                className="w-full h-24 p-3 text-sm border border-slate-200 rounded-lg resize-none focus:border-molokai-gold focus:ring-2 focus:ring-molokai-gold/20"
                autoFocus
              />
              <div className="flex gap-2">
                <Button
                  variant={action === 'escalate' ? 'danger' : 'secondary'}
                  size="sm"
                  loading={loading}
                  disabled={!reason.trim()}
                  onClick={handleAction}
                >
                  Confirm {action === 'escalate' ? 'Escalation' : 'Dismissal'}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => { setAction(null); setReason('') }}>
                  Cancel
                </Button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          {!action && flag.status === 'open' && (
            <div className="flex gap-3 pt-2">
              <Button variant="secondary" size="md" onClick={handleReviewed} loading={loading}>
                ✓ Reviewed — No Action
              </Button>
              <Button variant="danger" size="md" onClick={() => setAction('escalate')}>
                Escalate to CCO
              </Button>
              <Button variant="ghost" size="md" onClick={() => setAction('dismiss')}>
                Dismiss
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
