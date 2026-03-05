'use client'

import { ClientTable } from '@/components/clients/client-table'
import { PlusIcon } from '@heroicons/react/24/outline'
import { Button } from '@/components/ui/button'

export default function ClientsPage() {
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-heading font-bold text-2xl text-molokai-navy">Clients</h1>
          <p className="text-sm text-molokai-slate mt-1">Manage your book of business</p>
        </div>
        <Button
          variant="gold"
          icon={<PlusIcon className="w-4 h-4" />}
        >
          Add Client
        </Button>
      </div>

      <ClientTable />
    </div>
  )
}
