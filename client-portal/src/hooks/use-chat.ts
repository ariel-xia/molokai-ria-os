'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { useAuth } from '@/lib/auth-provider'
// uuid helper

// ─── Types ─────────────────────────────────────────────────────────────────────
export interface Message {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  attachments?: string[]
  escalated?: boolean
  streaming?: boolean
  timestamp: Date
}

export interface ChatSession {
  id: string
  createdAt: Date
  messages: Message[]
}

// ─── Mock AI Responses ─────────────────────────────────────────────────────────
const MOCK_RESPONSES: Record<string, string> = {
  portfolio: `## Your Portfolio Summary

Your portfolio is currently valued at **$2,847,391.50**, reflecting strong performance this year.

**Key Metrics:**
- Day Change: +$12,483.22 (+0.44%)
- YTD Return: +$187,291.40 (+7.04%)
- Total Gain/Loss Since Inception: +$623,847.12 (+28.06%)

Your top performers today are **GLD** (+1.41%) and **AAPL** (+0.55%). Your portfolio is well-diversified across U.S. equities, fixed income, alternatives, and real estate.

Would you like a detailed breakdown of any specific holding or asset class?`,

  transactions: `## Recent Transactions

Here are your most recent account transactions:

| Date | Description | Amount |
|------|-------------|--------|
| Feb 24, 2026 | Dividend - VTI | +$1,247.83 |
| Feb 20, 2026 | Rebalance - Sold GOOGL | -$3,420.00 |
| Feb 20, 2026 | Rebalance - Bought AGG | +$3,418.50 |
| Feb 15, 2026 | Monthly Advisory Fee | -$892.50 |
| Feb 01, 2026 | Monthly Contribution | +$5,000.00 |

Your next scheduled contribution of **$5,000** is on March 1st. Would you like to modify your contribution amount or schedule?`,

  goals: `## Your Financial Goals

You have **3 active goals** being tracked:

**1. Retirement at 65** ✅ On Track
- Target: $4,500,000 by 2042
- Current Progress: $2,847,391 (63.3%)
- Monthly Contribution: $5,000
- Projected Outcome: $4,718,000

**2. College Education Fund** ⚠️ Behind
- Target: $350,000 by 2031
- Current Progress: $124,500 (35.6%)
- Monthly Contribution: $800
- Projected Outcome: $298,000 *(consider increasing contributions)*

**3. Lake House Purchase** 🎯 On Track
- Target: $450,000 by 2028
- Current Progress: $187,000 (41.6%)
- Monthly Contribution: $2,500

Would you like to adjust contributions to any of these goals?`,

  meeting: `## Scheduling a Meeting

I'd be happy to help you schedule time with your advisor, **Michael Chen**.

Michael's next available appointment slots are:
- **Tuesday, March 3** at 2:00 PM or 4:00 PM
- **Wednesday, March 4** at 10:00 AM
- **Friday, March 6** at 11:00 AM

These would be 45-minute video calls via Zoom. 

To confirm a time, please let me know your preference, and I'll send a calendar invitation to your email at millsmj@mac.com.

Is there a specific topic you'd like to focus on for the meeting — such as the education fund gap we discussed, tax planning, or portfolio review?`,

  default: `I can help you with questions about your account, portfolio performance, goals, documents, and general financial information.

Here are some things you might want to ask:
- **Portfolio**: "What's my current portfolio value?" or "How are my investments performing?"
- **Goals**: "Am I on track for retirement?" or "Show me my savings goals"
- **Documents**: "Where can I find my Q4 statement?"
- **Meetings**: "I'd like to speak with my advisor"

For personalized investment advice, tax guidance, or complex financial planning questions, I'll connect you directly with your advisor, Michael Chen.

How can I assist you today?`,
}

function getResponse(message: string): string {
  const lower = message.toLowerCase()
  if (lower.includes('portfolio') || lower.includes('value') || lower.includes('investment')) {
    return MOCK_RESPONSES.portfolio
  }
  if (lower.includes('transaction') || lower.includes('recent') || lower.includes('activity')) {
    return MOCK_RESPONSES.transactions
  }
  if (lower.includes('goal') || lower.includes('retirement') || lower.includes('saving')) {
    return MOCK_RESPONSES.goals
  }
  if (lower.includes('meeting') || lower.includes('schedule') || lower.includes('advisor') || lower.includes('speak')) {
    return MOCK_RESPONSES.meeting
  }
  return MOCK_RESPONSES.default
}

async function* simulateStream(text: string): AsyncGenerator<string> {
  const words = text.split(' ')
  for (const word of words) {
    yield word + ' '
    await new Promise((r) => setTimeout(r, 18 + Math.random() * 30))
  }
}

