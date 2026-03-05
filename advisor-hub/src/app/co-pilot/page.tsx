'use client'

import { Card } from '@/components/ui/card'
import { SparklesIcon } from '@heroicons/react/24/outline'

export default function CoPilotPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading font-bold text-2xl text-molokai-navy">Co-Pilot</h1>
        <p className="text-sm text-molokai-slate mt-1">AI assistant for research, drafting, and analysis</p>
      </div>
      <Card className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-14 h-14 rounded-2xl bg-molokai-navy flex items-center justify-center mb-4">
          <SparklesIcon className="w-7 h-7 text-molokai-gold" />
        </div>
        <h2 className="font-heading font-bold text-xl text-molokai-navy mb-2">Front-Office Co-Pilot</h2>
        <p className="text-molokai-slate text-sm max-w-md">
          Ask questions about clients, draft communications, analyze portfolios, and get market context — all with full audit trail.
        </p>
      </Card>
    </div>
  )
}
