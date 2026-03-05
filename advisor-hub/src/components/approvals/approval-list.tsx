'use client'

import { useState } from 'react'
import { FunnelIcon } from '@heroicons/react/24/outline'
import { useApprovals } from '@/hooks/use-approvals'
import { ApprovalCard } from './approval-card'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export function ApprovalList() {
  const [agentFilter, setAgentFilter] = useState('all')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [showFilters, setShowFilters] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [batchLoading, setBatchLoading] = useState(false)

  const { approvals, pending, urgent, isLoading, approve, reject, approveWithEdit, batchApprove } = useApprovals({
    agentType: agentFilter !== 'all' ? agentFilter : undefined,
    priority: priorityFilter !== 'all' ? priorityFilter : undefined,
  })

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleBatchApprove = async () => {
    const autoApproveIds = approvals
      .filter(a => a.autoApproveEligible && selectedIds.has(a.id))
      .map(a => a.id)

    if (autoApproveIds.length === 0) return

    setBatchLoading(true)
    await batchApprove(autoApproveIds)
    setSelectedIds(new Set())
    setBatchLoading(false)
  }

  const agentTypes = Array.from(new Set(approvals.map(a => a.agentType)))

  return (
    <div className="space-y-4">
      {/* Summary Bar */}
      <div className="flex items-center gap-4 p-4 bg-white border border-slate-200 rounded-xl">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-heading font-bold text-molokai-navy">{pending}</span>
          <span className="text-sm text-molokai-slate">pending</span>
        </div>
        {urgent > 0 && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-red-50 border border-red-200 rounded-lg">
            <span className="text-sm font-bold text-red-700">{urgent}</span>
            <span className="text-xs text-red-600">urgent</span>
          </div>
        )}
        <div className="flex-1" />

        {/* Batch Actions */}
        {selectedIds.size > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-molokai-slate">{selectedIds.size} selected</span>
            <Button
              variant="success"
              size="sm"
              loading={batchLoading}
              onClick={handleBatchApprove}
            >
              Batch Approve Auto-eligible
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
              Clear
            </Button>
          </div>
        )}

        {/* Filters Toggle */}
        <Button
          variant="secondary"
          size="sm"
          icon={<FunnelIcon className="w-4 h-4" />}
          onClick={() => setShowFilters(f => !f)}
          className={showFilters ? 'border-molokai-gold' : ''}
        >
          Filter
        </Button>
      </div>

      {/* Filter Row */}
      {showFilters && (
        <div className="flex items-end gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200 animate-slide-up">
          <Select
            label="Agent Type"
            value={agentFilter}
            onChange={e => setAgentFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Agents' },
              ...agentTypes.map(a => ({ value: a, label: a })),
            ]}
            wrapperClassName="min-w-[160px]"
          />
          <Select
            label="Priority"
            value={priorityFilter}
            onChange={e => setPriorityFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Priorities' },
              { value: 'urgent', label: 'Urgent' },
              { value: 'normal', label: 'Normal' },
              { value: 'low', label: 'Low' },
            ]}
            wrapperClassName="min-w-[140px]"
          />
          <Button variant="ghost" size="sm" onClick={() => { setAgentFilter('all'); setPriorityFilter('all') }}>
            Clear
          </Button>
        </div>
      )}

      {/* Select All Auto-eligible */}
      {approvals.some(a => a.autoApproveEligible) && (
        <div className="flex items-center gap-3 px-4 py-2.5 bg-blue-50 border border-blue-200 rounded-xl text-sm">
          <span className="text-blue-700">
            {approvals.filter(a => a.autoApproveEligible).length} items are auto-approve eligible (risk score ≤ 10, non-client-facing)
          </span>
          <Button
            variant="secondary"
            size="xs"
            onClick={() => {
              const eligibleIds = new Set(approvals.filter(a => a.autoApproveEligible).map(a => a.id))
              setSelectedIds(eligibleIds)
            }}
          >
            Select All
          </Button>
        </div>
      )}

      {/* Approval List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1,2,3].map(i => <div key={i} className="skeleton h-16 rounded-xl" />)}
        </div>
      ) : approvals.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200">
          <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-3">
            <span className="text-emerald-600 text-xl">✓</span>
          </div>
          <p className="font-semibold text-molokai-navy">All caught up!</p>
          <p className="text-sm text-molokai-slate mt-1">No pending approvals matching your filters.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {approvals.map(approval => (
            <div key={approval.id} className="relative">
              {/* Selection checkbox */}
              {approval.autoApproveEligible && (
                <div className="absolute -left-6 top-4">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(approval.id)}
                    onChange={() => toggleSelect(approval.id)}
                    className="rounded border-slate-300 text-molokai-navy w-4 h-4"
                  />
                </div>
              )}
              <ApprovalCard
                approval={approval}
                onApprove={approve}
                onReject={reject}
                onApproveWithEdit={approveWithEdit}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
