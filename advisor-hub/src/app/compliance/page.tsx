'use client'

import { FlagList } from '@/components/compliance/flag-list'
import { ShieldCheckIcon } from '@heroicons/react/24/outline'

export default function CompliancePage() {
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-heading font-bold text-2xl text-molokai-navy">Compliance Dashboard</h1>
          <p className="text-sm text-molokai-slate mt-1">
            AI-monitored compliance flags · Real-time agent output surveillance
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-emerald-600 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
          <ShieldCheckIcon className="w-4 h-4" />
          Monitor Active
        </div>
      </div>

      <FlagList />
    </div>
  )
}
