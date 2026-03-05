'use client'

import {
  useState, useRef, useEffect, useCallback, KeyboardEvent, ChangeEvent
} from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useChat } from '@/hooks/use-chat'
import MessageBubble from './message-bubble'
import { Button } from '@/components/ui/button'
import {
  PaperAirplaneIcon,
  PaperClipIcon,
  StopIcon,
  PlusIcon,
  XMarkIcon,
  InformationCircleIcon,
} from '@heroicons/react/24/outline'
import { SparklesIcon } from '@heroicons/react/24/solid'
import { clsx } from 'clsx'

const QUICK_ACTIONS = [
  { label: "What's my portfolio value?", icon: '📊' },
  { label: 'Show my recent transactions', icon: '📋' },
  { label: 'What are my goals?', icon: '🎯' },
  { label: 'Schedule a meeting', icon: '📅' },
]

export default function ChatInterface() {
  const {
    messages,
    sessions,
    currentSession,
    isStreaming,
    error,
    sendMessage,
    stopStreaming,
    newSession,
    switchSession,
  } = useChat()

  const [input, setInput] = useState('')
  const [attachments, setAttachments] = useState<File[]>([])
  const [showSidebar, setShowSidebar] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const handleSend = useCallback(async () => {
    const trimmed = input.trim()
    if (!trimmed || isStreaming) return
    const attNames = attachments.map((f) => f.name)
    setInput('')
    setAttachments([])
    await sendMessage(trimmed, attNames.length > 0 ? attNames : undefined)
  }, [input, isStreaming, attachments, sendMessage])

  const handleKeyDown = useCallback((e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [handleSend])

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    setAttachments((prev) => [...prev, ...files].slice(0, 5))
  }

  const removeAttachment = (idx: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== idx))
  }

  const isEmpty = messages.length === 0

  return (
    <div className="flex h-full">
      {/* ── Session History Sidebar ─────────────────────────────────────── */}
      <AnimatePresence>
        {showSidebar && (
          <motion.div
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 240, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-r border-molokai-border bg-white overflow-hidden flex-shrink-0"
          >
            <div className="p-3">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-heading font-semibold text-xs text-molokai-navy uppercase tracking-wider">
                  Chat History
                </h3>
                <button
                  onClick={newSession}
                  className="p-1 rounded-md text-molokai-slate hover:text-molokai-navy hover:bg-molokai-off-white transition-colors"
                  title="New chat"
                >
                  <PlusIcon className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1">
                {sessions.map((session) => {
                  const preview = session.messages.find((m) => m.role === 'user')?.content
                  const isActive = session.id === currentSession?.id
                  return (
                    <button
                      key={session.id}
                      onClick={() => switchSession(session.id)}
                      className={clsx(
                        'w-full text-left rounded-lg px-3 py-2 transition-colors',
                        isActive
                          ? 'bg-molokai-navy text-white'
                          : 'hover:bg-molokai-off-white text-molokai-slate'
                      )}
                    >
                      <p className={clsx(
                        'text-xs font-body truncate',
                        isActive ? 'text-white' : 'text-molokai-navy'
                      )}>
                        {preview ? preview.slice(0, 40) + (preview.length > 40 ? '...' : '') : 'New conversation'}
                      </p>
                      <p className={clsx('text-xs mt-0.5', isActive ? 'text-white/60' : 'text-molokai-slate-light')}>
                        {session.messages.length} messages
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Main Chat Area ───────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Disclaimer Banner */}
        <div className="flex items-center gap-2 bg-molokai-off-white border-b border-molokai-border px-4 py-2.5 flex-shrink-0">
          <InformationCircleIcon className="w-4 h-4 text-molokai-slate flex-shrink-0" />
          <p className="text-xs text-molokai-slate font-body">
            I can help with questions about your account, goals, and documents. For investment advice, I&apos;ll connect you with your advisor.
          </p>
          <button
            onClick={() => setShowSidebar((s) => !s)}
            className="ml-auto flex-shrink-0 text-xs text-molokai-slate hover:text-molokai-navy font-medium font-body"
          >
            {showSidebar ? 'Hide' : 'History'}
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
          {isEmpty ? (
            // Empty state — welcome screen
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center justify-center h-full text-center py-12"
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-molokai-gold to-molokai-gold-dark flex items-center justify-center shadow-lg mb-5">
                <SparklesIcon className="w-8 h-8 text-molokai-navy" />
              </div>
              <h2 className="font-heading font-bold text-2xl text-molokai-navy mb-2">
                How can I help you today?
              </h2>
              <p className="text-molokai-slate text-sm font-body max-w-md mb-8">
                Ask me about your portfolio, goals, documents, or anything else related to your account. I&apos;m here to help.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-lg">
                {QUICK_ACTIONS.map((action) => (
                  <button
                    key={action.label}
                    onClick={() => sendMessage(action.label)}
                    className="flex items-center gap-2.5 text-left px-4 py-3 rounded-xl border border-molokai-border bg-white hover:border-molokai-gold/50 hover:bg-molokai-gold/5 transition-all group shadow-card"
                  >
                    <span className="text-lg">{action.icon}</span>
                    <span className="text-sm font-body text-molokai-navy group-hover:text-molokai-navy">
                      {action.label}
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="max-w-3xl mx-auto">
              {messages.map((msg, i) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  isLast={i === messages.length - 1}
                />
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="px-4 md:px-8 py-2">
            <div className="max-w-3xl mx-auto bg-red-50 border border-red-200 rounded-lg px-4 py-2">
              <p className="text-xs text-red-700 font-body">{error}</p>
            </div>
          </div>
        )}

        {/* Input Area */}
        <div className="border-t border-molokai-border bg-white px-4 md:px-8 py-4 flex-shrink-0">
          <div className="max-w-3xl mx-auto">
            {/* Attachments Preview */}
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {attachments.map((file, i) => (
                  <div key={i} className="flex items-center gap-1.5 bg-molokai-off-white border border-molokai-border rounded-lg px-2.5 py-1.5">
                    <svg className="w-3.5 h-3.5 text-molokai-gold" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
                    </svg>
                    <span className="text-xs text-molokai-navy font-body max-w-[120px] truncate">{file.name}</span>
                    <button onClick={() => removeAttachment(i)} className="text-molokai-slate hover:text-molokai-navy">
                      <XMarkIcon className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Text Input */}
            <div className="flex items-end gap-2 bg-molokai-off-white border border-molokai-border rounded-2xl p-2 focus-within:border-molokai-gold focus-within:ring-2 focus-within:ring-molokai-gold/20 transition-all">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                multiple
                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                className="hidden"
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="p-2 rounded-xl text-molokai-slate hover:text-molokai-navy hover:bg-white transition-colors flex-shrink-0"
                title="Attach file"
                disabled={isStreaming}
              >
                <PaperClipIcon className="w-5 h-5" />
              </button>

              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about your portfolio, goals, documents..."
                rows={1}
                disabled={isStreaming}
                className="flex-1 bg-transparent resize-none text-sm font-body text-molokai-navy placeholder:text-molokai-slate-light focus:outline-none py-2 max-h-32 overflow-y-auto disabled:opacity-60"
                style={{ lineHeight: '1.5' }}
                onInput={(e) => {
                  const el = e.currentTarget
                  el.style.height = 'auto'
                  el.style.height = Math.min(el.scrollHeight, 128) + 'px'
                }}
              />

              {isStreaming ? (
                <button
                  onClick={stopStreaming}
                  className="p-2 rounded-xl bg-molokai-danger/10 text-molokai-danger hover:bg-molokai-danger/20 transition-colors flex-shrink-0"
                  title="Stop generating"
                >
                  <StopIcon className="w-5 h-5" />
                </button>
              ) : (
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || isStreaming}
                  className={clsx(
                    'p-2 rounded-xl transition-all flex-shrink-0',
                    input.trim()
                      ? 'bg-molokai-navy text-white hover:bg-molokai-navy-700 shadow-sm'
                      : 'bg-molokai-border text-molokai-slate-light cursor-not-allowed'
                  )}
                  title="Send message"
                >
                  <PaperAirplaneIcon className="w-5 h-5" />
                </button>
              )}
            </div>

            <p className="text-center text-xs text-molokai-slate-light font-body mt-2">
              All conversations are archived for compliance purposes.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
