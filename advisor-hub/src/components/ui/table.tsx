'use client'

import React, { useState, useMemo, useCallback } from 'react'
import { ChevronUpDownIcon, ChevronUpIcon, ChevronDownIcon } from '@heroicons/react/20/solid'
import { cn } from '@/lib/utils'
import { Button } from './button'

export interface Column<T> {
  key: string
  header: string
  accessor: (row: T) => React.ReactNode
  sortable?: boolean
  sortValue?: (row: T) => string | number
  width?: string
  align?: 'left' | 'center' | 'right'
}

interface DataTableProps<T> {
  data: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  selectable?: boolean
  onSelectionChange?: (selectedKeys: string[]) => void
  pagination?: boolean
  pageSize?: number
  emptyMessage?: string
  loading?: boolean
  className?: string
  rowClassName?: (row: T) => string
}

type SortDir = 'asc' | 'desc' | null

export function DataTable<T>({
  data,
  columns,
  rowKey,
  onRowClick,
  selectable = false,
  onSelectionChange,
  pagination = true,
  pageSize = 20,
  emptyMessage = 'No records found.',
  loading = false,
  className,
  rowClassName,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortDir, setSortDir] = useState<SortDir>(null)
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<string>>(new Set())

  // Sort
  const sorted = useMemo(() => {
    if (!sortKey || !sortDir) return data
    const col = columns.find(c => c.key === sortKey)
    if (!col?.sortValue) return data
    return [...data].sort((a, b) => {
      const va = col.sortValue!(a)
      const vb = col.sortValue!(b)
      const cmp = va < vb ? -1 : va > vb ? 1 : 0
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [data, sortKey, sortDir, columns])

  // Paginate
  const totalPages = Math.ceil(sorted.length / pageSize)
  const paginated = pagination ? sorted.slice((page - 1) * pageSize, page * pageSize) : sorted

  const handleSort = (key: string) => {
    if (sortKey !== key) {
      setSortKey(key)
      setSortDir('asc')
    } else if (sortDir === 'asc') {
      setSortDir('desc')
    } else if (sortDir === 'desc') {
      setSortKey(null)
      setSortDir(null)
    }
  }

  const toggleRow = useCallback((key: string) => {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      onSelectionChange?.(Array.from(next))
      return next
    })
  }, [onSelectionChange])

  const toggleAll = useCallback(() => {
    const allKeys = paginated.map(r => rowKey(r))
    const allSelected = allKeys.every(k => selected.has(k))
    if (allSelected) {
      setSelected(prev => {
        const next = new Set(prev)
        allKeys.forEach(k => next.delete(k))
        onSelectionChange?.(Array.from(next))
        return next
      })
    } else {
      setSelected(prev => {
        const next = new Set(prev)
        allKeys.forEach(k => next.add(k))
        onSelectionChange?.(Array.from(next))
        return next
      })
    }
  }, [paginated, selected, rowKey, onSelectionChange])

  const allPageSelected = paginated.length > 0 && paginated.every(r => selected.has(rowKey(r)))
  const somePageSelected = paginated.some(r => selected.has(rowKey(r)))

  const SortIcon = ({ colKey }: { colKey: string }) => {
    if (sortKey !== colKey) return <ChevronUpDownIcon className="w-3.5 h-3.5 text-slate-400" />
    if (sortDir === 'asc') return <ChevronUpIcon className="w-3.5 h-3.5 text-molokai-gold" />
    return <ChevronDownIcon className="w-3.5 h-3.5 text-molokai-gold" />
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              {selectable && <th className="w-10"></th>}
              {columns.map(col => (
                <th key={col.key} style={{ width: col.width }}>{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 5 }).map((_, i) => (
              <tr key={i}>
                {selectable && <td><div className="skeleton h-4 w-4 mx-2" /></td>}
                {columns.map(col => (
                  <td key={col.key}>
                    <div className="skeleton h-4 rounded" style={{ width: `${60 + Math.random() * 40}%` }} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                {selectable && (
                  <th className="w-10 pl-4">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      ref={el => { if (el) el.indeterminate = somePageSelected && !allPageSelected }}
                      onChange={toggleAll}
                      className="rounded border-slate-300 text-molokai-navy"
                    />
                  </th>
                )}
                {columns.map(col => (
                  <th
                    key={col.key}
                    style={{ width: col.width }}
                    className={cn(
                      col.sortable && 'sortable',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center'
                    )}
                    onClick={() => col.sortable && handleSort(col.key)}
                  >
                    <div className={cn(
                      'inline-flex items-center gap-1',
                      col.align === 'right' && 'flex-row-reverse',
                    )}>
                      {col.header}
                      {col.sortable && <SortIcon colKey={col.key} />}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + (selectable ? 1 : 0)} className="text-center py-12 text-molokai-slate text-sm">
                    {emptyMessage}
                  </td>
                </tr>
              ) : (
                paginated.map(row => {
                  const key = rowKey(row)
                  const isSelected = selected.has(key)
                  return (
                    <tr
                      key={key}
                      className={cn(
                        isSelected && 'selected',
                        onRowClick && 'cursor-pointer',
                        rowClassName?.(row)
                      )}
                      onClick={() => onRowClick?.(row)}
                    >
                      {selectable && (
                        <td className="pl-4" onClick={e => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleRow(key)}
                            className="rounded border-slate-300 text-molokai-navy"
                          />
                        </td>
                      )}
                      {columns.map(col => (
                        <td
                          key={col.key}
                          className={cn(
                            col.align === 'right' && 'text-right',
                            col.align === 'center' && 'text-center'
                          )}
                        >
                          {col.accessor(row)}
                        </td>
                      ))}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {pagination && totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-molokai-slate">
          <span>
            Showing {((page - 1) * pageSize) + 1}–{Math.min(page * pageSize, sorted.length)} of {sorted.length}
            {selected.size > 0 && ` · ${selected.size} selected`}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="xs" onClick={() => setPage(1)} disabled={page === 1}>«</Button>
            <Button variant="ghost" size="xs" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>‹</Button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              const pg = Math.max(1, Math.min(totalPages - 4, page - 2)) + i
              return (
                <Button
                  key={pg}
                  variant={pg === page ? 'primary' : 'ghost'}
                  size="xs"
                  onClick={() => setPage(pg)}
                >
                  {pg}
                </Button>
              )
            })}
            <Button variant="ghost" size="xs" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>›</Button>
            <Button variant="ghost" size="xs" onClick={() => setPage(totalPages)} disabled={page === totalPages}>»</Button>
          </div>
        </div>
      )}
    </div>
  )
}
