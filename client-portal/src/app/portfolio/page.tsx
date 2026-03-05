'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import AuthenticatedLayout from '@/app/layout/authenticated-layout'
import { usePortfolioSummary, usePortfolioHoldings, usePortfolioPerformance, usePortfolioAllocation } from '@/hooks/use-portfolio'
import { Card, CardHeader, StatCard } from '@/components/ui/card'
import HoldingsTable from '@/components/portfolio/holdings-table'
import AllocationChart from '@/components/portfolio/allocation-chart'
import PerformanceChart from '@/components/portfolio/performance-chart'
import { Skeleton } from '@/components/ui/loading'
import { ArrowPathIcon } from '@heroicons/react/24/outline'

const formatCurrency = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(v)

type Period = '1M' | '3M' | '6M' | 'YTD' | '1Y' | 'ALL'

export default function PortfolioPage() {
  const [period, setPeriod] = useState<Period>('1Y')

  const { data: summary, isLoading: summaryLoading } = usePortfolioSummary()
  const { data: holdings, isLoading: holdingsLoading } = usePortfolioHoldings()
  const { data: performance, isLoading: perfLoading } = usePortfolioPerformance(period)
  const { data: allocation, isLoading: allocLoading } = usePortfolioAllocation()

  return (
    <AuthenticatedLayout>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* Header Stats */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-2 sm:grid-cols-4 gap-4"
        >
          {summaryLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} height={100} className="rounded-xl" />
            ))
          ) : (
            <>
              <Card className="relative overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-molokai-navy to-molokai-navy-700" />
                <div className="relative z-10">
                  <p className="text-xs text-white/60 font-heading uppercase tracking-wider mb-1">Total Value</p>
                  <p className="font-heading font-bold text-2xl text-white">
                    {formatCurrency(summary?.totalValue || 0)}
                  </p>
                  <p className="text-xs text-molokai-gold font-body mt-1 flex items-center gap-1">
                    <ArrowPathIcon className="w-3 h-3" />
                    Updated just now
                  </p>
                </div>
              </Card>
              <StatCard
                label="Day Change"
                value={formatCurrency(summary?.dayChange || 0)}
                change={`${Math.abs(summary?.dayChangePercent || 0).toFixed(2)}%`}
                changePositive={(summary?.dayChange || 0) >= 0}
              />
              <StatCard
                label="YTD Return"
                value={formatCurrency(summary?.ytdReturn || 0)}
                change={`${Math.abs(summary?.ytdReturnPercent || 0).toFixed(2)}%`}
                changePositive={(summary?.ytdReturn || 0) >= 0}
              />
              <StatCard
                label="Total Gain/Loss"
                value={formatCurrency(summary?.totalGainLoss || 0)}
                change={`${Math.abs(summary?.totalGainLossPercent || 0).toFixed(2)}%`}
                changePositive={(summary?.totalGainLoss || 0) >= 0}
              />
            </>
          )}
        </motion.div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Performance Chart (3/5) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="lg:col-span-3"
          >
            <Card>
              <CardHeader title="Portfolio Performance" subtitle="vs. S&P 500 benchmark" />
              <PerformanceChart
                data={performance || []}
                period={period}
                onPeriodChange={(p) => setPeriod(p as Period)}
                loading={perfLoading}
              />
            </Card>
          </motion.div>

          {/* Allocation Chart (2/5) */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="lg:col-span-2"
          >
            <Card>
              <CardHeader title="Asset Allocation" subtitle="By asset class" />
              <AllocationChart data={allocation || []} loading={allocLoading} />
            </Card>
          </motion.div>
        </div>

        {/* Sector Breakdown */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <Card>
            <CardHeader title="Sector Breakdown" subtitle="Portfolio exposure by sector" />
            {holdingsLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="space-y-1">
                    <Skeleton height={12} width="30%" />
                    <Skeleton height={8} />
                  </div>
                ))}
              </div>
            ) : (() => {
              // Compute sector weights
              const sectorMap: Record<string, number> = {}
              const total = holdings?.reduce((sum, h) => sum + h.marketValue, 0) || 1
              holdings?.forEach((h) => {
                sectorMap[h.sector] = (sectorMap[h.sector] || 0) + h.marketValue
              })
              const sectors = Object.entries(sectorMap).sort((a, b) => b[1] - a[1])
              const SECTOR_COLORS: Record<string, string> = {
                Technology: '#0A1628', Financials: '#163063', 'Broad Market': '#C9A84C',
                Bonds: '#E2C47A', 'Real Estate': '#64748B', Gold: '#A8862E',
                REIT: '#94A3B8', International: '#0D1F3C', 'Private RE': '#102550',
              }
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-3">
                  {sectors.map(([sector, value]) => {
                    const pct = (value / total) * 100
                    return (
                      <div key={sector}>
                        <div className="flex justify-between text-xs font-body mb-1.5">
                          <span className="text-molokai-navy font-medium">{sector}</span>
                          <span className="text-molokai-slate">{pct.toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 bg-molokai-off-white rounded-full overflow-hidden border border-molokai-border/50">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.6, delay: 0.1 }}
                            className="h-full rounded-full"
                            style={{ backgroundColor: SECTOR_COLORS[sector] || '#64748B' }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })()}
          </Card>
        </motion.div>

        {/* Holdings Table */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
        >
          <Card noPadding>
            <div className="px-6 pt-5 pb-4 border-b border-molokai-border">
              <h3 className="font-heading font-semibold text-molokai-navy">Holdings</h3>
              <p className="text-xs text-molokai-slate font-body mt-0.5">
                {holdings?.length || 0} positions · Prices delayed 15 minutes
              </p>
            </div>
            <div className="p-6">
              <HoldingsTable holdings={holdings || []} loading={holdingsLoading} />
            </div>
          </Card>
        </motion.div>
      </div>
    </AuthenticatedLayout>
  )
}
