'use client'

import { Card } from '@/components/ui/card'
import { CreditCardIcon } from '@heroicons/react/24/outline'

export default function BillingPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading font-bold text-2xl text-molokai-navy">Billing</h1>
        <p className="text-sm text-molokai-slate mt-1">Subscription and payment management</p>
      </div>
      <Card className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-4">
          <CreditCardIcon className="w-7 h-7 text-molokai-slate" />
        </div>
        <h2 className="font-heading font-bold text-xl text-molokai-navy mb-2">Billing Management</h2>
        <p className="text-molokai-slate text-sm max-w-md">
          Subscription details, usage invoices, and payment methods managed by your firm administrator.
        </p>
      </Card>
    </div>
  )
}
