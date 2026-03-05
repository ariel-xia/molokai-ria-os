'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { MagnifyingGlassIcon, FunnelIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline'
import { DataTable } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { useClients } from '@/hooks/use-clients'
import { formatCurrency, formatRelative, getRiskVariant, getStatusVariant, getInitials } from '@/lib/utils'
import type { Client } from '@/lib/api-client'
import type { Column } from '@/components/ui/table'

export function ClientTable() {
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [riskFilter, setRiskFilter] = useState('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [showFilters, setShowFilters] = useState(false)

  const { clients, total, isLoading } = useClients({
    search: search || undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    riskProfile: riskFilter !== 'all' ? riskFilter : undefined,
  })

  const columns: Column<Client>[] = [
    {
      key: 'name',
      header: 'Client',
      sortable: true,
      sortValue: r => `${r.lastName} ${r.firstName}`,
      accessor: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-molokai-navy flex items-center justify-center shrink-0">
            <span className="text-molokai-gold text-xs font-bold">
              {getInitials(`${row.firstName} ${row.lastName}`)}
            </span>
          </div>
          <div>
            <div className="font-semibold text-molokai-navy">{row.firstName} {row.lastName}</div>
            <div className="text-xs text-molokai-slate">{row.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: 'aum',
      header: 'AUM',
      sortable: true,
      sortValue: r => r.aum,
      align: 'right',
      accessor: (row) => (
        <span className="font-semibold text-molokai-navy">
          {row.aum > 0 ? formatCurrency(row.aum, true) : '—'}
        </span>
      ),
    },
    {
      key: 'risk',
      header: 'Risk Profile',
      sortable: true,
      sortValue: r => r.riskProfile,
      accessor: (row) => (
        <Badge variant={getRiskVariant(row.riskProfile) as 'info' | 'success' | 'danger' | 'default'} dot>
          {row.riskProfile}
        </Badge>
      ),
    },
    {
      key: 'lastContact',
      header: 'Last Contact',
      sortable: true,
      sortValue: r => r.lastContact,
      accessor: (row) => (
        <span className="text-molokai-slate">{formatRelative(row.lastContact)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: r => r.onboardingStatus,
      accessor: (row) => (
        <Badge variant={getStatusVariant(row.onboardingStatus) as 'active' | 'onboarding' | 'prospect' | 'inactive'} dot>
          {row.onboardingStatus}
        </Badge>
      ),
    },
    {
      key: 'tags',
      header: 'Tags',
      accessor: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.tags.slice(0, 2).map(tag => (
            <span key={tag} className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">
              {tag}
            </span>
          ))}
          {row.tags.length > 2 && (
            <span className="text-[10px] text-molokai-slate">+{row.tags.length - 2}</span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '80px',
      accessor: (row) => (
        <Button
          variant="ghost"
          size="xs"
          onClick={e => { e.stopPropagation(); router.push(`/clients/${row.id}`) }}
        >
          View
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center gap-3">
        <Input
          leftIcon={<MagnifyingGlassIcon className="w-4 h-4" />}
          placeholder="Search clients..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <Button
          variant="secondary"
          size="sm"
          icon={<FunnelIcon className="w-4 h-4" />}
          onClick={() => setShowFilters(f => !f)}
          className={showFilters ? 'border-molokai-gold text-molokai-navy' : ''}
        >
          Filter
        </Button>

        <div className="flex-1" />

        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-molokai-slate">{selectedIds.length} selected</span>
            <Button variant="ghost" size="xs">Bulk Email</Button>
            <Button variant="ghost" size="xs">Export</Button>
          </div>
        )}

        <Button variant="secondary" size="sm" icon={<ArrowDownTrayIcon className="w-4 h-4" />}>
          Export
        </Button>
        <div className="text-xs text-molokai-slate">
          {total} client{total !== 1 ? 's' : ''}
        </div>
      </div>

      {/* Filter Row */}
      {showFilters && (
        <div className="flex items-end gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200 animate-slide-up">
          <Select
            label="Status"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Statuses' },
              { value: 'Active', label: 'Active' },
              { value: 'Onboarding', label: 'Onboarding' },
              { value: 'Prospect', label: 'Prospect' },
              { value: 'Inactive', label: 'Inactive' },
            ]}
            wrapperClassName="min-w-[140px]"
          />
          <Select
            label="Risk Profile"
            value={riskFilter}
            onChange={e => setRiskFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Risk Profiles' },
              { value: 'Conservative', label: 'Conservative' },
              { value: 'Moderate', label: 'Moderate' },
              { value: 'Aggressive', label: 'Aggressive' },
            ]}
            wrapperClassName="min-w-[160px]"
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { setStatusFilter('all'); setRiskFilter('all') }}
          >
            Clear Filters
          </Button>
        </div>
      )}

      {/* Table */}
      <DataTable
        data={clients}
        columns={columns}
        rowKey={r => r.id}
        onRowClick={row => router.push(`/clients/${row.id}`)}
        selectable
        onSelectionChange={setSelectedIds}
        loading={isLoading}
        emptyMessage="No clients match your search criteria."
      />
    </div>
  )
}
