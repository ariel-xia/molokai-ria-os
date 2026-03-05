'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuth } from '@/lib/auth-provider'
import { Spinner } from '@/components/ui/loading'

export default function LoginPage() {
  const { isAuthenticated, isLoading, login } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace('/')
    }
  }, [isAuthenticated, isLoading, router])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-molokai-navy flex items-center justify-center">
        <Spinner size="lg" color="gold" />
      </div>
    )
  }

  if (isAuthenticated) {
    return null
  }

  return (
    <div className="min-h-screen flex">
      {/* Left - Branding Panel */}
      <div className="hidden lg:flex flex-col w-1/2 bg-navy-gradient relative overflow-hidden">
        {/* Background Pattern */}
        <div className="absolute inset-0">
          <div className="absolute top-0 left-0 w-full h-full opacity-[0.04]"
            style={{
              backgroundImage: `radial-gradient(circle at 2px 2px, #C9A84C 1px, transparent 0)`,
              backgroundSize: '40px 40px',
            }}
          />
          {/* Decorative circles */}
          <div className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-molokai-gold/5 blur-3xl" />
          <div className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-molokai-gold/5 blur-3xl" />
        </div>

        <div className="relative flex flex-col h-full px-16 py-12">
          {/* Logo */}
          <div className="flex items-center gap-3 mb-auto">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-molokai-gold to-molokai-gold-dark flex items-center justify-center shadow-lg">
              <span className="text-molokai-navy font-heading font-black text-xl">M</span>
            </div>
            <span className="text-white font-heading font-bold text-xl tracking-widest">MOLOKAI</span>
          </div>

          {/* Main copy */}
          <div className="py-16">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <p className="text-molokai-gold font-heading font-semibold text-sm uppercase tracking-widest mb-4">
                Client Portal
              </p>
              <h1 className="text-white font-heading font-bold text-4xl xl:text-5xl leading-tight mb-6">
                Your wealth,<br />
                <span className="text-molokai-gold">intelligently</span><br />
                managed.
              </h1>
              <p className="text-white/60 font-body text-lg max-w-md leading-relaxed">
                Access your portfolio, communicate with your advisor, and track your financial goals — all in one secure place.
              </p>
            </motion.div>
          </div>

          {/* Feature List */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="grid grid-cols-2 gap-4 mt-auto"
          >
            {[
              { icon: '📊', label: 'Real-time portfolio tracking' },
              { icon: '🤖', label: 'AI-powered financial assistant' },
              { icon: '📄', label: 'Secure document vault' },
              { icon: '🎯', label: 'Goal & projection planning' },
            ].map((feat) => (
              <div key={feat.label} className="flex items-center gap-2.5 text-white/70">
                <span className="text-lg">{feat.icon}</span>
                <span className="text-sm font-body">{feat.label}</span>
              </div>
            ))}
          </motion.div>
        </div>
      </div>

      {/* Right - Sign In */}
      <div className="flex-1 flex items-center justify-center bg-white px-8 py-12">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-sm"
        >
          {/* Mobile logo */}
          <div className="flex items-center gap-3 mb-10 lg:hidden">
            <div className="w-10 h-10 rounded-xl bg-molokai-navy flex items-center justify-center">
              <span className="text-molokai-gold font-heading font-black text-xl">M</span>
            </div>
            <span className="text-molokai-navy font-heading font-bold text-xl tracking-widest">MOLOKAI</span>
          </div>

          <h2 className="font-heading font-bold text-3xl text-molokai-navy mb-2">
            Welcome back
          </h2>
          <p className="text-molokai-slate font-body mb-8">
            Sign in to access your client portal.
          </p>

          <button
            onClick={login}
            className="w-full flex items-center justify-center gap-3 bg-molokai-navy text-white font-heading font-semibold text-sm rounded-xl py-4 hover:bg-molokai-navy-700 active:bg-molokai-navy-800 transition-colors shadow-lg hover:shadow-xl"
          >
            <div className="w-6 h-6 rounded flex items-center justify-center bg-molokai-gold/20">
              <span className="text-molokai-gold font-black text-sm">M</span>
            </div>
            Sign in with Molokai
          </button>

          <div className="mt-6 text-center">
            <p className="text-xs text-molokai-slate-light font-body">
              Protected by Microsoft Entra ID. Your credentials are never stored by Molokai.
            </p>
          </div>

          <div className="mt-16 pt-8 border-t border-molokai-border">
            <p className="text-xs text-molokai-slate-light font-body text-center">
              Need help accessing your account?{' '}
              <a href="mailto:support@molokairia.com" className="text-molokai-gold hover:underline">
                Contact support
              </a>
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
