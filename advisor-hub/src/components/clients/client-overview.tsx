'use client'

import { useClientPortfolio, useClientGoals, useClientCommunications, useClientActivity, useClientDocuments } from '@/hooks/use-clients'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import {
  formatCurrency,
  formatPct,
  formatDate,
  formatRelative,
  formatFileSize,
  getInitials,
  cn,
} from '@/lib/utils'
import type { Client } from '@/lib/api-client'
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  LineChart, Line, XAxis, YAxis, CartesianGrid, Legend,
} from 'recharts'
import { DocumentIcon, EnvelopeIcon, PhoneIcon, ChatBubbleLeftIcon, ArrowUpIcon, ArrowDownIcon } from '@heroicons/react/24/outline'

// ─── Overview Tab ─────────────────────────────────────────────────────────────

export function ClientOverviewTab({ client }: { client: Client }) {
  const { activity } = useClientActivity(client.id)
  const { goals } = useClientGoals(client.id)
  const { communications } = useClientCommunications(client.id)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Key Metrics */}
      <Card>
        <h3 className="font-heading font-bold text-molokai-navy mb-3">Key Information</h3>
        <dl className="space-y-3">
          {[
            { label: 'AUM', value: formatCurrency(client.aum) },
            { label: 'Risk Profile', value: client.riskProfile },
            { label: 'Status', value: client.onboardingStatus },
            { label: 'Last Contact', value: formatRelative(client.lastContact) },
            { label: 'Advisor', value: 'Your Account' },
            { label: 'Tags', value: client.tags.join(', ') || '—' },
          ].map(({ label, value }) => (
            <div key={label} className="flex items-center justify-between text-sm">
              <dt className="text-molokai-slate">{label}</dt>
              <dd className="font-medium text-molokai-navy text-right">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {/* Recent Goals */}
      <Card>
        <h3 className="font-heading font-bold text-molokai-navy mb-3">Goals</h3>
        <div className="space-y-3">
          {goals.map(goal => (
            <div key={goal.id}>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="font-medium text-molokai-navy">{goal.name}</span>
                <div className="flex items-center gap-2">
                  <span className="text-molokai-slate text-xs">{formatCurrency(goal.currentAmount, true)} / {formatCurrency(goal.targetAmount, true)}</span>
                  <Badge
                    variant={goal.status === 'on-track' ? 'success' : goal.status === 'achieved' ? 'gold' : 'warning'}
                    size="sm"
                  >
                    {goal.status === 'on-track' ? 'On Track' : goal.status === 'achieved' ? 'Achieved' : 'At Risk'}
                  </Badge>
                </div>
              </div>
              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={cn('h-full rounded-full transition-all', goal.status === 'at-risk' ? 'bg-amber-500' : 'bg-emerald-500')}
                  style={{ width: `${goal.progress}%` }}
                />
              </div>
              <div className="text-[10px] text-molokai-slate mt-0.5">
                {goal.progress.toFixed(1)}% complete · Target: {formatDate(goal.targetDate, 'MMM yyyy')}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Recent Communications */}
      <Card>
        <h3 className="font-heading font-bold text-molokai-navy mb-3">Recent Communications</h3>
        <div className="space-y-3">
          {communications.slice(0, 4).map(comm => {
            const TypeIcon = comm.type === 'email' ? EnvelopeIcon : comm.type === 'call' ? PhoneIcon : ChatBubbleLeftIcon
            return (
              <div key={comm.id} className="flex gap-3 items-start">
                <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                  <TypeIcon className="w-3.5 h-3.5 text-molokai-slate" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-molokai-navy truncate">{comm.subject}</span>
                    <Badge variant={comm.direction === 'inbound' ? 'info' : 'default'} size="sm">
                      {comm.direction === 'inbound' ? '← In' : '→ Out'}
                    </Badge>
                  </div>
                  <p className="text-xs text-molokai-slate truncate">{comm.preview}</p>
                  <span className="text-[10px] text-slate-400">{formatRelative(comm.date)}</span>
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      {/* Recent Agent Activity */}
      <Card>
        <h3 className="font-heading font-bold text-molokai-navy mb-3">Agent Activity</h3>
        <div className="space-y-3">
          {activity.slice(0, 5).map(item => (
            <div key={item.id} className="flex gap-3">
              <div className={cn(
                'w-7 h-7 rounded-full flex items-center justify-center text-[9px] font-bold shrink-0',
                item.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
                item.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                'bg-red-100 text-red-700'
              )}>
                {item.agentType.slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-molokai-navy">{item.action}</div>
                <p className="text-xs text-molokai-slate">{item.description}</p>
                <span className="text-[10px] text-slate-400">{formatRelative(item.timestamp)}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

// ─── Portfolio Tab ────────────────────────────────────────────────────────────

export function ClientPortfolioTab({ clientId }: { clientId: string }) {
  const { portfolio, isLoading } = useClientPortfolio(clientId)

  if (isLoading || !portfolio) {
    return <div className="skeleton h-64 rounded-xl" />
  }

  const COLORS = ['#0A1628', '#C9A84C', '#3B82F6', '#10B981', '#8B5CF6', '#94A3B8']

  return (
    <div className="space-y-5">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Value', value: formatCurrency(portfolio.totalValue) },
          { label: 'Cash Balance', value: formatCurrency(portfolio.cashBalance) },
          { label: 'Unrealized Gains', value: formatCurrency(portfolio.unrealizedGains) },
          { label: 'YTD Return', value: formatPct(portfolio.ytdReturn), positive: true },
        ].map(({ label, value, positive }) => (
          <div key={label} className="stat-card">
            <div className="stat-card-label">{label}</div>
            <div className={cn('stat-card-value text-lg', positive ? 'text-emerald-600' : '')}>{value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Allocation Chart */}
        <Card>
          <h3 className="font-heading font-bold text-molokai-navy mb-3">Allocation</h3>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={portfolio.allocation}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={80}
                dataKey="value"
                nameKey="category"
              >
                {portfolio.allocation.map((entry, index) => (
                  <Cell key={entry.category} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value: number) => [formatCurrency(value, true), '']}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-1.5 mt-2">
            {portfolio.allocation.map((item, i) => (
              <div key={item.category} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                  <span className="text-molokai-slate">{item.category}</span>
                </div>
                <span className="font-medium text-molokai-navy">{item.pct.toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Performance Chart */}
        <Card className="lg:col-span-2">
          <h3 className="font-heading font-bold text-molokai-navy mb-3">Performance History</h3>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={portfolio.performanceHistory} margin={{ top: 5, right: 5, bottom: 5, left: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
              <XAxis
                dataKey="date"
                tickFormatter={d => new Date(d).toLocaleDateString('en-US', { month: 'short' })}
                tick={{ fontSize: 11, fill: '#64748B' }}
              />
              <YAxis
                tickFormatter={v => `$${(v / 1_000_000).toFixed(1)}M`}
                tick={{ fontSize: 11, fill: '#64748B' }}
              />
              <Tooltip
                formatter={(v: number) => [formatCurrency(v, true), '']}
              />
              <Legend />
              <Line type="monotone" dataKey="value" name="Portfolio" stroke="#0A1628" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="benchmark" name="Benchmark" stroke="#C9A84C" strokeWidth={1.5} strokeDasharray="5 5" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Holdings Table */}
      <Card padding="none">
        <div className="p-5 border-b border-slate-100">
          <h3 className="font-heading font-bold text-molokai-navy">Holdings</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Ticker</th>
                <th>Name</th>
                <th className="text-right">Shares</th>
                <th className="text-right">Price</th>
                <th className="text-right">Value</th>
                <th className="text-right">Weight</th>
                <th className="text-right">Day Change</th>
              </tr>
            </thead>
            <tbody>
              {portfolio.holdings.map(h => (
                <tr key={h.ticker}>
                  <td className="font-bold text-molokai-navy">{h.ticker}</td>
                  <td className="text-molokai-slate">{h.name}</td>
                  <td className="text-right">{h.shares.toLocaleString()}</td>
                  <td className="text-right">{h.ticker === 'CASH' ? '—' : `$${h.price.toFixed(2)}`}</td>
                  <td className="text-right font-semibold">{formatCurrency(h.value)}</td>
                  <td className="text-right">{h.weight.toFixed(1)}%</td>
                  <td className="text-right">
                    {h.dayChangePct !== 0 ? (
                      <span className={cn('flex items-center justify-end gap-0.5', h.dayChangePct >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                        {h.dayChangePct >= 0 ? <ArrowUpIcon className="w-3 h-3" /> : <ArrowDownIcon className="w-3 h-3" />}
                        {Math.abs(h.dayChangePct).toFixed(2)}%
                      </span>
                    ) : <span className="text-molokai-slate">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

// ─── Documents Tab ────────────────────────────────────────────────────────────

export function ClientDocumentsTab({ clientId }: { clientId: string }) {
  const { documents, isLoading } = useClientDocuments(clientId)

  if (isLoading) {
    return <div className="skeleton h-40 rounded-xl" />
  }

  return (
    <Card padding="none">
      <table className="data-table">
        <thead>
          <tr>
            <th>Document</th>
            <th>Type</th>
            <th>Size</th>
            <th>Uploaded</th>
            <th>By</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {documents.map(doc => (
            <tr key={doc.id}>
              <td>
                <div className="flex items-center gap-2">
                  <DocumentIcon className="w-4 h-4 text-molokai-slate shrink-0" />
                  <span className="font-medium text-molokai-navy">{doc.name}</span>
                </div>
              </td>
              <td><Badge variant="default">{doc.type}</Badge></td>
              <td className="text-molokai-slate">{formatFileSize(doc.size)}</td>
              <td className="text-molokai-slate">{formatDate(doc.uploadedAt)}</td>
              <td className="text-molokai-slate text-xs">{doc.uploadedBy}</td>
              <td>
                <button className="text-xs text-molokai-gold hover:underline">Download</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

// ─── Activity Tab ─────────────────────────────────────────────────────────────

export function ClientActivityTab({ clientId }: { clientId: string }) {
  const { activity } = useClientActivity(clientId)

  return (
    <Card>
      <h3 className="font-heading font-bold text-molokai-navy mb-4">Audit Log</h3>
      <div className="space-y-4">
        {activity.map(item => (
          <div key={item.id} className="flex gap-4 pb-4 border-b border-slate-100 last:border-0 last:pb-0">
            <div className="text-xs text-molokai-slate min-w-[100px]">
              {formatDate(item.timestamp, 'MMM d, h:mm a')}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-0.5">
                <Badge variant={item.status === 'completed' ? 'success' : item.status === 'pending' ? 'warning' : 'danger'} size="sm">
                  {item.status}
                </Badge>
                <span className="text-xs font-semibold text-molokai-navy">{item.agentType}</span>
                <span className="text-xs text-molokai-slate">· {item.action}</span>
              </div>
              <p className="text-xs text-molokai-slate">{item.description}</p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}
