'use client'

import { useState, useMemo } from 'react'
import { clsx } from 'clsx'
import type { Holding } from '@/lib/api-client'
import {
  ChevronUpIcon,
  ChevronDownIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline'

type SortField = keyof Holding
type SortDir = 'asc' | 'desc'

interface HoldingsTableProps {
  holdings: Holding[]
  loading?: boolean
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(v)

const formatPercent = (v: number) =>
  `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`

export default function HoldingsTable({ holdings, loading }: HoldingsTableProps) {
  const [search, setSearch] = useState('')
  const [sortField, setSortField] = useState<SortField>('marketValue')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const handleSort = (field: SortField) => {
    if (field === sortField) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDir('desc')
    }
  }

  const filtered = useMemo(() => {
    let result = holdings
    if (search) {
      const q = search.toLowerCase()
      result = result.filter(
        (h) =>
          h.ticker.toLowerCase().includes(q) ||
          h.name.toLowerCase().includes(q) ||
          h.sector.toLowerCase().includes(q) ||
          h.assetClass.toLowerCase().includes(q)
      )
    }
    return [...result].sort((a, b) => {
      const av = a[sortField]
      const bv = b[sortField]
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av))
    })
  }, [holdings, search, sortField, sortDir])

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ChevronUpIcon className="w-3 h-3 opacity-30" />
    return sortDir === 'asc'
      ? <ChevronUpIcon className="w-3 h-3 text-molokai-gold" />
      : <ChevronDownIcon className="w-3 h-3 text-molokai-gold" />
  }

  const SortButton = ({ field, label }: { field: SortField; label: string }) => (
    <button
      onClick={() => handleSort(field)}
      className="flex items-center gap-1 hover:text-molokai-navy transition-colors"
    >
      {label}
      <SortIcon field={field} />
    </button>
  )

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-10 bg-molokai-off-white rounded-lg animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div>
      {/* Search */}
      <div className="relative mb-4">
        <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-molokai-slate" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search holdings..."
          className="w-full pl-9 pr-4 py-2.5 rounded-lg border border-molokai-border text-sm font-body text-molokai-navy placeholder:text-molokai-slate-light focus:outline-none focus:ring-2 focus:ring-molokai-gold/30 focus:border-molokai-gold bg-white transition-all"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto -mx-1">
        <table className="w-full text-sm font-body">
          <thead>
            <tr className="text-xs text-molokai-slate uppercase tracking-wider font-heading">
              <th className="text-left px-3 py-2.5 font-semibold">
                <SortButton field="name" label="Name" />
              </th>
              <th className="text-left px-3 py-2.5 font-semibold hidden sm:table-cell">
                <SortButton field="assetClass" label="Class" />
              </th>
              <th className="text-right px-3 py-2.5 font-semibold hidden md:table-cell">
                <SortButton field="shares" label="Shares" />
              </th>
              <th className="text-right px-3 py-2.5 font-semibold hidden md:table-cell">
                <SortButton field="currentPrice" label="Price" />
              </th>
              <th className="text-right px-3 py-2.5 font-semibold">
                <SortButton field="marketValue" label="Mkt Value" />
              </th>
              <th className="text-right px-3 py-2.5 font-semibold hidden sm:table-cell">
                <SortButton field="dayChangePercent" label="Day Chg" />
              </th>
              <th className="text-right px-3 py-2.5 font-semibold">
                <SortButton field="totalGainLossPercent" label="Total G/L" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-molokai-border/50">
            {filtered.map((holding) => (
              <tr
                key={holding.id}
                className="hover:bg-molokai-off-white/80 transition-colors group"
              >
                {/* Name + Ticker */}
                <td className="px-3 py-3">
                  <div>
                    <p className="font-heading font-semibold text-molokai-navy group-hover:text-molokai-navy">
                      {holding.ticker}
                    </p>
                    <p className="text-xs text-molokai-slate truncate max-w-[200px]">{holding.name}</p>
                  </div>
                </td>

                {/* Asset Class */}
                <td className="px-3 py-3 hidden sm:table-cell">
                  <span className="text-xs bg-molokai-off-white border border-molokai-border rounded-full px-2 py-0.5 text-molokai-slate font-body">
                    {holding.assetClass}
                  </span>
                </td>

                {/* Shares */}
                <td className="px-3 py-3 text-right hidden md:table-cell text-molokai-navy">
                  {holding.shares.toLocaleString()}
                </td>

                {/* Price */}
                <td className="px-3 py-3 text-right hidden md:table-cell text-molokai-navy">
                  {formatCurrency(holding.currentPrice)}
                </td>

                {/* Market Value */}
                <td className="px-3 py-3 text-right">
                  <p className="font-semibold text-molokai-navy font-heading">
                    {formatCurrency(holding.marketValue)}
                  </p>
                  <p className="text-xs text-molokai-slate-light hidden sm:block">
                    {holding.weight.toFixed(1)}% of portfolio
                  </p>
                </td>

                {/* Day Change */}
                <td className="px-3 py-3 text-right hidden sm:table-cell">
                  <p className={clsx(
                    'font-body font-medium',
                    holding.dayChangePercent >= 0 ? 'text-molokai-success' : 'text-molokai-danger'
                  )}>
                    {formatPercent(holding.dayChangePercent)}
                  </p>
                  <p className={clsx(
                    'text-xs',
                    holding.dayChange >= 0 ? 'text-molokai-success' : 'text-molokai-danger'
                  )}>
                    {holding.dayChange >= 0 ? '+' : ''}{formatCurrency(holding.dayChange)}
                  </p>
                </td>

                {/* Total G/L */}
                <td className="px-3 py-3 text-right">
                  <p className={clsx(
                    'font-body font-medium',
                    holding.totalGainLossPercent >= 0 ? 'text-molokai-success' : 'text-molokai-danger'
                  )}>
                    {formatPercent(holding.totalGainLossPercent)}
                  </p>
                  <p className={clsx(
                    'text-xs',
                    holding.totalGainLoss >= 0 ? 'text-molokai-success' : 'text-molokai-danger'
                  )}>
                    {holding.totalGainLoss >= 0 ? '+' : ''}{formatCurrency(holding.totalGainLoss)}
                  </p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filtered.length === 0 && (
          <div className="text-center py-8 text-molokai-slate text-sm font-body">
            No holdings match your search.
          </div>
        )}
      </div>

      <p className="text-xs text-molokai-slate-light font-body mt-3 text-right">
        {filtered.length} holdings · Prices delayed 15 minutes
      </p>
    </div>
  )
}
