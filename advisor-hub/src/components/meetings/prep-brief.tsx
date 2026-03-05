'use client'

import { useState } from 'react'
import { ClipboardDocumentIcon, ChevronDownIcon, ChevronUpIcon, SparklesIcon } from '@heroicons/react/24/outline'
import type { PrepBrief } from '@/lib/api-client'
import { formatRelative } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface PrepBriefProps {
  brief: PrepBrief
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(true)

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 hover:bg-slate-100 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-2 text-sm font-semibold text-molokai-navy">
          {icon}
          {title}
        </div>
        {open ? <ChevronUpIcon className="w-4 h-4 text-molokai-slate" /> : <ChevronDownIcon className="w-4 h-4 text-molokai-slate" />}
      </button>
      {open && (
        <div className="px-4 py-3 text-sm text-molokai-navy leading-relaxed">
          {children}
        </div>
      )}
    </div>
  )
}

export function MeetingPrepBrief({ brief }: PrepBriefProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    const text = [
      `CLIENT SUMMARY\n${brief.clientSummary}`,
      `\nPORTFOLIO CHANGES\n${brief.portfolioChanges}`,
      `\nPENDING TASKS\n${brief.pendingTasks.map(t => `• ${t}`).join('\n')}`,
      `\nLIFE EVENTS\n${brief.lifeEvents.map(e => `• ${e}`).join('\n')}`,
      `\nMARKET CONTEXT\n${brief.marketContext}`,
      `\nTALKING POINTS\n${brief.talkingPoints.map((t, i) => `${i + 1}. ${t}`).join('\n')}`,
    ].join('\n')

    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SparklesIcon className="w-4 h-4 text-molokai-gold" />
          <span className="text-sm font-semibold text-molokai-navy">AI Prep Brief</span>
          <span className="text-xs text-molokai-slate">{formatRelative(brief.generatedAt)}</span>
        </div>
        <Button
          variant="ghost"
          size="xs"
          icon={<ClipboardDocumentIcon className="w-3.5 h-3.5" />}
          onClick={handleCopy}
        >
          {copied ? 'Copied!' : 'Copy'}
        </Button>
      </div>

      {/* Risk Alerts */}
      {brief.riskAlerts.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3">
          <div className="text-xs font-bold text-red-700 uppercase tracking-wide mb-1.5">⚠ Risk Alerts</div>
          <ul className="space-y-1">
            {brief.riskAlerts.map((alert, i) => (
              <li key={i} className="text-xs text-red-700 flex gap-2">
                <span className="shrink-0">•</span>
                {alert}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Sections */}
      <Section title="Client Summary" icon={<span className="text-molokai-gold">●</span>}>
        {brief.clientSummary}
      </Section>

      <Section title="Portfolio Changes" icon={<span className="text-molokai-gold">●</span>}>
        {brief.portfolioChanges}
      </Section>

      <Section title="Pending Tasks" icon={<span className="text-amber-500">●</span>}>
        <ul className="space-y-1.5">
          {brief.pendingTasks.map((task, i) => (
            <li key={i} className="flex gap-2">
              <span className="shrink-0 text-molokai-slate">•</span>
              {task}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Life Events" icon={<span className="text-emerald-500">●</span>}>
        <ul className="space-y-1.5">
          {brief.lifeEvents.map((event, i) => (
            <li key={i} className="flex gap-2">
              <span className="shrink-0 text-molokai-slate">•</span>
              {event}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Market Context" icon={<span className="text-blue-500">●</span>}>
        {brief.marketContext}
      </Section>

      <Section title="Talking Points" icon={<span className="text-molokai-navy">●</span>}>
        <ol className="space-y-2">
          {brief.talkingPoints.map((point, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="shrink-0 w-5 h-5 rounded-full bg-molokai-navy text-white flex items-center justify-center text-[10px] font-bold mt-0.5">
                {i + 1}
              </span>
              {point}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  )
}
