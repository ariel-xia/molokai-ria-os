'use client'

import { ApprovalList } from '@/components/approvals/approval-list'

export default function ApprovalsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading font-bold text-2xl text-molokai-navy">Approval Queue</h1>
        <p className="text-sm text-molokai-slate mt-1">
          Review and approve AI agent actions before they execute
        </p>
      </div>

      <div className="pl-6">
        <ApprovalList />
      </div>
    </div>
  )
}
