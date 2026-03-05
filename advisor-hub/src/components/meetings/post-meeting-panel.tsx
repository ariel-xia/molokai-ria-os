'use client'

import { useState, useRef } from 'react'
import { CloudArrowUpIcon, CheckCircleIcon, SparklesIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface PostMeetingPanelProps {
  meetingId: string
  clientName: string
  onClose?: () => void
}

type Step = 'upload' | 'processing' | 'review' | 'actions' | 'done'

const MOCK_SUMMARY = `The annual portfolio review meeting with Harrison Whitfield was productive. We reviewed YTD performance (+12.4% vs. 8.9% benchmark) and Harrison expressed satisfaction with results.

Key discussion points:
• Harrison confirmed his 2028 retirement target and acknowledged the need to begin de-risking
• He reviewed the rebalancing proposal and asked for clarification on tax implications
• Expressed strong interest in structured notes for downside protection
• Mentioned daughter starting college applications — wants to revisit 529 plan
• Sedona home purchase is lower priority than previously communicated`

const MOCK_ACTIONS = [
  { id: 'a1', type: 'email', description: 'Send structured notes proposal (3 options) within 5 business days', assignee: 'Advisor' },
  { id: 'a2', type: 'crm-update', description: 'Update CRM: client confirmed 2028 retirement date, de-risking timeline', assignee: 'CRMUpdateAgent' },
  { id: 'a3', type: 'email', description: 'Send rebalancing confirmation email with corrected tax impact ($21,200)', assignee: 'EmailDraftAgent' },
  { id: 'a4', type: 'document', description: '529 plan analysis: current balance, projected shortfall, catch-up options', assignee: 'Advisor' },
  { id: 'a5', type: 'crm-update', description: 'Schedule 90-day follow-up meeting', assignee: 'CRMUpdateAgent' },
]

export function PostMeetingPanel({ meetingId, clientName, onClose }: PostMeetingPanelProps) {
  const [step, setStep] = useState<Step>('upload')
  const [approvedActions, setApprovedActions] = useState<Set<string>>(new Set())
  const [rejectedActions, setRejectedActions] = useState<Set<string>>(new Set())
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string | null>(null)

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setFileName(file.name)
      setStep('processing')
      // Simulate processing
      setTimeout(() => setStep('review'), 3000)
    }
  }

  const toggleAction = (id: string, type: 'approve' | 'reject') => {
    if (type === 'approve') {
      setApprovedActions(prev => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else { next.add(id); setRejectedActions(r => { const rn = new Set(r); rn.delete(id); return rn }) }
        return next
      })
    } else {
      setRejectedActions(prev => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else { next.add(id); setApprovedActions(a => { const an = new Set(a); an.delete(id); return an }) }
        return next
      })
    }
  }

  const handleApproveAll = () => {
    setApprovedActions(new Set(MOCK_ACTIONS.map(a => a.id)))
    setRejectedActions(new Set())
  }

  const handleSubmit = () => {
    setStep('done')
    setTimeout(() => onClose?.(), 2000)
  }

  return (
    <div className="space-y-4">
      {/* Step 1: Upload */}
      {step === 'upload' && (
        <div>
          <h3 className="font-heading font-bold text-molokai-navy mb-1">Post-Meeting Workflow</h3>
          <p className="text-sm text-molokai-slate mb-4">Upload the meeting transcript to generate a summary and action items.</p>

          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-200 rounded-xl p-8 text-center cursor-pointer hover:border-molokai-gold hover:bg-amber-50/30 transition-all"
          >
            <CloudArrowUpIcon className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-molokai-navy">Drop transcript file here</p>
            <p className="text-xs text-molokai-slate mt-1">Supports .txt, .vtt, .docx, .pdf</p>
            <Button variant="secondary" size="sm" className="mt-4">Browse File</Button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.vtt,.docx,.pdf"
            onChange={handleFileSelect}
            className="hidden"
          />

          <div className="mt-4 pt-4 border-t border-slate-100">
            <p className="text-xs text-molokai-slate mb-3">Or paste text:</p>
            <textarea
              placeholder="Paste meeting transcript here..."
              className="w-full h-24 p-3 text-sm border border-slate-200 rounded-lg resize-none focus:border-molokai-gold focus:ring-2 focus:ring-molokai-gold/20"
            />
            <Button variant="primary" size="sm" className="mt-2" onClick={() => { setStep('processing'); setTimeout(() => setStep('review'), 2500) }}>
              Process Transcript
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: Processing */}
      {step === 'processing' && (
        <div className="text-center py-10">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-molokai-navy/5 mb-4">
            <SparklesIcon className="w-7 h-7 text-molokai-gold animate-pulse" />
          </div>
          <p className="font-semibold text-molokai-navy">Analyzing transcript...</p>
          {fileName && <p className="text-xs text-molokai-slate mt-1">{fileName}</p>}
          <div className="flex justify-center gap-1.5 mt-4">
            {['Transcribing', 'Summarizing', 'Extracting actions'].map((label, i) => (
              <span key={label} className="text-xs text-molokai-slate animate-pulse" style={{ animationDelay: `${i * 0.3}s` }}>
                {label}...
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Step 3: Review Summary */}
      {step === 'review' && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <CheckCircleIcon className="w-4 h-4 text-emerald-600" />
            <span className="text-sm font-semibold text-emerald-700">Summary Generated</span>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4">
            <h4 className="text-xs font-bold text-molokai-slate uppercase tracking-wide mb-2">Meeting Summary</h4>
            <p className="text-sm text-molokai-navy leading-relaxed whitespace-pre-line">{MOCK_SUMMARY}</p>
          </div>

          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-bold text-molokai-navy">Action Items ({MOCK_ACTIONS.length})</h4>
            <Button variant="success" size="xs" onClick={handleApproveAll}>Approve All</Button>
          </div>

          <div className="space-y-2 mb-4">
            {MOCK_ACTIONS.map(action => {
              const isApproved = approvedActions.has(action.id)
              const isRejected = rejectedActions.has(action.id)
              return (
                <div
                  key={action.id}
                  className={cn(
                    'flex items-center gap-3 p-3 rounded-lg border transition-all',
                    isApproved ? 'border-emerald-200 bg-emerald-50' :
                    isRejected ? 'border-red-200 bg-red-50 opacity-60' :
                    'border-slate-200 bg-white'
                  )}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-molokai-navy">{action.description}</p>
                    <p className="text-xs text-molokai-slate mt-0.5">
                      {action.type} · assigned to {action.assignee}
                    </p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      onClick={() => toggleAction(action.id, 'approve')}
                      className={cn(
                        'px-2.5 py-1 text-xs rounded-md font-medium transition-all',
                        isApproved ? 'bg-emerald-600 text-white' : 'bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                      )}
                    >
                      ✓
                    </button>
                    <button
                      onClick={() => toggleAction(action.id, 'reject')}
                      className={cn(
                        'px-2.5 py-1 text-xs rounded-md font-medium transition-all',
                        isRejected ? 'bg-red-600 text-white' : 'bg-white border border-red-200 text-red-600 hover:bg-red-50'
                      )}
                    >
                      ✗
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="flex justify-between gap-2">
            <Button variant="ghost" size="sm" onClick={() => setStep('upload')}>Re-upload</Button>
            <Button
              variant="gold"
              size="sm"
              onClick={handleSubmit}
              disabled={approvedActions.size === 0}
            >
              Submit {approvedActions.size > 0 ? `${approvedActions.size} Actions` : ''}
            </Button>
          </div>
        </div>
      )}

      {/* Done */}
      {step === 'done' && (
        <div className="text-center py-10">
          <CheckCircleIcon className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
          <p className="font-semibold text-molokai-navy">Actions submitted successfully</p>
          <p className="text-sm text-molokai-slate mt-1">
            {approvedActions.size} action{approvedActions.size !== 1 ? 's' : ''} queued for processing
          </p>
        </div>
      )}
    </div>
  )
}
