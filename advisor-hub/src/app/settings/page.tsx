'use client'

import { useState } from 'react'
import { useUsage, useUsageBreakdown } from '@/hooks/use-usage'
import { useAuth } from '@/lib/auth-provider'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts'
import { formatDate, cn } from '@/lib/utils'

const COLORS = ['#0A1628', '#C9A84C', '#3B82F6', '#10B981', '#8B5CF6', '#F59E0B']

export default function SettingsPage() {
  const { advisor } = useAuth()
  const { currentMonth, trend } = useUsage()
  const { byAgent, byDay } = useUsageBreakdown()
  const [activeSection, setActiveSection] = useState('profile')
  const [notifPrefs, setNotifPrefs] = useState({
    urgentApprovals: true,
    complianceCritical: true,
    meetingReminder: true,
    weeklyReport: false,
    aiCostAlert: true,
  })

  const aiPct = currentMonth ? (currentMonth.cost / currentMonth.limit) * 100 : 0

  const sections = [
    { key: 'profile', label: 'Profile' },
    { key: 'notifications', label: 'Notifications' },
    { key: 'ai-usage', label: 'AI Usage' },
  ]

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="font-heading font-bold text-2xl text-molokai-navy">Settings</h1>
        <p className="text-sm text-molokai-slate mt-1">Manage your account and preferences</p>
      </div>

      {/* Section Nav */}
      <div className="border-b border-slate-200">
        <nav className="flex gap-0 -mb-px">
          {sections.map(s => (
            <button
              key={s.key}
              onClick={() => setActiveSection(s.key)}
              className={cn(
                'px-4 py-2.5 text-sm font-medium border-b-2 transition-all',
                activeSection === s.key
                  ? 'border-molokai-gold text-molokai-navy'
                  : 'border-transparent text-molokai-slate hover:text-molokai-navy hover:border-slate-300'
              )}
            >
              {s.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Profile Section */}
      {activeSection === 'profile' && (
        <div className="space-y-5 animate-fade-in">
          <Card>
            <h2 className="font-heading font-bold text-molokai-navy mb-4">Advisor Profile</h2>
            <div className="flex items-start gap-5 mb-6">
              <div className="w-16 h-16 rounded-full bg-molokai-navy flex items-center justify-center shrink-0">
                <span className="font-heading font-bold text-molokai-gold text-xl">
                  {advisor?.displayName?.slice(0, 2).toUpperCase() || 'AD'}
                </span>
              </div>
              <div className="flex-1">
                <div className="font-heading font-bold text-lg text-molokai-navy">{advisor?.displayName || 'Advisor'}</div>
                <div className="text-sm text-molokai-slate">{advisor?.email}</div>
                <div className="flex gap-2 mt-2">
                  <Badge variant="gold" size="sm">{advisor?.role || 'ADVISOR'}</Badge>
                  <Badge variant="default" size="sm">{advisor?.firmName || 'Molokai RIA'}</Badge>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Display Name"
                defaultValue={advisor?.displayName || ''}
                readOnly
              />
              <Input
                label="Email"
                defaultValue={advisor?.email || ''}
                readOnly
              />
              <Input
                label="Rep / CRD Number"
                defaultValue={advisor?.repId || ''}
                readOnly
              />
              <Input
                label="Firm"
                defaultValue={advisor?.firmName || 'Molokai RIA'}
                readOnly
              />
              <Input
                label="Registration Number"
                defaultValue={advisor?.registrationNumber || ''}
                readOnly
              />
            </div>

            <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-molokai-slate">
              Profile information is synced from Microsoft Entra ID. To update, contact your system administrator.
            </div>
          </Card>
        </div>
      )}

      {/* Notifications Section */}
      {activeSection === 'notifications' && (
        <div className="space-y-4 animate-fade-in">
          <Card>
            <h2 className="font-heading font-bold text-molokai-navy mb-4">Notification Preferences</h2>
            <div className="space-y-4">
              {[
                { key: 'urgentApprovals', label: 'Urgent Approval Alerts', description: 'Notify when urgent approvals need immediate action', channel: 'Email + In-App' },
                { key: 'complianceCritical', label: 'Critical Compliance Flags', description: 'Immediate alerts for critical compliance issues', channel: 'Email + SMS + In-App' },
                { key: 'meetingReminder', label: 'Meeting Reminders', description: '30-minute reminder before each meeting (with prep status)', channel: 'In-App' },
                { key: 'weeklyReport', label: 'Weekly Performance Report', description: 'AI-generated summary of the week\'s activity and metrics', channel: 'Email' },
                { key: 'aiCostAlert', label: 'AI Cost Threshold Alert', description: 'Alert when monthly AI spend reaches 80% of budget', channel: 'Email + In-App' },
              ].map(({ key, label, description, channel }) => (
                <div key={key} className="flex items-center justify-between py-3 border-b border-slate-100 last:border-0">
                  <div>
                    <div className="text-sm font-semibold text-molokai-navy">{label}</div>
                    <div className="text-xs text-molokai-slate mt-0.5">{description}</div>
                    <div className="text-[10px] text-molokai-slate-light mt-0.5 font-medium">{channel}</div>
                  </div>
                  <button
                    onClick={() => setNotifPrefs(p => ({ ...p, [key]: !p[key as keyof typeof p] }))}
                    className={cn(
                      'relative w-10 h-5 rounded-full transition-colors shrink-0',
                      notifPrefs[key as keyof typeof notifPrefs] ? 'bg-molokai-navy' : 'bg-slate-300'
                    )}
                  >
                    <span className={cn(
                      'absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform',
                      notifPrefs[key as keyof typeof notifPrefs] ? 'translate-x-5' : 'translate-x-0.5'
                    )} />
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-end">
              <Button variant="gold" size="sm">Save Preferences</Button>
            </div>
          </Card>
        </div>
      )}

      {/* AI Usage Section */}
      {activeSection === 'ai-usage' && (
        <div className="space-y-5 animate-fade-in">
          {/* Current Month Banner */}
          <Card className="bg-molokai-navy border-molokai-navy">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="text-xs font-bold text-molokai-slate-light uppercase tracking-wide">February 2026</div>
                <div className="text-white font-heading font-bold text-lg mt-0.5">AI Usage This Month</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-molokai-slate-light">Budget Remaining</div>
                <div className="text-molokai-gold font-bold text-xl">${(80 - (currentMonth?.cost || 0)).toFixed(2)}</div>
              </div>
            </div>

            <div className="flex items-end gap-6 mb-4">
              <div>
                <div className="text-molokai-gold font-heading font-bold text-4xl">${currentMonth?.cost.toFixed(2)}</div>
                <div className="text-molokai-slate-light text-sm">of ${currentMonth?.limit} budget</div>
              </div>
              <div className="text-white/70 text-sm">
                <span className="font-semibold text-white">{currentMonth?.interactions}</span> interactions
              </div>
            </div>

            <div className="h-2 bg-white/10 rounded-full overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all', aiPct >= 90 ? 'bg-red-500' : aiPct >= 70 ? 'bg-amber-500' : 'bg-molokai-gold')}
                style={{ width: `${Math.min(100, aiPct)}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-molokai-slate-light mt-1">
              <span>$0</span>
              <span className={cn(aiPct >= 70 ? 'text-amber-400 font-semibold' : '')}>{aiPct.toFixed(0)}% used</span>
              <span>${currentMonth?.limit}</span>
            </div>
          </Card>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Cost by Agent Type */}
            <Card>
              <h3 className="font-heading font-bold text-molokai-navy mb-4">Cost by Agent Type</h3>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={byAgent}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={85}
                    dataKey="cost"
                    nameKey="agentType"
                  >
                    {byAgent.map((_, index) => (
                      <Cell key={index} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => [`$${v.toFixed(2)}`, '']} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-2">
                {byAgent.map((item, i) => (
                  <div key={item.agentType} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                      <span className="text-molokai-slate">{item.agentType.replace('Agent', '')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-molokai-slate">{item.interactions} calls</span>
                      <span className="font-semibold text-molokai-navy">${item.cost.toFixed(2)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Monthly Trend */}
            <Card>
              <h3 className="font-heading font-bold text-molokai-navy mb-4">Monthly Trend</h3>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={trend} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" />
                  <XAxis
                    dataKey="month"
                    tickFormatter={m => {
                      const [y, mo] = m.split('-')
                      return new Date(parseInt(y), parseInt(mo) - 1).toLocaleDateString('en-US', { month: 'short' })
                    }}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                  />
                  <YAxis tickFormatter={v => `$${v}`} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip formatter={(v: number) => [`$${v.toFixed(2)}`, 'Cost']} />
                  <Bar dataKey="cost" fill="#C9A84C" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="interactions" fill="#0A1628" opacity={0.3} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>

          {/* Daily Breakdown */}
          <Card>
            <h3 className="font-heading font-bold text-molokai-navy mb-4">Daily Spend — February 2026</h3>
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={byDay} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={d => new Date(d).getDate().toString()}
                  tick={{ fontSize: 10, fill: '#94A3B8' }}
                  interval={2}
                />
                <YAxis hide />
                <Tooltip formatter={(v: number) => [`$${v.toFixed(2)}`, 'Cost']} />
                <Bar dataKey="cost" fill="#0A1628" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>
      )}
    </div>
  )
}
