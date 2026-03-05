'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '@/lib/auth-provider'
import {
  HomeIcon,
  ChatBubbleLeftRightIcon,
  ChartPieIcon,
  DocumentTextIcon,
  FlagIcon,
  AcademicCapIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ArrowRightOnRectangleIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline'
import {
  HomeIcon as HomeSolid,
  ChatBubbleLeftRightIcon as ChatSolid,
  ChartPieIcon as ChartSolid,
  DocumentTextIcon as DocumentSolid,
  FlagIcon as FlagSolid,
  AcademicCapIcon as AcademicSolid,
} from '@heroicons/react/24/solid'

interface NavItem {
  label: string
  href: string
  icon: React.ElementType
  iconSolid: React.ElementType
}

const navItems: NavItem[] = [
  { label: 'Dashboard', href: '/', icon: HomeIcon, iconSolid: HomeSolid },
  { label: 'Chat', href: '/chat', icon: ChatBubbleLeftRightIcon, iconSolid: ChatSolid },
  { label: 'Portfolio', href: '/portfolio', icon: ChartPieIcon, iconSolid: ChartSolid },
  { label: 'Documents', href: '/documents', icon: DocumentTextIcon, iconSolid: DocumentSolid },
  { label: 'Goals', href: '/goals', icon: FlagIcon, iconSolid: FlagSolid },
  { label: 'Education', href: '/education', icon: AcademicCapIcon, iconSolid: AcademicSolid },
]

export default function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const [mounted, setMounted] = useState(false)
  const pathname = usePathname()
  const { user, logout } = useAuth()

  useEffect(() => {
    setMounted(true)
    const stored = localStorage.getItem('sidebar-collapsed')
    if (stored) setCollapsed(stored === 'true')
  }, [])

  const toggleCollapsed = () => {
    const next = !collapsed
    setCollapsed(next)
    localStorage.setItem('sidebar-collapsed', String(next))
  }

  if (!mounted) return null

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 72 : 256 }}
      transition={{ duration: 0.2, ease: 'easeInOut' }}
      className="relative flex flex-col h-full bg-molokai-navy shadow-nav flex-shrink-0"
    >
      {/* ── Logo ─────────────────────────────────────────────────────────── */}
      <div className="flex items-center px-4 h-16 border-b border-white/10 flex-shrink-0">
        <Link href="/" className="flex items-center gap-3 min-w-0">
          {/* Gold "M" Monogram */}
          <div className="flex-shrink-0 w-9 h-9 rounded-lg bg-gradient-to-br from-molokai-gold to-molokai-gold-dark flex items-center justify-center shadow-lg">
            <span className="text-molokai-navy font-heading font-black text-lg leading-none">M</span>
          </div>
          <AnimatePresence>
            {!collapsed && (
              <motion.div
                initial={{ opacity: 0, width: 0 }}
                animate={{ opacity: 1, width: 'auto' }}
                exit={{ opacity: 0, width: 0 }}
                transition={{ duration: 0.15 }}
                className="overflow-hidden"
              >
                <span className="font-heading font-bold text-white text-base tracking-widest whitespace-nowrap">
                  MOLOKAI
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </Link>
      </div>

      {/* ── Nav Items ────────────────────────────────────────────────────── */}
      <nav className="flex-1 py-4 px-2 space-y-0.5 overflow-y-auto scrollbar-hide">
        {navItems.map((item) => {
          const isActive = pathname === item.href ||
            (item.href !== '/' && pathname.startsWith(item.href))
          const Icon = isActive ? item.iconSolid : item.icon

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`
                group flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150
                ${isActive
                  ? 'bg-molokai-gold/15 text-molokai-gold'
                  : 'text-white/60 hover:bg-white/5 hover:text-white'
                }
              `}
            >
              <Icon
                className={`w-5 h-5 flex-shrink-0 transition-colors ${
                  isActive ? 'text-molokai-gold' : 'text-current'
                }`}
              />
              <AnimatePresence>
                {!collapsed && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.1 }}
                    className="font-body text-sm font-medium whitespace-nowrap overflow-hidden"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
              {isActive && (
                <motion.div
                  layoutId="activeIndicator"
                  className="absolute left-0 w-0.5 h-6 bg-molokai-gold rounded-r-full"
                />
              )}
            </Link>
          )
        })}
      </nav>

      {/* ── User Profile ─────────────────────────────────────────────────── */}
      <div className="border-t border-white/10 p-3 flex-shrink-0">
        <div className={`flex items-center gap-3 ${collapsed ? 'justify-center' : ''}`}>
          <div className="flex-shrink-0 w-8 h-8 rounded-full bg-molokai-gold/20 border border-molokai-gold/30 flex items-center justify-center">
            <span className="text-molokai-gold font-heading font-semibold text-xs">
              {user?.firstName?.[0]}{user?.lastName?.[0]}
            </span>
          </div>
          <AnimatePresence>
            {!collapsed && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 min-w-0 overflow-hidden"
              >
                <p className="text-white text-xs font-medium font-heading truncate">
                  {user?.name || 'Client'}
                </p>
                <p className="text-white/40 text-xs font-body truncate">
                  {user?.email}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {!collapsed && (
              <motion.button
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={logout}
                className="flex-shrink-0 p-1.5 rounded-md text-white/40 hover:text-white/80 hover:bg-white/10 transition-colors"
                title="Sign out"
              >
                <ArrowRightOnRectangleIcon className="w-4 h-4" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ── Collapse Toggle ──────────────────────────────────────────────── */}
      <button
        onClick={toggleCollapsed}
        className="absolute -right-3 top-20 w-6 h-6 rounded-full bg-molokai-navy border border-white/20 flex items-center justify-center text-white/60 hover:text-white hover:border-white/40 transition-all shadow-md z-10"
      >
        {collapsed
          ? <ChevronRightIcon className="w-3 h-3" />
          : <ChevronLeftIcon className="w-3 h-3" />
        }
      </button>
    </motion.aside>
  )
}
