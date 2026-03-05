'use client'

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { MsalProvider, useMsal, useIsAuthenticated } from '@azure/msal-react'
import { PublicClientApplication, AccountInfo, InteractionStatus } from '@azure/msal-browser'
import { msalConfig, advisorLoginRequest, silentRequest, ADVISOR_ROLE } from './msal-config'

// ─── TEST MODE: Set to true to bypass Entra ID authentication ──────────────────
const TEST_MODE_ENABLED = true

// Mock advisor for testing
const MOCK_TEST_ADVISOR: AdvisorProfile = {
  id: 'test-advisor-001',
  displayName: 'Sarah Williams',
  email: 'sarah.williams@molokailia.com',
  repId: 'REP-12345678',
  role: 'ADVISOR',
  firmName: 'Molokai RIA',
  registrationNumber: 'REP-12345678',
  photoUrl: 'https://ui-avatars.com/api/?name=Sarah+Williams&background=0A1628&color=C9A84C&size=128',
}

// Initialize MSAL instance (singleton)
let msalInstance: PublicClientApplication | null = null

export function getMsalInstance(): PublicClientApplication {
  if (!msalInstance) {
    msalInstance = new PublicClientApplication(msalConfig)
  }
  return msalInstance
}

// ─── Auth Context Types ───────────────────────────────────────────────────────

export interface AdvisorProfile {
  id: string
  displayName: string
  email: string
  repId: string          // CRD number or internal rep ID extracted from claims
  role: 'ADVISOR' | 'ADMIN'
  firmName: string
  registrationNumber: string
  photoUrl?: string
}

interface AuthContextValue {
  isAuthenticated: boolean
  isLoading: boolean
  advisor: AdvisorProfile | null
  accessToken: string | null
  login: () => Promise<void>
  logout: () => void
  getAccessToken: () => Promise<string | null>
}

const AuthContext = createContext<AuthContextValue>({
  isAuthenticated: false,
  isLoading: true,
  advisor: null,
  accessToken: null,
  login: async () => {},
  logout: () => {},
  getAccessToken: async () => null,
})

// ─── Extract rep ID from account claims ──────────────────────────────────────

function extractRepId(account: AccountInfo): string {
  // Look for CRD number in extension claims first, fall back to employee ID, then generate from sub
  const claims = account.idTokenClaims as Record<string, unknown> | undefined
  if (claims?.extension_CRDNumber) return String(claims.extension_CRDNumber)
  if (claims?.employeeid) return String(claims.employeeid)
  if (claims?.extension_RepId) return String(claims.extension_RepId)
  // Generate a stable pseudo-ID from the account's local account ID
  return `REP-${account.localAccountId.substring(0, 8).toUpperCase()}`
}

function extractFirmName(account: AccountInfo): string {
  const claims = account.idTokenClaims as Record<string, unknown> | undefined
  if (claims?.extension_FirmName) return String(claims.extension_FirmName)
  if (account.tenantId) {
    // Try to derive from tenant — in production this comes from directory
    return 'Molokai RIA'
  }
  return 'Molokai RIA'
}

// ─── Inner Auth Provider (inside MsalProvider) ───────────────────────────────

function AuthContextProvider({ children }: { children: React.ReactNode }) {
  const { instance, accounts, inProgress } = useMsal()
  const isAuthenticatedMsal = useIsAuthenticated()
  const [advisor, setAdvisor] = useState<AdvisorProfile | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(!TEST_MODE_ENABLED)

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (TEST_MODE_ENABLED) {
      return 'mock-token-for-testing'
    }

    const account = accounts[0]
    if (!account) return null

    try {
      const response = await instance.acquireTokenSilent({
        ...silentRequest,
        account,
      })
      return response.accessToken
    } catch {
      try {
        const response = await instance.acquireTokenPopup({
          ...advisorLoginRequest,
          account,
        })
        return response.accessToken
      } catch (err) {
        console.error('Failed to acquire token:', err)
        return null
      }
    }
  }, [instance, accounts])

  // Build advisor profile when account changes
  useEffect(() => {
    // If TEST_MODE is enabled, use mock data
    if (TEST_MODE_ENABLED) {
      setAdvisor(MOCK_TEST_ADVISOR)
      setAccessToken('mock-token-for-testing')
      setIsLoading(false)
      return
    }

    // MSAL authentication flow (commented out during test mode)
    const account = accounts[0]
    if (!account) {
      setAdvisor(null)
      setIsLoading(inProgress !== InteractionStatus.None)
      return
    }

    const claims = account.idTokenClaims as Record<string, unknown> | undefined
    const roles = (claims?.roles as string[]) || []
    const role = roles.includes('Admin') ? 'ADMIN' : 'ADVISOR'

    const profile: AdvisorProfile = {
      id: account.localAccountId,
      displayName: account.name || 'Advisor',
      email: account.username,
      repId: extractRepId(account),
      role,
      firmName: extractFirmName(account),
      registrationNumber: extractRepId(account),
      photoUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(account.name || 'A')}&background=0A1628&color=C9A84C&size=128`,
    }

    setAdvisor(profile)
    setIsLoading(false)

    // Fetch access token in background
    getAccessToken().then(token => {
      if (token) setAccessToken(token)
    })
  }, [accounts, inProgress, getAccessToken])

  const login = useCallback(async () => {
    if (TEST_MODE_ENABLED) {
      console.log('Test mode: login skipped')
      return
    }
    try {
      await instance.loginPopup(advisorLoginRequest)
    } catch (err) {
      console.error('Login failed:', err)
    }
  }, [instance])

  const logout = useCallback(() => {
    if (TEST_MODE_ENABLED) {
      console.log('Test mode: logout skipped')
      return
    }
    instance.logoutPopup({
      postLogoutRedirectUri: '/',
    })
  }, [instance])

  // Determine isAuthenticated state
  const isAuthenticated = TEST_MODE_ENABLED || isAuthenticatedMsal

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isLoading: isLoading || (TEST_MODE_ENABLED ? false : inProgress !== InteractionStatus.None),
        advisor,
        accessToken,
        login,
        logout,
        getAccessToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// ─── Public Auth Provider ─────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const instance = getMsalInstance()

  return (
    <MsalProvider instance={instance}>
      <AuthContextProvider>{children}</AuthContextProvider>
    </MsalProvider>
  )
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  return useContext(AuthContext)
}
