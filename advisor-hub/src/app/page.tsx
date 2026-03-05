'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowTrendingUpIcon,
  UsersIcon,
  CheckCircleIcon,
  BanknotesIcon,
  CpuChipIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  ChevronRightIcon,
  CalendarIcon,
} from '@heroicons/react/24/outline'
import { MOCK_DASHBOARD } from '@/lib/mock-data'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  formatCurrency,
  formatRelative,
  formatTime,
  getMeetingTypeLabel,
  cn,
} from '@/lib/utils'

const dashboard = MOCK_DASHBOARD

function StatCard({
  label,
  value,
  icon: Icon,
  delta,
  deltaLabel,
  positive,
  accent,
  children,
}: {
  label: string
  value: string
  icon: React.ComponentType<{ className?: string }>
  delta?: string
  deltaLabel?: string
  positive?: boolean
  accent?: string
  children?: React.ReactNode
}) {
  return (
    <div className="stat-card">
      <div className="flex items-start justify-between mb-2">
        <div className="stat-card-label">{label}</div>
        <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center', accent || 'bg-slate-100')}>
          <Icon className={cn('w-5 h-5', accent ? 'text-white' : 'text-molokai-slate')} />
        </div>
      </div>
      <div className="stat-card-value">{value}</div>
      {delta && (
        <div className={cn('stat-card-delta', positive ? 'text-emerald-600' : 'text-red-600')}>
          {positive ? '↑' : '↓'} {delta} <span className="text-molokai-slate">{deltaLabel}</span>
        </div>
      )}
      {children}
    </div>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const aiPct = (dashboard.aiCostMtd / dashboard.aiCostLimit) * 100

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h1 className="font-heading font-bold text-2xl text-molokai-navy">Dashboard</h1>
        <p className="text-sm text-molokai-slate mt-1">
          Friday, February 27, 2026 · Good morning
        </p>
      </div>

      {/* Critical Alerts */}
      {(dashboard.complianceAlerts.critical > 0 || dashboard.urgentApprovals > 0) && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ExclamationTriangleIcon className="w-5 h-5 text-red-600 shrink-0" />
            <div>
              <span className="font-semibold text-red-800 text-sm">Immediate attention required: </span>
              <span className="text-red-700 text-sm">
                {dashboard.complianceAlerts.critical > 0 && `${dashboard.complianceAlerts.critical} critical compliance flag${dashboard.complianceAlerts.critical > 1 ? 's' : ''}`}
                {dashboard.complianceAlerts.critical > 0 && dashboard.urgentApprovals > 0 && ', '}
                {dashboard.urgentApprovals > 0 && `${dashboard.urgentApprovals} urgent approval${dashboard.urgentApprovals > 1 ? 's' : ''} expiring soon`}
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="danger" size="xs" onClick={() => router.push('/compliance')}>
              View Flags
            </Button>
            <Button variant="secondary" size="xs" onClick={() => router.push('/approvals')}>
              Approvals
            </Button>
          </div>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatCard
          label="Total AUM"
          value={formatCurrency(dashboard.totalAum, true)}
          icon={BanknotesIcon}
          delta="8.4%"
          deltaLabel="YTD"
          positive={true}
          accent="bg-molokai-navy"
        />
        <StatCard
          label="Clients"
          value={String(dashboard.clientCount)}
          icon={UsersIcon}
          delta="1"
          deltaLabel="this month"
          positive={true}
        />
        <StatCard
          label="Pending Approvals"
          value={String(dashboard.pendingApprovals)}
          icon={CheckCircleIcon}
          accent={dashboard.urgentApprovals > 0 ? 'bg-red-500' : undefined}
        >
          {dashboard.urgentApprovals > 0 && (
            <div className="stat-card-delta text-red-600">
              ⚠ {dashboard.urgentApprovals} urgent
            </div>
          )}
        </StatCard>
        <StatCard
          label="Monthly Revenue"
          value={formatCurrency(dashboard.monthlyRevenue, true)}
          icon={ArrowTrendingUpIcon}
          delta="12.5%"
          deltaLabel="vs. Jan"
          positive={true}
          accent="bg-emerald-600"
        />
        <StatCard
          label="AI Cost MTD"
          value={`$${dashboard.aiCostMtd.toFixed(2)}`}
          icon={CpuChipIcon}
        >
          <div className="mt-2">
            <div className="flex justify-between text-xs text-molokai-slate mb-1">
              <span>Budget</span>
              <span className={aiPct >= 80 ? 'text-amber-600 font-semibold' : ''}>${dashboard.aiCostLimit}</span>
            </div>
            <div className="usage-bar">
              <div
                className={cn(
                  'usage-bar-fill',
                  aiPct >= 90 ? 'danger' : aiPct >= 70 ? 'warning' : 'safe'
                )}
                style={{ width: `${aiPct.toFixed(0)}%` }}
              />
            </div>
          </div>
        </StatCard>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's Meetings */}
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-heading font-bold text-molokai-navy">Today&apos;s Meetings</h2>
              <p className="text-xs text-molokai-slate">{dashboard.todaysMeetings.length} scheduled today</p>
            </div>
            <Link href="/meetings">
              <Button variant="ghost" size="xs" icon={<ChevronRightIcon className="w-3.5 h-3.5" />} iconPosition="right">
                View All
              </Button>
            </Link>
          </div>

          {dashboard.todaysMeetings.length === 0 ? (
            <div className="text-center py-8 text-molokai-slate text-sm">
              <CalendarIcon className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              No meetings today
            </div>
          ) : (
            <div className="space-y-3">
              {dashboard.todaysMeetings.map(meeting => {
                const prepColors = {
                  ready: 'text-emerald-600 bg-emerald-50',
                  'in-progress': 'text-amber-600 bg-amber-50',
                  'not-started': 'text-slate-400 bg-slate-50',
                }
                const prepLabels = {
                  ready: 'Prep Ready',
                  'in-progress': 'Generating...',
                  'not-started': 'No Prep',
                }

                return (
                  <div
                    key={meeting.id}
                    className="flex items-center gap-4 p-3 rounded-lg border border-slate-100 hover:border-slate-200 hover:bg-slate-50 transition-all cursor-pointer"
                    onClick={() => router.push('/meetings')}
                  >
                    <div className="text-center min-w-[48px]">
                      <div className="text-xs font-bold text-molokai-navy">{formatTime(meeting.startTime)}</div>
                      <div className="text-[10px] text-molokai-slate">{meeting.location?.split(' ')[0]}</div>
                    </div>
                    <div className="w-px h-10 bg-slate-200" />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm text-molokai-navy truncate">{meeting.clientName}</div>
                      <div className="text-xs text-molokai-slate">{getMeetingTypeLabel(meeting.type)}</div>
                    </div>
                    <div className={cn('text-[11px] font-semibold px-2 py-0.5 rounded-full', prepColors[meeting.prepStatus])}>
                      {prepLabels[meeting.prepStatus]}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Quick Actions */}
          <div className="mt-4 pt-4 border-t border-slate-100">
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="justify-start text-xs"
                onClick={() => router.push('/meetings')}
                icon={<CalendarIcon className="w-3.5 h-3.5" />}
              >
                Prep Next Meeting
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="justify-start text-xs"
                onClick={() => router.push('/approvals')}
                icon={<CheckCircleIcon className="w-3.5 h-3.5" />}
              >
                Review Approvals
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="justify-start text-xs"
                onClick={() => router.push('/compliance')}
                icon={<ExclamationTriangleIcon className="w-3.5 h-3.5" />}
              >
                Compliance Flags
              </Button>
            </div>
          </div>
        </Card>

        {/* Compliance Summary */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading font-bold text-molokai-navy">Compliance</h2>
            <Link href="/compliance">
              <Button variant="ghost" size="xs">View All</Button>
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2 mb-4">
            {[
              { label: 'Critical', count: dashboard.complianceAlerts.critical, color: 'bg-red-50 border-red-200 text-red-700', dotColor: 'bg-red-500' },
              { label: 'High', count: dashboard.complianceAlerts.high, color: 'bg-orange-50 border-orange-200 text-orange-700', dotColor: 'bg-orange-500' },
              { label: 'Medium', count: dashboard.complianceAlerts.medium, color: 'bg-amber-50 border-amber-200 text-amber-700', dotColor: 'bg-amber-500' },
              { label: 'Low', count: dashboard.complianceAlerts.low, color: 'bg-emerald-50 border-emerald-200 text-emerald-700', dotColor: 'bg-emerald-500' },
            ].map(({ label, count, color, dotColor }) => (
              <div key={label} className={cn('rounded-lg border px-3 py-2 flex items-center gap-2', color)}>
                <span className={cn('w-2 h-2 rounded-full shrink-0', dotColor)} />
                <div>
                  <div className="text-lg font-bold leading-none">{count}</div>
                  <div className="text-[10px] font-medium opacity-80">{label}</div>
                </div>
              </div>
            ))}
          </div>

          {dashboard.complianceAlerts.critical > 0 && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-xs font-semibold text-red-700">⚠ Critical flag requires immediate action</p>
              <p className="text-xs text-red-600 mt-1">Performance guarantee language detected in pending email draft</p>
              <Button
                variant="danger"
                size="xs"
                className="mt-2"
                onClick={() => router.push('/compliance')}
              >
                Review Now
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Pending Approvals + Activity Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Approvals */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-heading font-bold text-molokai-navy">Pending Approvals</h2>
              <p className="text-xs text-molokai-slate">{dashboard.pendingApprovals} items need your review</p>
            </div>
            <Link href="/approvals">
              <Button variant="gold" size="xs">Review All</Button>
            </Link>
          </div>
          <div className="space-y-2">
            {[
              { label: 'Rebalancing email — H. Whitfield', type: 'Email Draft', priority: 'urgent', agent: 'EmailDraftAgent' },
              { label: 'Trust distribution reply — R. Castellano', type: 'Client Reply', priority: 'urgent', agent: 'ClientResponseAgent' },
              { label: 'Risk tolerance update — P. Mehta-Sharma', type: 'CRM Update', priority: 'normal', agent: 'CRMUpdateAgent' },
              { label: 'Welcome packet — S. Okonkwo', type: 'Email', priority: 'normal', agent: 'OnboardingAgent' },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-200 cursor-pointer" onClick={() => router.push('/approvals')}>
                <div className={cn(
                  'w-1.5 h-8 rounded-full shrink-0',
                  item.priority === 'urgent' ? 'bg-red-500' : 'bg-molokai-gold'
                )} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-molokai-navy truncate">{item.label}</div>
                  <div className="text-xs text-molokai-slate">{item.type} · {item.agent}</div>
                </div>
                {item.priority === 'urgent' && (
                  <Badge variant="critical" size="sm">Urgent</Badge>
                )}
              </div>
            ))}
          </div>
        </Card>

        {/* Activity Feed */}
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading font-bold text-molokai-navy">Recent Activity</h2>
            <span className="text-xs text-molokai-slate">Live feed</span>
          </div>
          <div className="space-y-4">
            {dashboard.recentActivity.map(item => (
              <div key={item.id} className="flex gap-3">
                <div className="mt-0.5">
                  <div className={cn(
                    'w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0',
                    item.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
                    item.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                    'bg-red-100 text-red-700'
                  )}>
                    {item.agentType.slice(0, 2).toUpperCase()}
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-molokai-navy">{item.action}</span>
                    <span className="text-[11px] text-molokai-slate shrink-0 flex items-center gap-1">
                      <ClockIcon className="w-3 h-3" />
                      {formatRelative(item.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-molokai-slate mt-0.5 leading-relaxed">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}
