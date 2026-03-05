import {
  Configuration,
  PublicClientApplication,
  LogLevel,
  AccountInfo,
  SilentRequest,
  PopupRequest,
  RedirectRequest,
} from '@azure/msal-browser'

// ─── Environment Variables ────────────────────────────────────────────────────
const B2C_TENANT_NAME = process.env.NEXT_PUBLIC_B2C_TENANT_NAME || 'molokairia'
const B2C_CLIENT_ID = process.env.NEXT_PUBLIC_B2C_CLIENT_ID || 'your-client-id'
const B2C_POLICY_SIGNIN = process.env.NEXT_PUBLIC_B2C_POLICY_SIGNIN || 'B2C_1_signin'
const B2C_AUTHORITY_DOMAIN = `${B2C_TENANT_NAME}.b2clogin.com`
const B2C_AUTHORITY = `https://${B2C_AUTHORITY_DOMAIN}/${B2C_TENANT_NAME}.onmicrosoft.com/${B2C_POLICY_SIGNIN}`
const API_SCOPE = process.env.NEXT_PUBLIC_API_SCOPE || `https://${B2C_TENANT_NAME}.onmicrosoft.com/api/access_as_client`

// ─── MSAL Configuration ───────────────────────────────────────────────────────
export const msalConfig: Configuration = {
  auth: {
    clientId: B2C_CLIENT_ID,
    authority: B2C_AUTHORITY,
    knownAuthorities: [B2C_AUTHORITY_DOMAIN],
    redirectUri: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
    postLogoutRedirectUri: typeof window !== 'undefined'
      ? `${window.location.origin}/auth/login`
      : 'http://localhost:3000/auth/login',
    navigateToLoginRequestUrl: false,
  },
  cache: {
    cacheLocation: 'sessionStorage',
    storeAuthStateInCookie: false,
  },
  system: {
    loggerOptions: {
      loggerCallback: (level: LogLevel, message: string, containsPii: boolean) => {
        if (containsPii) return
        if (process.env.NODE_ENV === 'development') {
          switch (level) {
            case LogLevel.Error: console.error('[MSAL]', message); break
            case LogLevel.Warning: console.warn('[MSAL]', message); break
            case LogLevel.Info: console.info('[MSAL]', message); break
          }
        }
      },
      logLevel: LogLevel.Warning,
      piiLoggingEnabled: false,
    },
    windowHashTimeout: 60000,
    iframeHashTimeout: 6000,
    loadFrameTimeout: 0,
  },
}

// ─── Scopes ───────────────────────────────────────────────────────────────────
export const loginRequest: PopupRequest & RedirectRequest = {
  scopes: [API_SCOPE, 'openid', 'profile', 'offline_access'],
  prompt: 'select_account',
}

export const tokenRequest: SilentRequest = {
  scopes: [API_SCOPE],
  account: undefined as unknown as AccountInfo,
}

// ─── MSAL Instance ────────────────────────────────────────────────────────────
let _msalInstance: PublicClientApplication | null = null

export function getMsalInstance(): PublicClientApplication {
  if (!_msalInstance) {
    _msalInstance = new PublicClientApplication(msalConfig)
  }
  return _msalInstance
}

// ─── Token Helpers ────────────────────────────────────────────────────────────
export async function acquireTokenSilent(account: AccountInfo): Promise<string | null> {
  const instance = getMsalInstance()
  try {
    const response = await instance.acquireTokenSilent({
      ...tokenRequest,
      account,
    })
    return response.accessToken
  } catch (error) {
    console.warn('[MSAL] Silent token acquisition failed, attempting popup', error)
    try {
      const response = await instance.acquireTokenPopup({
        ...loginRequest,
        account,
      })
      return response.accessToken
    } catch (popupError) {
      console.error('[MSAL] Token acquisition failed', popupError)
      return null
    }
  }
}

export async function loginWithRedirect(): Promise<void> {
  const instance = getMsalInstance()
  await instance.loginRedirect(loginRequest)
}

export async function loginWithPopup() {
  const instance = getMsalInstance()
  return instance.loginPopup(loginRequest)
}

export async function logout(account?: AccountInfo): Promise<void> {
  const instance = getMsalInstance()
  await instance.logoutRedirect({
    account,
    postLogoutRedirectUri: '/auth/login',
  })
}

export function getActiveAccount(): AccountInfo | null {
  const instance = getMsalInstance()
  const accounts = instance.getAllAccounts()
  if (accounts.length === 0) return null
  const active = instance.getActiveAccount()
  if (active) return active
  instance.setActiveAccount(accounts[0])
  return accounts[0]
}

// ─── User Profile Helpers ─────────────────────────────────────────────────────
export interface MolokaiUser {
  id: string
  email: string
  name: string
  firstName: string
  lastName: string
  clientId: string
  advisorId?: string
  role: 'client' | 'advisor' | 'admin'
}

export function extractUserFromAccount(account: AccountInfo): MolokaiUser {
  const claims = account.idTokenClaims as Record<string, unknown> | undefined
  const email = (claims?.['email'] as string) ||
    (claims?.['emails'] as string[])?.[0] ||
    account.username || ''
  const name = (claims?.['name'] as string) || account.name || email
  const nameParts = name.split(' ')
  const firstName = nameParts[0] || ''
  const lastName = nameParts.slice(1).join(' ') || ''
  const clientId = (claims?.['extension_ClientId'] as string) || account.localAccountId
  const advisorId = claims?.['extension_AdvisorId'] as string | undefined
  const role = (claims?.['extension_Role'] as MolokaiUser['role']) || 'client'

  return {
    id: account.localAccountId,
    email,
    name,
    firstName,
    lastName,
    clientId,
    advisorId,
    role,
  }
}
