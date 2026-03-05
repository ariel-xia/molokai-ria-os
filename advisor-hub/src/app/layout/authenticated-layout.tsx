'use client'

import { useAuth } from '@/lib/auth-provider'
import { Sidebar } from './sidebar'
import { Header } from './header'

interface AuthenticatedLayoutProps {
  children: React.ReactNode
}

// Login screen shown when not authenticated
function LoginScreen() {
  const { login, isLoading } = useAuth()

  return (
    <div className="min-h-screen bg-molokai-navy flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-molokai-gold mb-4">
            <span className="font-heading font-black text-2xl text-molokai-navy">M</span>
          </div>
          <h1 className="font-heading font-bold text-2xl text-white">Molokai RIA OS</h1>
          <p className="text-slate-400 text-sm mt-1">Advisor Hub · Secure Access</p>
        </div>

        {/* Card */}
        <div className="bg-molokai-navy-800 border border-white/10 rounded-2xl p-8">
          <h2 className="font-heading font-bold text-lg text-white mb-2">Sign In</h2>
          <p className="text-slate-400 text-sm mb-6">
            Use your Microsoft 365 organizational account to access the Advisor Hub.
          </p>

          <button
            onClick={login}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-3 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm py-3 px-4 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <svg className="animate-spin h-5 w-5 text-slate-400" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none">
                <rect x="1" y="1" width="10" height="10" fill="#F25022" />
                <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
                <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
                <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
              </svg>
            )}
            {isLoading ? 'Signing in...' : 'Sign in with Microsoft'}
          </button>

          <div className="mt-6 pt-4 border-t border-white/10">
            <p className="text-xs text-slate-500 text-center">
              Protected by Entra ID · Role: Advisor<br />
              Single sign-on with M365 credentials
            </p>
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6">
          © 2026 Molokai RIA OS · Advisor Portal v2.1.0
        </p>
      </div>
    </div>
  )
}

// Loading screen
function LoadingScreen() {
  return (
    <div className="min-h-screen bg-molokai-navy flex items-center justify-center">
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-molokai-gold mb-4">
          <span className="font-heading font-black text-xl text-molokai-navy">M</span>
        </div>
        <div className="flex items-center gap-2 text-slate-400 text-sm">
          <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Authenticating...
        </div>
      </div>
    </div>
  )
}

export function AuthenticatedLayout({ children }: AuthenticatedLayoutProps) {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) return <LoadingScreen />
  if (!isAuthenticated) return <LoginScreen />

  return (
    <div className="advisor-layout">
      <Sidebar />
      <div className="advisor-main">
        <Header />
        <main className="advisor-content page-enter">
          {children}
        </main>
      </div>
    </div>
  )
}
