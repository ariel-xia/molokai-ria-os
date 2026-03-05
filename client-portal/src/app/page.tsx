'use client'

import { useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { format } from 'date-fns'
import AuthenticatedLayout from '@/app/layout/authenticated-layout'
import { useAuth } from '@/lib/auth-provider'
import { usePortfolioSummary } from '@/hooks/use-portfolio'
import { Card, CardHeader, StatCard } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge, GoalStatusBadge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/loading'
import {
  ChatBubbleLeftRightIcon,
  DocumentArrowUpIcon,
  ChartPieIcon,
  ArrowTrendingUpIcon,
  ArrowTrendingDownIcon,
  CalendarDaysIcon,
  ClockIcon,
} from '@heroicons/react/24/outline'

const formatCurrency = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)
const formatCurrencyFull = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(v)

// Mock data
const MOCK_ACTIVITY = [
  { id: '1', type: 'dividend', description: 'Dividend received — VTI', amount: 1247.83, date: new Date(Date.now() - 3 * 86400000) },
  { id: '2', type: 'contribution', description: 'Monthly contribution processed', amount: 5000.00, date: new Date(Date.now() - 10 * 86400000) },
  { id: '3', type: 'fee', description: 'Advisory fee — February 2026', amount: -892.50, date: new Date(Date.now() - 15 * 86400000) },
  { id: '4', type: 'rebalance', description: 'Portfolio rebalanced', amount: 0, date: new Date(Date.now() - 20 * 86400000) },
  { id: '5', type: 'document', description: 'Q4 2025 Statement available', amount: 0, date: new Date(Date.now() - 25 * 86400000) },
]

const MOCK_GOALS = [
  { id: '1', name: 'Retirement Fund', type: 'retirement', progress: 63.3, status: 'on_track' as const, target: 4500000, current: 2847391 },
  { id: '2', name: 'Education Fund', type: 'education', progress: 35.6, status: 'behind' as const, target: 350000, current: 124500 },
  { id: '3', name: 'Lake House', type: 'home', progress: 41.6, status: 'on_track' as const, target: 450000, current: 187000 },
]

const MOCK_MEETINGS = [
  {
    id: '1',
    title: 'Annual Portfolio Review',
    advisor: 'Michael Chen',
    date: new Date(Date.now() + 4 * 86400000),
    type: 'Video Call',
  },
  {
    id: '2',
    title: 'Tax Planning Discussion',
    advisor: 'Michael Chen',
    date: new Date(Date.now() + 18 * 86400000),
    type: 'Video Call',
  },
]

const ACTIVITY_ICONS: Record<string, string> = {
  dividend: '💰',
  contribution: '📈',
  fee: '💳',
  rebalance: '⚖️',
  document: '📄',
}

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.08 }
  }
}

