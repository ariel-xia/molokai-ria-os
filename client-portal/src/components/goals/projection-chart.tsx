'use client'

import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine
} from 'recharts'
import type { ProjectionData } from '@/lib/api-client'
import { clsx } from 'clsx'

interface ProjectionChartProps {
  data: ProjectionData[] | { year: number; projected: number; required: number; contributions: number }[]
  targetAmount: number
  compact?: boolean
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)

const CustomTooltip = ({ active, payload, label, targetAmount }: {
  active?: boolean
  payload?: Array<{ value: number; dataKey: string }>
  label?: number
  targetAmount: number
}) => {
  if (!active || !payload?.length) return null
  const projected = payload.find((p) => p.dataKey === 'projected')?.value || 0
  const contributions = payload.find((p) => p.dataKey === 'contributions')?.value || 0
  const growth = projected - contributions

  return (
    <div className="bg-molokai-navy text-white rounded-xl px-3 py-2.5 shadow-xl border border-white/10 text-xs">
      <p className="text-white/60 mb-1">Year {label}</p>
      <div className="space-y-0.5">
        <p>Projected: <span className="font-heading font-semibold text-molokai-gold">{formatCurrency(projected)}</span></p>
        <p>Contributions: <span className="text-white/80">{formatCurrency(contributions)}</span></p>
        <p>Growth: <span className="text-emerald-400">{formatCurrency(growth)}</span></p>
        {projected >= targetAmount ? (
          <p className="text-emerald-400 mt-1">✓ Goal reached</p>
        ) : (
          <p className="text-amber-400 mt-1">{formatCurrency(targetAmount - projected)} to go</p>
        )}
      </div>
    </div>
  )
}

export default function ProjectionChart({ data, targetAmount, compact = false }: ProjectionChartProps) {
  const maxValue = Math.max(
    ...data.map((d) => d.projected),
    targetAmount * 1.1
  )

  return (
    <div className={clsx(!compact && 'h-64', compact && 'h-40')}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 5, left: compact ? 0 : 10, bottom: 5 }}>
          <defs>
            <linearGradient id="projectedGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#C9A84C" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#C9A84C" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="contributionsGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0A1628" stopOpacity={0.2} />
              <stop offset="95%" stopColor="#0A1628" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          {!compact && (
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          )}
          <XAxis
            dataKey="year"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 10, fill: '#64748B', fontFamily: 'var(--font-inter)' }}
            interval={compact ? 'preserveStartEnd' : 0}
          />
          {!compact && (
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 10, fill: '#64748B' }}
              tickFormatter={formatCurrency}
              domain={[0, maxValue]}
              width={65}
            />
          )}
          <Tooltip content={(props) => <CustomTooltip {...props} targetAmount={targetAmount} />} />
          {targetAmount > 0 && (
            <ReferenceLine
              y={targetAmount}
              stroke="#C9A84C"
              strokeDasharray="6 3"
              strokeWidth={1.5}
              label={compact ? undefined : {
                value: `Target: ${formatCurrency(targetAmount)}`,
                position: 'insideTopRight',
                fill: '#C9A84C',
                fontSize: 10,
                fontFamily: 'var(--font-plus-jakarta)',
                fontWeight: '600',
              }}
            />
          )}
          <Area
            type="monotone"
            dataKey="contributions"
            stroke="#0A1628"
            strokeWidth={compact ? 1.5 : 2}
            fill="url(#contributionsGradient)"
            dot={false}
            activeDot={false}
            name="Contributions"
          />
          <Area
            type="monotone"
            dataKey="projected"
            stroke="#C9A84C"
            strokeWidth={compact ? 2 : 2.5}
            fill="url(#projectedGradient)"
            dot={false}
            activeDot={{ r: 4, fill: '#C9A84C', stroke: 'white', strokeWidth: 2 }}
            name="Projected"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
