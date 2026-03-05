'use client'

import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend
} from 'recharts'
import type { AllocationData } from '@/lib/api-client'
import { Spinner } from '@/components/ui/loading'

interface AllocationChartProps {
  data: AllocationData[]
  loading?: boolean
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v)

const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ name: string; value: number; payload: AllocationData }> }) => {
  if (!active || !payload?.[0]) return null
  const item = payload[0].payload
  return (
    <div className="bg-molokai-navy text-white rounded-xl px-4 py-3 shadow-xl border border-white/10 text-sm">
      <p className="font-heading font-semibold">{item.name}</p>
      <p className="text-molokai-gold font-body mt-0.5">{formatCurrency(item.value)}</p>
      <p className="text-white/60 font-body text-xs">{item.percentage.toFixed(1)}% of portfolio</p>
    </div>
  )
}

const CustomLabel = ({
  cx, cy, midAngle, innerRadius, outerRadius, percentage
}: {
  cx: number; cy: number; midAngle: number; innerRadius: number; outerRadius: number; percentage: number
}) => {
  if (percentage < 5) return null
  const RADIAN = Math.PI / 180
  const radius = innerRadius + (outerRadius - innerRadius) * 0.5
  const x = cx + radius * Math.cos(-midAngle * RADIAN)
  const y = cy + radius * Math.sin(-midAngle * RADIAN)

  return (
    <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight="600" fontFamily="var(--font-plus-jakarta)">
      {`${percentage.toFixed(0)}%`}
    </text>
  )
}

export default function AllocationChart({ data, loading }: AllocationChartProps) {
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Spinner size="lg" />
      </div>
    )
  }

  const total = data.reduce((sum, d) => sum + d.value, 0)

  return (
    <div className="flex flex-col md:flex-row items-center gap-6">
      {/* Donut Chart */}
      <div className="w-full md:w-56 h-56 flex-shrink-0 relative">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={68}
              outerRadius={100}
              paddingAngle={2}
              dataKey="value"
              labelLine={false}
              label={CustomLabel as any}
            >
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.color}
                  stroke="white"
                  strokeWidth={2}
                />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        {/* Center label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <p className="text-xs text-molokai-slate font-body">Total</p>
          <p className="text-lg font-heading font-bold text-molokai-navy">
            {formatCurrency(total)}
          </p>
        </div>
      </div>

      {/* Legend */}
      <div className="flex-1 w-full space-y-2.5">
        {data.map((item) => (
          <div key={item.name} className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <p className="text-sm font-body text-molokai-navy truncate">{item.name}</p>
                <p className="text-sm font-heading font-semibold text-molokai-navy ml-2 flex-shrink-0">
                  {item.percentage.toFixed(1)}%
                </p>
              </div>
              {/* Progress bar */}
              <div className="mt-1 h-1.5 bg-molokai-border rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${item.percentage}%`, backgroundColor: item.color }}
                />
              </div>
              <p className="text-xs text-molokai-slate-light font-body mt-0.5">
                {formatCurrency(item.value)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
