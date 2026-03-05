'use client'

import { useState } from 'react'
import { MagnifyingGlassIcon, BellIcon, UserCircleIcon } from '@heroicons/react/24/outline'
import { UsageIndicator } from '@/components/layout/usage-indicator'
import { useAuth } from '@/lib/auth-provider'
import { getInitials } from '@/lib/utils'

export function Header() {
  const { advisor, logout } = useAuth()
  const [profileOpen, setProfileOpen] = useState(false)
  const [search, setSearch] = useState('')

  return (
    <header className="advisor-header px-6 flex items-center gap-4">
      {/* Search */}
      <div className="flex-1 max-w-md">
        <div className="relative">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search clients, meetings, approvals..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:border-molokai-gold focus:ring-2 focus:ring-molokai-gold/20 transition-all"
          />
          {search && (
            <kbd className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded font-mono">
              ESC
            </kbd>
          )}
        </div>
      </div>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Usage Indicator */}
      <UsageIndicator />

      {/* Notifications */}
      <button className="relative p-2 rounded-lg hover:bg-slate-100 transition-colors">
        <BellIcon className="w-5 h-5 text-slate-600" />
        <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border border-white" />
      </button>

      {/* Profile */}
      <div className="relative">
        <button
          onClick={() => setProfileOpen(o => !o)}
          className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <div className="w-8 h-8 rounded-full bg-molokai-navy flex items-center justify-center">
            <span className="text-molokai-gold font-bold text-xs">
              {advisor ? getInitials(advisor.displayName) : 'A'}
            </span>
          </div>
          <div className="text-left hidden sm:block">
            <div className="text-xs font-semibold text-molokai-navy leading-tight">
              {advisor?.displayName ?? 'Advisor'}
            </div>
            <div className="text-[11px] text-slate-500">{advisor?.repId ?? '—'}</div>
          </div>
        </button>

        {/* Profile Dropdown */}
        {profileOpen && (
          <div className="absolute right-0 top-full mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-50 py-1 animate-fade-in">
            <div className="px-4 py-3 border-b border-slate-100">
              <div className="font-semibold text-sm text-molokai-navy">{advisor?.displayName}</div>
              <div className="text-xs text-slate-500">{advisor?.email}</div>
              <div className="text-xs text-slate-400 mt-0.5">{advisor?.firmName} · {advisor?.role}</div>
            </div>
            <div className="py-1">
              <button
                className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                onClick={() => { setProfileOpen(false) }}
              >
                Profile & Settings
              </button>
              <button
                className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
                onClick={() => { setProfileOpen(false) }}
              >
                Notification Preferences
              </button>
              <div className="border-t border-slate-100 mt-1 pt-1">
                <button
                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                  onClick={() => { setProfileOpen(false); logout() }}
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}
