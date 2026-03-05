import type { Metadata } from 'next'
import { AuthProvider } from '@/lib/auth-provider'
import { AuthenticatedLayout } from '@/app/layout/authenticated-layout'
import '@/styles/globals.css'

export const metadata: Metadata = {
  title: 'Advisor Hub · Molokai RIA OS',
  description: 'Molokai RIA Operating System — Advisor Portal',
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preconnect"
          href="https://fonts.googleapis.com"
        />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Inter:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-body antialiased">
        <AuthProvider>
          <AuthenticatedLayout>
            {children}
          </AuthenticatedLayout>
        </AuthProvider>
      </body>
    </html>
  )
}
