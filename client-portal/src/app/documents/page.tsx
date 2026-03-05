'use client'

import AuthenticatedLayout from '@/app/layout/authenticated-layout'
import { Card } from '@/components/ui/card'
import FileBrowser from '@/components/documents/file-browser'

export default function DocumentsPage() {
  return (
    <AuthenticatedLayout>
      <div className="p-6 max-w-7xl mx-auto h-full">
        <Card noPadding className="h-full min-h-[600px]">
          <div className="px-6 pt-5 pb-4 border-b border-molokai-border flex items-center justify-between flex-shrink-0">
            <div>
              <h3 className="font-heading font-semibold text-molokai-navy">Document Vault</h3>
              <p className="text-xs text-molokai-slate font-body mt-0.5">
                Secure storage for statements, tax documents, and planning materials
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-molokai-slate-light font-body">
                🔒 256-bit encryption
              </span>
            </div>
          </div>
          <div className="p-6 overflow-auto" style={{ height: 'calc(100% - 77px)' }}>
            <FileBrowser />
          </div>
        </Card>
      </div>
    </AuthenticatedLayout>
  )
}
