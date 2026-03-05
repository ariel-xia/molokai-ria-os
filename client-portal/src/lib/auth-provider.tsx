'use client'

import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react'
import { MsalProvider, useMsal, useIsAuthenticated } from '@azure/msal-react'
import { AccountInfo, EventType, EventMessage, AuthenticationResult } from '@azure/msal-browser'
import { useRouter } from 'next/navigation'
import {
  getMsalInstance,
  extractUserFromAccount,
  MolokaiUser,
  loginWithRedirect,
  loginWithPopup,
  logout as msalLogout,
  acquireTokenSilent,
} from './msal-config'

// ─── Auth Context ─────────────────────────────────────────────────────────────
export interface AuthContextValue {
  user: MolokaiUser | null
  account: AccountInfo | null
  isAuthenticated: boolean
  isLoading: boolean
  login: () => Promise<void>
  logout: () => Promise<void>
  getToken: () => Promise<string | null>
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  account: null,
  isAuthenticated: false,
  isLoading: true,
  login: async () => {},
  logout: async () => {},
  getToken: async () => null,
})

// ─── Inner Provider (needs useMsal) ──────────────────────────────────────────
function AuthContextProvider({ children }: { children: ReactNode }) {
  const { instance, accounts } = useMsal()
  const isAuthenticated = useIsAuthenticated()
  const [user, setUser] = useState<MolokaiUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Register event callbacks
    const callbackId = instance.addEventCallback((event: EventMessage) => {
      if (
        event.eventType === EventType.LOGIN_SUCCESS ||
        event.eventType === EventType.ACQUIRE_TOKEN_SUCCESS
      ) {
        const result = event.payload as AuthenticationResult
        if (result?.account) {
          instance.setActiveAccount(result.account)
          setUser(extractUserFromAccount(result.account))
        }
      }
      if (event.eventType === EventType.LOGOUT_SUCCESS) {
        setUser(null)
      }
    })

    // Handle redirect promise on page load
    instance.handleRedirectPromise()
      .then((result) => {
        if (result?.account) {
          instance.setActiveAccount(result.account)
          setUser(extractUserFromAccount(result.account))
        } else if (accounts.length > 0) {
          const activeAccount = instance.getActiveAccount() || accounts[0]
          instance.setActiveAccount(activeAccount)
          setUser(extractUserFromAccount(activeAccount))
        }
      })
      .catch(console.error)
      .finally(() => setIsLoading(false))

    return () => {
      if (callbackId) instance.removeEventCallback(callbackId)
    }
  }, [instance, accounts])

  // Sync user when accounts change
  useEffect(() => {
    if (accounts.length > 0 && !user) {
      const activeAccount = instance.getActiveAccount() || accounts[0]
      setUser(extractUserFromAccount(activeAccount))
      setIsLoading(false)
    } else if (accounts.length === 0) {
      setUser(null)
      setIsLoading(false)
    }
  }, [accounts, instance, user])

  const login = useCallback(async () => {
    try {
      await loginWithRedirect()
    } catch {
      await loginWithPopup()
    }
  }, [])

  const logoutHandler = useCallback(async () => {
    const account = instance.getActiveAccount() || accounts[0]
    await msalLogout(account)
  }, [instance, accounts])

  const getToken = useCallback(async (): Promise<string | null> => {
    const account = instance.getActiveAccount() || accounts[0]
    if (!account) return null
    return acquireTokenSilent(account)
  }, [instance, accounts])

  return (
    <AuthContext.Provider
      value={{
        user,
        account: accounts[0] || null,
        isAuthenticated,
        isLoading,
        login,
        logout: logoutHandler,
        getToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// ─── Root Auth Provider ───────────────────────────────────────────────────────
export function AuthProvider({ children }: { children: ReactNode }) {
  const msalInstance = getMsalInstance()

  return (
    <MsalProvider instance={msalInstance}>
      <AuthContextProvider>{children}</AuthContextProvider>
    </MsalProvider>
  )
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

// ─── Protected Route HOC ──────────────────────────────────────────────────────
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading, login } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace('/auth/login')
    }
  }, [isAuthenticated, isLoading, router, login])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-molokai-navy">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-molokai-gold border-t-transparent rounded-full animate-spin" />
          <p className="text-white/60 font-body text-sm tracking-wide">Authenticating...</p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return null
  }

  return <>{children}</>
}
