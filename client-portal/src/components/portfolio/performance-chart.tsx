'use client'

import { useState } from 'react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine
} from 'recharts'
import { format, parseISO } from 'date-fns'
import type { PerformanceData } from '@/lib/api-client'
import { Spinner } from '@/components/ui/loading'
import { clsx } from 'clsx'

const PERIODS = ['1M', '3M', '6M', 'YTD', '1Y', 'ALL'] as const
type Period = typeof PERIODS[number]

interface PerformanceChartProps {
  data: PerformanceData[]
  period: Period
  onPeriodChange: (p: Period) => void
  loading?: boolean
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)

const CustomTooltip = ({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ value: number; name: string; dataKey: string }>
  label?: string
}) => {
  if (!active || !payload?.length) return null
  const portfolio = payload.find((p) => p.dataKey === 'value')
  const benchmark = payload.find((p) => p.dataKey === 'benchmarkValue')

  return (
    <div className="bg-molokai-navy text-white rounded-xl px-4 py-3 shadow-xl border border-white/10">
      <p className="text-xs text-white/60 font-body mb-1">
        {label ? format(parseISO(label), 'MMM d, yyyy') : ''}
      </p>
      {portfolio && (
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-molokai-gold flex-shrink-0" />
          <p className="text-sm font-body">Portfolio: <span className="font-heading font-semibold text-molokai-gold">{formatCurrency(portfolio.value)}</span></p>
        </div>
      )}
      {benchmark && (
        <div className="flex items-center gap-2 mt-0.5">
          <div className="w-2 h-2 rounded-full bg-white/40 flex-shrink-0" />
          <p className="text-sm font-body text-white/70">Benchmark: <span className="font-heading">{formatCurrency(benchmark.value)}</span></p>
        </div>
      )}
    </div>
  )
}

export default function PerformanceChart({
  data, period, onPeriodChange, loading
}: PerformanceChartProps) {
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
      </div>
    )
  }

  const startValue = data[0]?.value || 0
  const endValue = data[data.length - 1]?.value || 0
  const change = endValue - startValue
  const changePercent = startValue > 0 ? (change / startValue) * 100 : 0
  const positive = change >= 0

  // Determine tick interval based on data size
  const tickInterval = Math.max(1, Math.floor(data.length / 6))

  const minValue = Math.min(...data.map((d) => d.value)) * 0.98
  const maxValue = Math.max(...data.map((d) => d.value)) * 1.01

  return (
    <div>
      {/* Period Selector + Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 bg-molokai-off-white rounded-lg p-1">
          {PERIODS.map((p) => (
            <button
              key={p}
              onClick={() => onPeriodChange(p)}
              className={clsx(
                'px-3 py-1.5 rounded-md text-xs font-heading font-semibold transition-all',
                period === p
                  ? 'bg-molokai-navy text-white shadow-sm'
                  : 'text-molokai-slate hover:text-molokai-navy'
              )}
            >
              {p}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <div>
            <p className="text-xs text-molokai-slate font-body">Period Return</p>
            <p className={clsx(
              'font-heading font-bold text-lg',
              positive ? 'text-molokai-success' : 'text-molokai-danger'
            )}>
              {positive ? '+' : ''}{formatCurrency(change)}
              <span className="text-sm ml-1">({positive ? '+' : ''}{changePercent.toFixed(2)}%)</span>
            </p>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 5, right: 5, left: 10, bottom: 5 }}>
            <defs>
              <linearGradient id="portfolioGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#C9A84C" stopOpacity={0.25} />
                <stop offset="95%" stopColor="#C9A84C" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="benchmarkGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#64748B" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#64748B" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'var(--font-inter)' }}
              interval={tickInterval}
              tickFormatter={(v) => {
                try {
                  return format(parseISO(v), period === 'ALL' || period === '1Y' ? 'MMM yy' : 'MMM d')
                } catch { return v }
              }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'var(--font-inter)' }}
              tickFormatter={(v) => formatCurrency(v)}
              domain={[minValue, maxValue]}
              width={75}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="benchmarkValue"
              stroke="#94A3B8"
              strokeWidth={1.5}
              fill="url(#benchmarkGradient)"
              strokeDasharray="4 2"
              dot={false}
              activeDot={false}
              name="Benchmark"
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#C9A84C"
              strokeWidth={2.5}
              fill="url(#portfolioGradient)"
              dot={false}
              activeDot={{ r: 5, fill: '#C9A84C', stroke: 'white', strokeWidth: 2 }}
              name="Portfolio"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mt-2 justify-center">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-0.5 bg-molokai-gold rounded" />
          <p className="text-xs text-molokai-slate font-body">Portfolio</p>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-0.5 bg-molokai-slate-light rounded border-t border-dashed" />
          <p className="text-xs text-molokai-slate font-body">Benchmark (S&P 500)</p>
        </div>
      </div>
    </div>
  )
}
