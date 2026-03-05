'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { ChevronLeftIcon, PhoneIcon, EnvelopeIcon, PencilIcon } from '@heroicons/react/24/outline'
import { useClient } from '@/hooks/use-clients'
import {
  ClientOverviewTab,
  ClientPortfolioTab,
  ClientDocumentsTab,
  ClientActivityTab,
} from '@/components/clients/client-overview'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  formatCurrency,
  getInitials,
  getRiskVariant,
  getStatusVariant,
  cn,
} from '@/lib/utils'

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'portfolio', label: 'Portfolio' },
  { key: 'documents', label: 'Documents' },
  { key: 'goals', label: 'Goals' },
  { key: 'communications', label: 'Communications' },
  { key: 'activity', label: 'Activity' },
]

export default function ClientDetailPage() {
  const params = useParams()
  const router = useRouter()
  const clientId = params.clientId as string
  const { client, isLoading } = useClient(clientId)
  const [activeTab, setActiveTab] = useState('overview')

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-48 skeleton rounded" />
        <div className="h-32 skeleton rounded-xl" />
        <div className="h-64 skeleton rounded-xl" />
      </div>
    )
  }

  if (!client) {
    return (
      <div className="text-center py-20">
        <p className="text-molokai-slate">Client not found.</p>
        <Button variant="ghost" onClick={() => router.push('/clients')} className="mt-4">
          ← Back to Clients
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Breadcrumb */}
      <button
        onClick={() => router.push('/clients')}
        className="flex items-center gap-1.5 text-sm text-molokai-slate hover:text-molokai-navy transition-colors"
      >
        <ChevronLeftIcon className="w-4 h-4" />
        All Clients
      </button>

      {/* Client Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {/* Avatar */}
            <div className="w-16 h-16 rounded-full bg-molokai-navy flex items-center justify-center shrink-0">
              <span className="font-heading font-bold text-molokai-gold text-xl">
                {getInitials(`${client.firstName} ${client.lastName}`)}
              </span>
            </div>

            {/* Info */}
            <div>
              <h1 className="font-heading font-bold text-2xl text-molokai-navy">
                {client.firstName} {client.lastName}
              </h1>
              <div className="flex items-center flex-wrap gap-2 mt-1.5">
                <Badge variant={getStatusVariant(client.onboardingStatus) as 'active' | 'onboarding' | 'prospect' | 'inactive'} dot>
                  {client.onboardingStatus}
                </Badge>
                <Badge variant={getRiskVariant(client.riskProfile) as 'info' | 'success' | 'danger' | 'default'}>
                  {client.riskProfile} Risk
                </Badge>
                {client.tags.map(tag => (
                  <span key={tag} className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                    {tag}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-4 mt-2 text-sm text-molokai-slate">
                <span className="flex items-center gap-1.5">
                  <EnvelopeIcon className="w-3.5 h-3.5" />
                  {client.email}
                </span>
                <span className="flex items-center gap-1.5">
                  <PhoneIcon className="w-3.5 h-3.5" />
                  {client.phone}
                </span>
              </div>
            </div>
          </div>

          {/* AUM + Actions */}
          <div className="flex items-start gap-4">
            <div className="text-right">
              <div className="text-xs text-molokai-slate uppercase tracking-wide font-bold">AUM</div>
              <div className="font-heading font-bold text-2xl text-molokai-navy">
                {client.aum > 0 ? formatCurrency(client.aum) : '—'}
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" icon={<PencilIcon className="w-3.5 h-3.5" />}>
                Edit
              </Button>
              <Button variant="gold" size="sm" icon={<EnvelopeIcon className="w-3.5 h-3.5" />}>
                Send Email
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200">
        <nav className="flex gap-0 -mb-px">
          {TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'px-4 py-2.5 text-sm font-medium border-b-2 transition-all',
                activeTab === tab.key
                  ? 'border-molokai-gold text-molokai-navy'
                  : 'border-transparent text-molokai-slate hover:text-molokai-navy hover:border-slate-300'
              )}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="animate-fade-in">
        {activeTab === 'overview' && <ClientOverviewTab client={client} />}
        {activeTab === 'portfolio' && <ClientPortfolioTab clientId={clientId} />}
        {activeTab === 'documents' && <ClientDocumentsTab clientId={clientId} />}
        {(activeTab === 'goals' || activeTab === 'communications') && (
          <ClientOverviewTab client={client} />
        )}
        {activeTab === 'activity' && <ClientActivityTab clientId={clientId} />}
      </div>
    </div>
  )
}
