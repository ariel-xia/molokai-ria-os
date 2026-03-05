'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  HomeIcon,
  UsersIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChatBubbleBottomCenterTextIcon,
  ShieldCheckIcon,
  CreditCardIcon,
  Cog6ToothIcon,
} from '@heroicons/react/24/outline'
import { CountBadge } from '@/components/ui/badge'
import { useApprovals } from '@/hooks/use-approvals'
import { useCompliance } from '@/hooks/use-compliance'
import { cn } from '@/lib/utils'

const navItems = [
  { href: '/', label: 'Dashboard', icon: HomeIcon },
  { href: '/clients', label: 'Clients', icon: UsersIcon },
  { href: '/meetings', label: 'Meetings', icon: CalendarIcon },
  { href: '/approvals', label: 'Approvals', icon: CheckCircleIcon, badgeKey: 'approvals' },
  { href: '/co-pilot', label: 'Co-Pilot', icon: ChatBubbleBottomCenterTextIcon },
  { href: '/compliance', label: 'Compliance', icon: ShieldCheckIcon, badgeKey: 'compliance' },
  { href: '/billing', label: 'Billing', icon: CreditCardIcon },
  { href: '/settings', label: 'Settings', icon: Cog6ToothIcon },
]

export function Sidebar() {
  const pathname = usePathname()
  const { urgent: urgentApprovals, pending: pendingApprovals } = useApprovals()
  const { bySeverity } = useCompliance()
  const criticalCompliance = bySeverity.critical + bySeverity.high

  return (
    <nav className="advisor-sidebar flex flex-col">
      {/* Logo / Brand */}
      <div className="px-5 py-5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-molokai-gold flex items-center justify-center shrink-0">
            <span className="text-molokai-navy font-heading font-black text-sm">M</span>
          </div>
          <div>
            <div className="font-heading font-bold text-white text-sm leading-tight">Molokai</div>
            <div className="text-[10px] text-molokai-slate-light font-medium tracking-wide">RIA OS · Advisor Hub</div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 py-3 overflow-y-auto">
        <div className="px-3">
          <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest px-3 mb-2 mt-1">
            Workspace
          </p>
          {navItems.slice(0, 5).map(item => {
            const isActive = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href)
            const Icon = item.icon
            const badgeCount =
              item.badgeKey === 'approvals' ? pendingApprovals :
              item.badgeKey === 'compliance' ? criticalCompliance : 0

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn('nav-item', isActive && 'active')}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="flex-1 text-sm">{item.label}</span>
                {badgeCount > 0 && (
                  <CountBadge
                    count={badgeCount}
                    className={item.badgeKey === 'approvals' && urgentApprovals > 0 ? 'bg-red-500' : 'bg-molokai-gold text-molokai-navy'}
                  />
                )}
              </Link>
            )
          })}

          <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest px-3 mb-2 mt-5">
            Admin
          </p>
          {navItems.slice(5).map(item => {
            const isActive = pathname.startsWith(item.href)
            const Icon = item.icon
            const badgeCount = item.badgeKey === 'compliance' ? criticalCompliance : 0

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn('nav-item', isActive && 'active')}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="flex-1 text-sm">{item.label}</span>
                {badgeCount > 0 && (
                  <CountBadge count={badgeCount} className="bg-red-500" />
                )}
              </Link>
            )
          })}
        </div>
      </div>

      {/* Bottom */}
      <div className="p-4 border-t border-white/10">
        <div className="bg-molokai-navy-600/50 rounded-lg p-3">
          <div className="text-[10px] text-white/40 font-medium uppercase tracking-wide mb-1">RIA OS Version</div>
          <div className="text-xs text-white/70 font-medium">v2.1.0 — Production</div>
          <div className="text-[10px] text-molokai-gold/70 mt-0.5">● All systems nominal</div>
        </div>
      </div>
    </nav>
  )
}
