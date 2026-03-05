'use client'

import { useState, useEffect, Fragment } from 'react'
import { Menu, Transition } from '@headlessui/react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '@/lib/auth-provider'
import {
  BellIcon,
  ChevronDownIcon,
  UserCircleIcon,
  Cog6ToothIcon,
  ArrowRightOnRectangleIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline'
import { BellIcon as BellSolid } from '@heroicons/react/24/solid'
import { formatDistanceToNow } from 'date-fns'

// Page title map
const pageTitles: Record<string, string> = {
  '/': 'Dashboard',
  '/chat': 'AI Chat',
  '/portfolio': 'Portfolio',
  '/documents': 'Documents',
  '/goals': 'Goals',
  '/education': 'Education',
  '/profile': 'Profile',
  '/settings': 'Settings',
}

// Mock notifications
const mockNotifications = [
  {
    id: '1',
    type: 'document' as const,
    title: 'Q2 Statement Available',
    body: 'Your Q2 2025 account statement is ready to review.',
    read: false,
    createdAt: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: '2',
    type: 'meeting' as const,
    title: 'Meeting Reminder',
    body: 'Annual review with your advisor is scheduled for next Tuesday at 2 PM.',
    read: false,
    createdAt: new Date(Date.now() - 7200000).toISOString(),
  },
  {
    id: '3',
    type: 'info' as const,
    title: 'Portfolio Update',
    body: 'Your portfolio has been rebalanced as per your investment policy.',
    read: true,
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
]

const notificationIcons: Record<string, string> = {
  document: '📄',
  meeting: '📅',
  info: 'ℹ️',
  alert: '⚠️',
}

export default function Header() {
  const pathname = usePathname()
  const { user, logout } = useAuth()
  const [notifications, setNotifications] = useState(mockNotifications)
  const [showNotifications, setShowNotifications] = useState(false)

  const pageTitle = pageTitles[pathname] ||
    Object.entries(pageTitles).find(([p]) => pathname.startsWith(p) && p !== '/')?.[1] ||
    'Client Portal'

  const unreadCount = notifications.filter((n) => !n.read).length

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }

  const markRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n))
  }

  // Close notifications when clicking outside
  useEffect(() => {
    if (!showNotifications) return
    const handler = (e: MouseEvent) => {
      const target = e.target as Element
      if (!target.closest('[data-notifications]')) {
        setShowNotifications(false)
      }
    }
    document.addEventListener('click', handler)
    return () => document.removeEventListener('click', handler)
  }, [showNotifications])

  return (
    <header className="h-16 bg-white border-b border-molokai-border flex items-center px-6 flex-shrink-0 z-20">
      {/* Page Title */}
      <div className="flex-1">
        <h1 className="font-heading font-semibold text-molokai-navy text-lg">
          {pageTitle}
        </h1>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2">
        {/* Notifications */}
        <div className="relative" data-notifications>
          <button
            onClick={() => setShowNotifications((s) => !s)}
            className="relative p-2 rounded-lg text-molokai-slate hover:bg-molokai-off-white hover:text-molokai-navy transition-colors"
          >
            {unreadCount > 0 ? (
              <BellSolid className="w-5 h-5 text-molokai-gold" />
            ) : (
              <BellIcon className="w-5 h-5" />
            )}
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-molokai-gold rounded-full" />
            )}
          </button>

          <AnimatePresence>
            {showNotifications && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-full mt-2 w-80 bg-white rounded-xl shadow-card-hover border border-molokai-border overflow-hidden z-50"
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-molokai-border">
                  <h3 className="font-heading font-semibold text-sm text-molokai-navy">
                    Notifications
                    {unreadCount > 0 && (
                      <span className="ml-2 px-1.5 py-0.5 bg-molokai-gold/15 text-molokai-gold text-xs rounded-full">
                        {unreadCount}
                      </span>
                    )}
                  </h3>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllRead}
                      className="text-xs text-molokai-gold hover:text-molokai-gold-dark font-medium"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-8 text-center text-molokai-slate text-sm">
                      No notifications
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => markRead(n.id)}
                        className={`w-full text-left px-4 py-3 border-b border-molokai-border/50 last:border-0 hover:bg-molokai-off-white transition-colors ${
                          !n.read ? 'bg-molokai-gold/5' : ''
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <span className="text-base mt-0.5">{notificationIcons[n.type]}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p className={`text-sm font-medium font-heading truncate ${
                                !n.read ? 'text-molokai-navy' : 'text-molokai-slate'
                              }`}>
                                {n.title}
                              </p>
                              {!n.read && (
                                <div className="flex-shrink-0 w-1.5 h-1.5 bg-molokai-gold rounded-full" />
                              )}
                            </div>
                            <p className="text-xs text-molokai-slate mt-0.5 line-clamp-2">{n.body}</p>
                            <p className="text-xs text-molokai-slate-light mt-1">
                              {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                            </p>
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* User Dropdown */}
        <Menu as="div" className="relative">
          <Menu.Button className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-molokai-off-white transition-colors group">
            <div className="w-8 h-8 rounded-full bg-molokai-navy flex items-center justify-center flex-shrink-0">
              <span className="text-molokai-gold font-heading font-semibold text-xs">
                {user?.firstName?.[0]}{user?.lastName?.[0]}
              </span>
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-xs font-heading font-semibold text-molokai-navy leading-tight">
                {user?.name || 'Client'}
              </p>
              <p className="text-xs text-molokai-slate leading-tight capitalize">{user?.role}</p>
            </div>
            <ChevronDownIcon className="w-4 h-4 text-molokai-slate group-hover:text-molokai-navy transition-colors" />
          </Menu.Button>

          <Transition
            as={Fragment}
            enter="transition ease-out duration-100"
            enterFrom="transform opacity-0 scale-95"
            enterTo="transform opacity-100 scale-100"
            leave="transition ease-in duration-75"
            leaveFrom="transform opacity-100 scale-100"
            leaveTo="transform opacity-0 scale-95"
          >
            <Menu.Items className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl shadow-card-hover border border-molokai-border py-1 z-50 focus:outline-none">
              <div className="px-3 py-2 border-b border-molokai-border mb-1">
                <p className="text-xs font-semibold text-molokai-navy font-heading truncate">
                  {user?.name}
                </p>
                <p className="text-xs text-molokai-slate truncate">{user?.email}</p>
              </div>
              <Menu.Item>
                {({ active }) => (
                  <Link
                    href="/profile"
                    className={`flex items-center gap-2.5 px-3 py-2 text-sm font-body transition-colors ${
                      active ? 'bg-molokai-off-white text-molokai-navy' : 'text-molokai-slate'
                    }`}
                  >
                    <UserCircleIcon className="w-4 h-4" />
                    My Profile
                  </Link>
                )}
              </Menu.Item>
              <Menu.Item>
                {({ active }) => (
                  <Link
                    href="/settings"
                    className={`flex items-center gap-2.5 px-3 py-2 text-sm font-body transition-colors ${
                      active ? 'bg-molokai-off-white text-molokai-navy' : 'text-molokai-slate'
                    }`}
                  >
                    <Cog6ToothIcon className="w-4 h-4" />
                    Settings
                  </Link>
                )}
              </Menu.Item>
              <div className="border-t border-molokai-border mt-1 pt-1">
                <Menu.Item>
                  {({ active }) => (
                    <button
                      onClick={logout}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-body transition-colors ${
                        active ? 'bg-red-50 text-red-600' : 'text-molokai-slate'
                      }`}
                    >
                      <ArrowRightOnRectangleIcon className="w-4 h-4" />
                      Sign Out
                    </button>
                  )}
                </Menu.Item>
              </div>
            </Menu.Items>
          </Transition>
        </Menu>
      </div>
    </header>
  )
}
