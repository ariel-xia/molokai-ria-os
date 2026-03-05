'use client'

import { useUsageSummary } from '@/hooks/use-usage'
import { cn } from '@/lib/utils'
import Link from 'next/link'

export function UsageIndicator() {
  const { cost, limit, pct, level, isLoading } = useUsageSummary()

  if (isLoading) {
    return <div className="skeleton w-32 h-8 rounded-lg" />
  }

  const barColor =
    level === 'danger' ? 'bg-red-500' :
    level === 'warning' ? 'bg-amber-500' :
    'bg-emerald-500'

  const textColor =
    level === 'danger' ? 'text-red-600' :
    level === 'warning' ? 'text-amber-600' :
    'text-emerald-600'

  return (
    <Link
      href="/settings"
      className="flex items-center gap-3 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors group"
      title={`AI Usage: $${cost.toFixed(2)} of $${limit}/mo`}
    >
      {/* Label */}
      <div className="text-right hidden lg:block">
        <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide leading-none mb-0.5">
          AI Cost MTD
        </div>
        <div className={cn('text-xs font-bold', textColor, 'leading-none')}>
          ${cost.toFixed(2)} / ${limit}
        </div>
      </div>

      {/* Bar */}
      <div className="w-20 hidden sm:block">
        <div className="usage-bar">
          <div
            className={cn('usage-bar-fill', barColor)}
            style={{ width: `${Math.min(100, pct).toFixed(1)}%` }}
          />
        </div>
        <div className="text-[10px] text-slate-400 mt-0.5 text-right">{pct.toFixed(0)}%</div>
      </div>

      {/* Mobile: just show icon */}
      <div className="block sm:hidden">
        <span className={cn('text-xs font-bold', textColor)}>${cost.toFixed(0)}</span>
      </div>

      {level === 'danger' && (
        <span className="text-red-500 text-xs">⚠</span>
      )}
    </Link>
  )
}
