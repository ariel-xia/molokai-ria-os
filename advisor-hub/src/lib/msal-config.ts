import { Configuration, PopupRequest, LogLevel } from '@azure/msal-browser'

// MSAL configuration for Molokai RIA OS Advisor Hub
// Uses Entra ID (organizational accounts) — advisors authenticate with M365 credentials

export const msalConfig: Configuration = {
  auth: {
    clientId: process.env.NEXT_PUBLIC_AZURE_CLIENT_ID || 'your-client-id',
    authority: `https://login.microsoftonline.com/${process.env.NEXT_PUBLIC_AZURE_TENANT_ID || 'your-tenant-id'}`,
    redirectUri: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
    postLogoutRedirectUri: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
    navigateToLoginRequestUrl: false,
  },
  cache: {
    cacheLocation: 'sessionStorage',
    storeAuthStateInCookie: false,
  },
  system: {
    loggerOptions: {
      loggerCallback: (level, message, containsPii) => {
        if (containsPii) return
        switch (level) {
          case LogLevel.Error:
            console.error('[MSAL]', message)
            break
          case LogLevel.Warning:
            console.warn('[MSAL]', message)
            break
          case LogLevel.Info:
            if (process.env.NODE_ENV === 'development') {
              console.info('[MSAL]', message)
            }
            break
        }
      },
      piiLoggingEnabled: false,
    },
    allowNativeBroker: false,
  },
}

// Scopes required for advisor portal
export const advisorLoginRequest: PopupRequest = {
  scopes: [
    'openid',
    'profile',
    'email',
    'User.Read',
    // Microsoft Graph — for calendar and email integration
    'Calendars.Read',
    'Mail.Read',
    'Mail.Send',
    // Molokai API scope
    `api://${process.env.NEXT_PUBLIC_AZURE_CLIENT_ID || 'your-client-id'}/Advisor.ReadWrite`,
  ],
}

// Silent token request (used for API calls)
export const silentRequest = {
  scopes: [
    `api://${process.env.NEXT_PUBLIC_AZURE_CLIENT_ID || 'your-client-id'}/Advisor.ReadWrite`,
  ],
}

// Graph API scopes (separate token)
export const graphRequest = {
  scopes: [
    'User.Read',
    'Calendars.Read',
    'Mail.Read',
  ],
}

// Advisor role claim expected in the ID token
export const ADVISOR_ROLE = 'Advisor'
export const ADMIN_ROLE = 'Admin'
