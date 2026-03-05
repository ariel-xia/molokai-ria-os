import { HTMLAttributes } from 'react'
import { clsx } from 'clsx'

// ─── Spinner ──────────────────────────────────────────────────────────────────
interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg'
  className?: string
  color?: 'gold' | 'white' | 'navy'
}

const spinnerSizes = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-10 h-10' }
const spinnerColors = {
  gold: 'border-molokai-gold',
  white: 'border-white',
  navy: 'border-molokai-navy',
}

export function Spinner({ size = 'md', className, color = 'gold' }: SpinnerProps) {
  return (
    <div
      className={clsx(
        'rounded-full border-2 border-t-transparent animate-spin',
        spinnerSizes[size],
        spinnerColors[color],
        className
      )}
    />
  )
}

// ─── Full Page Loader ─────────────────────────────────────────────────────────
export function PageLoader({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-64 gap-4">
      <Spinner size="lg" />
      <p className="text-sm text-molokai-slate font-body">{message}</p>
    </div>
  )
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  width?: string | number
  height?: string | number
  rounded?: boolean
}

export function Skeleton({ width, height, rounded = false, className, style, ...props }: SkeletonProps) {
  return (
    <div
      className={clsx(
        'animate-pulse bg-gradient-to-r from-molokai-border via-molokai-off-white to-molokai-border bg-[length:200%_100%]',
        rounded ? 'rounded-full' : 'rounded-md',
        className
      )}
      style={{ width, height: height || '1em', ...style }}
      {...props}
    />
  )
}

// ─── Skeleton Card ────────────────────────────────────────────────────────────
export function SkeletonCard({ rows = 3 }: { rows?: number }) {
  return (
    <div className="bg-white rounded-xl border border-molokai-border p-6 space-y-3">
      <Skeleton height={20} width="60%" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} height={14} width={`${80 - i * 10}%`} />
      ))}
    </div>
  )
}

// ─── Table Skeleton ───────────────────────────────────────────────────────────
export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2">
      <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} height={12} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} height={16} width={`${60 + Math.random() * 30}%`} />
          ))}
        </div>
      ))}
    </div>
  )
}

// ─── Typing Indicator ─────────────────────────────────────────────────────────
export function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-3 py-2">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-2 h-2 bg-molokai-slate-light rounded-full animate-typing"
          style={{ animationDelay: `${i * 0.16}s` }}
        />
      ))}
    </div>
  )
}