// ─── useChat Hook ─────────────────────────────────────────────────────────────
export function useChat() {
  const { getToken, isAuthenticated } = useAuth()
  const [sessions, setSessions] = useState<ChatSession[]>([])
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [isStreaming, setIsStreaming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const currentSession = sessions.find((s) => s.id === currentSessionId) || null
  const messages = currentSession?.messages || []

  // Create initial session
  useEffect(() => {
    if (sessions.length === 0) {
      const id = Math.random().toString(36).slice(2)
      const session: ChatSession = { id, createdAt: new Date(), messages: [] }
      setSessions([session])
      setCurrentSessionId(id)
    }
  }, [sessions.length])

  const addMessage = useCallback((sessionId: string, msg: Message) => {
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId ? { ...s, messages: [...s.messages, msg] } : s
      )
    )
  }, [])

  const updateLastMessage = useCallback((sessionId: string, content: string, done = false) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s
        const msgs = [...s.messages]
        const last = msgs[msgs.length - 1]
        if (last?.role === 'assistant') {
          msgs[msgs.length - 1] = { ...last, content, streaming: !done }
        }
        return { ...s, messages: msgs }
      })
    )
  }, [])

  const sendMessage = useCallback(
    async (content: string, attachments?: string[]) => {
      if (!currentSessionId || isStreaming) return
      setError(null)

      const userMsg: Message = {
        id: Math.random().toString(36).slice(2),
        role: 'user',
        content,
        attachments,
        timestamp: new Date(),
      }
      addMessage(currentSessionId, userMsg)

      // Placeholder for streaming assistant response
      const assistantMsg: Message = {
        id: Math.random().toString(36).slice(2),
        role: 'assistant',
        content: '',
        streaming: true,
        timestamp: new Date(),
      }
      addMessage(currentSessionId, assistantMsg)
      setIsStreaming(true)

      const controller = new AbortController()
      abortRef.current = controller

      try {
        // Check if query should be escalated
        const lower = content.toLowerCase()
        const shouldEscalate = lower.includes('tax advice') ||
          lower.includes('should i buy') ||
          lower.includes('recommend') && lower.includes('invest')

        if (shouldEscalate) {
          // System escalation message
          await new Promise((r) => setTimeout(r, 300))
          const systemMsg: Message = {
            id: Math.random().toString(36).slice(2),
            role: 'system',
            content: 'This query has been flagged for advisor review. Your advisor Michael Chen will follow up within 1 business day.',
            escalated: true,
            timestamp: new Date(),
          }
          setSessions((prev) =>
            prev.map((s) => {
              if (s.id !== currentSessionId) return s
              // Remove streaming placeholder, add system message
              const msgs = s.messages.filter((m) => m.id !== assistantMsg.id)
              const partial = `I appreciate you asking about this. To ensure you receive appropriate guidance, I've **flagged this question for your advisor, Michael Chen**, who will provide personalized recommendations based on your complete financial picture.

This is because ${lower.includes('tax') ? 'tax advice requires consideration of your full tax situation' : 'investment recommendations need to account for your unique risk tolerance and goals'}.

**What happens next:**
- Your advisor will review your question
- You'll receive a response within 1 business day
- You can also schedule an urgent call if needed

Is there anything else I can help you with in the meantime?`
              const res: Message = {
                id: Math.random().toString(36).slice(2),
                role: 'assistant',
                content: partial,
                escalated: true,
                streaming: false,
                timestamp: new Date(),
              }
              return { ...s, messages: [...msgs, res, systemMsg] }
            })
          )
          setIsStreaming(false)
          return
        }

        // Normal streaming response
        const responseText = getResponse(content)
        let accumulated = ''

        for await (const chunk of simulateStream(responseText)) {
          if (controller.signal.aborted) break
          accumulated += chunk
          updateLastMessage(currentSessionId, accumulated, false)
        }

        if (!controller.signal.aborted) {
          updateLastMessage(currentSessionId, accumulated, true)
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError('Failed to get a response. Please try again.')
          updateLastMessage(currentSessionId, 'Sorry, I encountered an error. Please try again.', true)
        }
      } finally {
        setIsStreaming(false)
        abortRef.current = null
      }
    },
    [currentSessionId, isStreaming, addMessage, updateLastMessage]
  )

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort()
    setIsStreaming(false)
  }, [])

  const newSession = useCallback(() => {
    const id = Math.random().toString(36).slice(2)
    const session: ChatSession = { id, createdAt: new Date(), messages: [] }
    setSessions((prev) => [session, ...prev])
    setCurrentSessionId(id)
  }, [])

  const switchSession = useCallback((id: string) => {
    setCurrentSessionId(id)
  }, [])

  const deleteSession = useCallback((id: string) => {
    setSessions((prev) => {
      const updated = prev.filter((s) => s.id !== id)
      if (currentSessionId === id && updated.length > 0) {
        setCurrentSessionId(updated[0].id)
      }
      return updated
    })
  }, [currentSessionId])

  return {
    sessions,
    currentSession,
    messages,
    isStreaming,
    error,
    sendMessage,
    stopStreaming,
    newSession,
    switchSession,
    deleteSession,
  }
}
