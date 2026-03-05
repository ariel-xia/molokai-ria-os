'use client'

import { useState } from 'react'
import {
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  UserIcon,
  ExclamationTriangleIcon,
  CheckIcon,
  XMarkIcon,
  PencilIcon,
} from '@heroicons/react/24/outline'
import type { ApprovalRequest } from '@/lib/api-client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn, formatRelative, formatDateTime } from '@/lib/utils'

interface ApprovalCardProps {
  approval: ApprovalRequest
  onApprove: (id: string) => Promise<void>
  onReject: (id: string, reason: string) => Promise<void>
  onApproveWithEdit: (id: string, content: unknown) => Promise<void>
}

function DraftPreview({ content }: { content: unknown }) {
  if (!content || typeof content !== 'object') return null
  const draft = content as Record<string, React.ReactNode>

  if (draft.to || draft.subject || draft.body) {
    // Email draft
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 font-mono text-xs space-y-2">
        {draft.to && (
          <div>
            <span className="text-molokai-slate font-sans font-semibold">To: </span>
            <span className="text-molokai-navy">{String(draft.to)}</span>
          </div>
        )}
        {draft.recipients && (
          <div>
            <span className="text-molokai-slate font-sans font-semibold">To: </span>
            <span className="text-molokai-navy">{String(draft.recipients)}</span>
          </div>
        )}
        {draft.subject && (
          <div>
            <span className="text-molokai-slate font-sans font-semibold">Subject: </span>
            <span className="text-molokai-navy font-semibold">{String(draft.subject)}</span>
          </div>
        )}
        {draft.attachments && (
          <div>
            <span className="text-molokai-slate font-sans font-semibold">Attachments: </span>
            <span className="text-molokai-navy">{(draft.attachments as string[]).join(', ')}</span>
          </div>
        )}
        <hr className="border-slate-200" />
        {draft.body && (
          <pre className="text-molokai-navy whitespace-pre-wrap font-sans text-xs leading-relaxed">
            {String(draft.body)}
          </pre>
        )}
      </div>
    )
  }

  if (draft.fields) {
    // CRM Update
    const fields = (draft.fields as unknown) as Record<string, unknown>
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
        <div className="text-xs font-bold text-molokai-slate uppercase tracking-wide mb-3">CRM Field Updates</div>
        <dl className="grid grid-cols-2 gap-2">
          {Object.entries(fields).map(([key, value]) => (
            <div key={key}>
              <dt className="text-xs text-molokai-slate capitalize">{key.replace(/([A-Z])/g, ' $1').trim()}</dt>
              <dd className="text-xs font-semibold text-molokai-navy mt-0.5">{String(value)}</dd>
            </div>
          ))}
        </dl>
        {draft.notes && (
          <>
            <div className="border-t border-slate-200 mt-3 pt-3">
              <dt className="text-xs text-molokai-slate mb-1">Notes</dt>
              <dd className="text-xs text-molokai-navy leading-relaxed">{String(draft.notes)}</dd>
            </div>
          </>
        )}
      </div>
    )
  }

  if (draft.meetingDate) {
    // Meeting notes
    const notes = draft as unknown as Record<string, unknown>
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs space-y-3">
        <div>
          <span className="text-molokai-slate font-semibold">Date: </span>
          <span className="text-molokai-navy">{String(notes.meetingDate)}</span>
        </div>
        <div>
          <span className="text-molokai-slate font-semibold">Attendees: </span>
          <span className="text-molokai-navy">{(notes.attendees as string[])?.join(', ')}</span>
        </div>
        <div>
          <div className="text-molokai-slate font-semibold mb-1">Summary:</div>
          <p className="text-molokai-navy leading-relaxed">{String(notes.summary)}</p>
        </div>
        <div>
          <div className="text-molokai-slate font-semibold mb-1">Action Items:</div>
          <ul className="space-y-1">
            {(notes.actionItems as string[])?.map((item, i) => (
              <li key={i} className="flex gap-1.5 text-molokai-navy">
                <span className="shrink-0">•</span>{item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    )
  }

  return (
    <pre className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-molokai-navy overflow-auto">
      {JSON.stringify(content as object, null, 2)}
    </pre>
  )
}

export function ApprovalCard({ approval, onApprove, onReject, onApproveWithEdit }: ApprovalCardProps) {
  const [expanded, setExpanded] = useState(approval.priority === 'urgent')
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [actionLoading, setActionLoading] = useState<'approve' | 'reject' | null>(null)
  const [done, setDone] = useState(false)

  const agentColor: Record<string, string> = {
    EmailDraftAgent: 'bg-blue-100 text-blue-700',
    CRMUpdateAgent: 'bg-purple-100 text-purple-700',
    OnboardingAgent: 'bg-emerald-100 text-emerald-700',
    ClientResponseAgent: 'bg-amber-100 text-amber-700',
    MeetingSummaryAgent: 'bg-slate-100 text-slate-700',
  }

  const agentIconColor = agentColor[approval.agentType] || 'bg-slate-100 text-slate-600'

  const handleApprove = async () => {
    setActionLoading('approve')
    await onApprove(approval.id)
    setDone(true)
    setActionLoading(null)
  }

  const handleReject = async () => {
    setActionLoading('reject')
    await onReject(approval.id, rejectReason)
    setDone(true)
    setActionLoading(null)
    setRejectOpen(false)
  }

  if (done) return null

  return (
    <div className={cn(
      'approval-card',
      approval.priority === 'urgent' ? 'urgent' :
      approval.priority === 'normal' ? 'normal' : 'low'
    )}>
      {/* Card Header */}
      <div
        className="flex items-center gap-3 p-4 cursor-pointer hover:bg-slate-50 transition-colors"
        onClick={() => setExpanded(e => !e)}
      >
        {/* Agent Badge */}
        <div className={cn('text-[10px] font-bold px-2 py-1 rounded-md shrink-0', agentIconColor)}>
          {approval.agentType.replace('Agent', '').toUpperCase()}
        </div>

        {/* Summary */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-molokai-navy truncate">{approval.summary}</p>
          <div className="flex items-center gap-3 mt-0.5">
            {approval.clientName && (
              <span className="flex items-center gap-1 text-xs text-molokai-slate">
                <UserIcon className="w-3 h-3" />
                {approval.clientName}
              </span>
            )}
            <span className="flex items-center gap-1 text-xs text-molokai-slate">
              <ClockIcon className="w-3 h-3" />
              {formatRelative(approval.createdAt)}
            </span>
            {approval.expiresAt && (
              <span className="text-xs text-red-600 font-medium flex items-center gap-1">
                <ExclamationTriangleIcon className="w-3 h-3" />
                Expires {formatRelative(approval.expiresAt)}
              </span>
            )}
          </div>
        </div>

        {/* Priority + Expand */}
        <div className="flex items-center gap-2 shrink-0">
          <Badge
            variant={approval.priority === 'urgent' ? 'critical' : approval.priority === 'normal' ? 'gold' : 'success'}
            size="sm"
          >
            {approval.priority.charAt(0).toUpperCase() + approval.priority.slice(1)}
          </Badge>
          {approval.autoApproveEligible && (
            <Badge variant="info" size="sm">Auto-eligible</Badge>
          )}
          {approval.riskScore !== undefined && (
            <span className={cn(
              'text-[10px] font-bold px-2 py-0.5 rounded',
              approval.riskScore <= 5 ? 'bg-emerald-50 text-emerald-700' :
              approval.riskScore <= 15 ? 'bg-amber-50 text-amber-700' :
              'bg-red-50 text-red-700'
            )}>
              Risk: {approval.riskScore}
            </span>
          )}
          {expanded ? <ChevronUpIcon className="w-4 h-4 text-molokai-slate" /> : <ChevronDownIcon className="w-4 h-4 text-molokai-slate" />}
        </div>
      </div>

      {/* Expanded Content */}
      {expanded && (
        <div className="border-t border-slate-100 p-4 space-y-4 animate-fade-in">
          {/* Metadata */}
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-molokai-slate uppercase tracking-wide font-bold mb-0.5">Agent</div>
              <div className="text-molokai-navy font-medium">{approval.agentType}</div>
            </div>
            <div>
              <div className="text-molokai-slate uppercase tracking-wide font-bold mb-0.5">Action Type</div>
              <div className="text-molokai-navy font-medium">{approval.actionType}</div>
            </div>
            <div>
              <div className="text-molokai-slate uppercase tracking-wide font-bold mb-0.5">Created</div>
              <div className="text-molokai-navy font-medium">{formatDateTime(approval.createdAt)}</div>
            </div>
          </div>

          {/* Draft Content */}
          <div>
            <div className="text-xs font-bold text-molokai-slate uppercase tracking-wide mb-2">Draft Content</div>
            <DraftPreview content={approval.draftContent} />
          </div>

          {/* Reject form */}
          {rejectOpen && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 space-y-2">
              <label className="text-xs font-bold text-red-700">Rejection reason (required)</label>
              <textarea
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="Explain why this is being rejected..."
                className="w-full h-20 p-2.5 text-xs border border-red-200 rounded-lg focus:border-red-400 focus:ring-2 focus:ring-red-100 resize-none"
                autoFocus
              />
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  size="xs"
                  loading={actionLoading === 'reject'}
                  disabled={!rejectReason.trim()}
                  onClick={handleReject}
                >
                  Confirm Reject
                </Button>
                <Button variant="ghost" size="xs" onClick={() => setRejectOpen(false)}>Cancel</Button>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          {!rejectOpen && (
            <div className="flex items-center gap-2 pt-1">
              <Button
                variant="success"
                size="sm"
                icon={<CheckIcon className="w-4 h-4" />}
                loading={actionLoading === 'approve'}
                onClick={handleApprove}
              >
                Approve
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon={<PencilIcon className="w-3.5 h-3.5" />}
                onClick={() => onApproveWithEdit(approval.id, approval.draftContent)}
              >
                Edit & Approve
              </Button>
              <Button
                variant="danger"
                size="sm"
                icon={<XMarkIcon className="w-4 h-4" />}
                onClick={() => setRejectOpen(true)}
              >
                Reject
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
