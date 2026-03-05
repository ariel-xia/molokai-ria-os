'use client'

import { useEffect, useRef, memo } from 'react'
import { format } from 'date-fns'
import ReactMarkdown from 'react-markdown'
import rehypeSanitize from 'rehype-sanitize'
import { clsx } from 'clsx'
import type { Message } from '@/hooks/use-chat'
import { TypingIndicator } from '@/components/ui/loading'
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline'

interface MessageBubbleProps {
  message: Message
  isLast?: boolean
}

const MessageBubble = memo(function MessageBubble({ message, isLast }: MessageBubbleProps) {
  const { role, content, streaming, escalated, timestamp } = message

  if (role === 'system') {
    return (
      <div className="flex justify-center my-3 animate-fade-in">
        <div className="flex items-start gap-2 max-w-md bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          <ExclamationTriangleIcon className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-heading font-semibold text-amber-700 mb-0.5">
              Advisor Notification
            </p>
            <p className="text-xs text-amber-700 font-body">{content}</p>
          </div>
        </div>
      </div>
    )
  }

  if (role === 'user') {
    return (
      <div className="flex justify-end mb-4 animate-slide-in-right">
        <div className="flex flex-col items-end max-w-[75%]">
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-1 justify-end">
              {message.attachments.map((att, i) => (
                <div key={i} className="flex items-center gap-1 bg-molokai-gold/15 border border-molokai-gold/30 rounded-lg px-2 py-1">
                  <svg className="w-3 h-3 text-molokai-gold" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
                  </svg>
                  <span className="text-xs text-molokai-gold-dark font-body">{att}</span>
                </div>
              ))}
            </div>
          )}
          <div className="bg-molokai-navy text-white rounded-2xl rounded-tr-sm px-4 py-3 shadow-sm">
            <p className="text-sm font-body leading-relaxed">{content}</p>
          </div>
          <span className="text-xs text-molokai-slate-light mt-1 font-body">
            {format(timestamp, 'h:mm a')}
          </span>
        </div>
      </div>
    )
  }

  // Assistant
  return (
    <div className="flex items-start gap-3 mb-4 animate-slide-up">
      {/* Molokai Avatar */}
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-molokai-gold to-molokai-gold-dark flex items-center justify-center shadow-sm mt-0.5">
        <span className="text-molokai-navy font-heading font-black text-xs">M</span>
      </div>

      <div className="flex-1 min-w-0">
        <div className={clsx(
          'bg-white border rounded-2xl rounded-tl-sm px-4 py-3 shadow-card max-w-[85%]',
          escalated ? 'border-amber-200 bg-amber-50/50' : 'border-molokai-border'
        )}>
          {streaming && content === '' ? (
            <TypingIndicator />
          ) : (
            <div className={clsx(
              'prose prose-sm max-w-none',
              'prose-headings:font-heading prose-headings:text-molokai-navy prose-headings:font-semibold',
              'prose-p:text-molokai-navy prose-p:font-body prose-p:leading-relaxed',
              'prose-strong:text-molokai-navy prose-strong:font-semibold',
              'prose-ul:text-molokai-navy prose-ol:text-molokai-navy',
              'prose-li:font-body',
              'prose-a:text-molokai-gold prose-a:no-underline hover:prose-a:underline',
              'prose-table:text-sm prose-thead:bg-molokai-off-white',
              'prose-th:font-heading prose-th:text-molokai-navy prose-td:font-body',
              'prose-code:bg-molokai-off-white prose-code:text-molokai-navy prose-code:rounded prose-code:px-1',
              'prose-blockquote:border-molokai-gold prose-blockquote:text-molokai-slate',
            )}>
              <ReactMarkdown rehypePlugins={[rehypeSanitize]}>
                {content}
              </ReactMarkdown>
              {streaming && (
                <span className="inline-block w-0.5 h-4 bg-molokai-gold ml-0.5 animate-pulse align-text-bottom" />
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs text-molokai-slate-light font-body">
            Molokai AI · {format(timestamp, 'h:mm a')}
          </span>
          {escalated && (
            <span className="text-xs text-amber-600 font-body font-medium">
              · Escalated to advisor
            </span>
          )}
        </div>
      </div>
    </div>
  )
})

export default MessageBubble