const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0 }
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { data: summary, isLoading } = usePortfolioSummary()

  return (
    <AuthenticatedLayout>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        {/* Welcome Header */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start justify-between"
        >
          <div>
            <h1 className="font-heading font-bold text-2xl text-molokai-navy">
              Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'},{' '}
              <span className="text-molokai-gold">{user?.firstName || 'Client'}</span>
            </h1>
            <p className="text-molokai-slate font-body text-sm mt-0.5">
              {format(new Date(), 'EEEE, MMMM d, yyyy')} · Portfolio last updated 15 min ago
            </p>
          </div>
          <div className="hidden md:flex items-center gap-3">
            <Link href="/chat">
              <Button variant="gold" leftIcon={<ChatBubbleLeftRightIcon className="w-4 h-4" />}>
                Chat with AI
              </Button>
            </Link>
          </div>
        </motion.div>

        {/* Portfolio Summary Cards */}
        <motion.div
          variants={container}
          initial="hidden"
          animate="show"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <motion.div variants={item}>
            {isLoading ? <Skeleton height={108} className="rounded-xl" /> : (
              <Card className="relative overflow-hidden">
                <div className="absolute top-0 right-0 w-24 h-24 bg-molokai-gold/5 rounded-bl-full" />
                <p className="molokai-label mb-1.5">Total Portfolio</p>
                <p className="font-heading font-bold text-3xl text-molokai-navy">
                  {formatCurrency(summary?.totalValue || 0)}
                </p>
                <p className="text-xs text-molokai-slate font-body mt-1">As of today</p>
              </Card>
            )}
          </motion.div>

          <motion.div variants={item}>
            {isLoading ? <Skeleton height={108} className="rounded-xl" /> : (
              <StatCard
                label="Day Change"
                value={formatCurrencyFull(summary?.dayChange || 0)}
                change={`${Math.abs(summary?.dayChangePercent || 0).toFixed(2)}%`}
                changePositive={(summary?.dayChange || 0) >= 0}
              />
            )}
          </motion.div>

          <motion.div variants={item}>
            {isLoading ? <Skeleton height={108} className="rounded-xl" /> : (
              <StatCard
                label="YTD Return"
                value={formatCurrencyFull(summary?.ytdReturn || 0)}
                change={`${Math.abs(summary?.ytdReturnPercent || 0).toFixed(2)}%`}
                changePositive={(summary?.ytdReturn || 0) >= 0}
              />
            )}
          </motion.div>

          <motion.div variants={item}>
            {isLoading ? <Skeleton height={108} className="rounded-xl" /> : (
              <StatCard
                label="Total Gain/Loss"
                value={formatCurrency(summary?.totalGainLoss || 0)}
                change={`${Math.abs(summary?.totalGainLossPercent || 0).toFixed(2)}%`}
                changePositive={(summary?.totalGainLoss || 0) >= 0}
              />
            )}
          </motion.div>
        </motion.div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Activity + Goals */}
          <div className="lg:col-span-2 space-y-6">
            {/* Recent Activity */}
            <motion.div variants={item} initial="hidden" animate="show">
              <Card>
                <CardHeader
                  title="Recent Activity"
                  subtitle="Latest account transactions and updates"
                  action={
                    <Link href="/portfolio">
                      <Button variant="ghost" size="sm">View All</Button>
                    </Link>
                  }
                />
                <div className="space-y-1 -mx-1">
                  {MOCK_ACTIVITY.map((activity) => (
                    <div
                      key={activity.id}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-molokai-off-white transition-colors"
                    >
                      <div className="w-8 h-8 rounded-lg bg-molokai-off-white flex items-center justify-center text-base flex-shrink-0">
                        {ACTIVITY_ICONS[activity.type]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-body text-molokai-navy">{activity.description}</p>
                        <p className="text-xs text-molokai-slate-light font-body">
                          {format(activity.date, 'MMM d, yyyy')}
                        </p>
                      </div>
                      {activity.amount !== 0 && (
                        <p className={`text-sm font-heading font-semibold flex-shrink-0 ${
                          activity.amount > 0 ? 'text-molokai-success' : 'text-molokai-danger'
                        }`}>
                          {activity.amount > 0 ? '+' : ''}{formatCurrencyFull(activity.amount)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            </motion.div>

            {/* Goals */}
            <motion.div variants={item} initial="hidden" animate="show" transition={{ delay: 0.1 }}>
              <Card>
                <CardHeader
                  title="Goal Progress"
                  subtitle="Track your financial milestones"
                  action={
                    <Link href="/goals">
                      <Button variant="ghost" size="sm">Manage</Button>
                    </Link>
                  }
                />
                <div className="space-y-4">
                  {MOCK_GOALS.map((goal) => (
                    <div key={goal.id}>
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-heading font-medium text-molokai-navy">{goal.name}</p>
                          <GoalStatusBadge status={goal.status} />
                        </div>
                        <span className="text-xs text-molokai-slate font-body">
                          {formatCurrency(goal.current)} / {formatCurrency(goal.target)}
                        </span>
                      </div>
                      <div className="h-2 bg-molokai-off-white rounded-full overflow-hidden border border-molokai-border/50">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${goal.progress}%` }}
                          transition={{ duration: 0.8, delay: 0.2 }}
                          className={`h-full rounded-full ${
                            goal.status === 'on_track' ? 'bg-molokai-success' :
                            goal.status === 'behind' ? 'bg-molokai-warning' :
                            'bg-molokai-danger'
                          }`}
                        />
                      </div>
                      <p className="text-xs text-molokai-slate-light font-body mt-1 text-right">
                        {goal.progress.toFixed(1)}% complete
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            </motion.div>
          </div>

          {/* Right: Quick Actions + Meetings */}
          <div className="space-y-6">
            {/* Quick Actions */}
            <motion.div variants={item} initial="hidden" animate="show" transition={{ delay: 0.15 }}>
              <Card>
                <CardHeader title="Quick Actions" />
                <div className="space-y-2">
                  {[
                    { href: '/chat', icon: ChatBubbleLeftRightIcon, label: 'Chat with Advisor AI', desc: 'Ask about your portfolio' },
                    { href: '/documents', icon: DocumentArrowUpIcon, label: 'Upload Document', desc: 'Add to your vault' },
                    { href: '/portfolio', icon: ChartPieIcon, label: 'View Portfolio', desc: 'Holdings & performance' },
                  ].map((action) => (
                    <Link
                      key={action.href}
                      href={action.href}
                      className="flex items-center gap-3 px-3 py-3 rounded-xl border border-molokai-border hover:border-molokai-gold/40 hover:bg-molokai-gold/5 transition-all group"
                    >
                      <div className="w-9 h-9 rounded-lg bg-molokai-off-white group-hover:bg-molokai-gold/10 flex items-center justify-center transition-colors flex-shrink-0">
                        <action.icon className="w-5 h-5 text-molokai-navy group-hover:text-molokai-gold transition-colors" />
                      </div>
                      <div>
                        <p className="text-sm font-heading font-medium text-molokai-navy">{action.label}</p>
                        <p className="text-xs text-molokai-slate font-body">{action.desc}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </Card>
            </motion.div>

            {/* Upcoming Meetings */}
            <motion.div variants={item} initial="hidden" animate="show" transition={{ delay: 0.2 }}>
              <Card>
                <CardHeader
                  title="Upcoming Meetings"
                  action={
                    <Link href="/chat">
                      <Button variant="ghost" size="sm">Schedule</Button>
                    </Link>
                  }
                />
                <div className="space-y-3">
                  {MOCK_MEETINGS.map((meeting) => (
                    <div
                      key={meeting.id}
                      className="flex items-start gap-3 p-3 rounded-xl bg-molokai-off-white border border-molokai-border"
                    >
                      <div className="w-10 h-10 rounded-lg bg-molokai-navy flex flex-col items-center justify-center flex-shrink-0">
                        <span className="text-molokai-gold text-xs font-heading font-bold leading-none">
                          {format(meeting.date, 'MMM').toUpperCase()}
                        </span>
                        <span className="text-white text-sm font-heading font-bold leading-none mt-0.5">
                          {format(meeting.date, 'd')}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-heading font-medium text-molokai-navy leading-tight">
                          {meeting.title}
                        </p>
                        <p className="text-xs text-molokai-slate font-body mt-0.5">
                          with {meeting.advisor}
                        </p>
                        <div className="flex items-center gap-1 mt-1.5">
                          <CalendarDaysIcon className="w-3 h-3 text-molokai-slate-light" />
                          <span className="text-xs text-molokai-slate-light font-body">
                            {format(meeting.date, 'EEEE, MMM d')}
                          </span>
                          <Badge variant="default" size="sm" className="ml-1">{meeting.type}</Badge>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </motion.div>
          </div>
        </div>
      </div>
    </AuthenticatedLayout>
  )
}
