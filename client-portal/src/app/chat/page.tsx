'use client'

import AuthenticatedLayout from '@/app/layout/authenticated-layout'
import ChatInterface from '@/components/chat/chat-interface'

export default function ChatPage() {
  return (
    <AuthenticatedLayout>
      <div className="h-full flex flex-col overflow-hidden">
        <ChatInterface />
      </div>
    </AuthenticatedLayout>
  )
}
