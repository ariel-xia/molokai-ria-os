import { HTMLAttributes } from 'react'
import { clsx } from 'clsx'

type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'gold' | 'navy' | 'info'
type BadgeSize = 'sm' | 'md'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  size?: BadgeSize
  dot?: boolean
}

const variantClasses: Record<BadgeVariant, string> = {
  default: 'bg-molokai-off-white text-molokai-slate border border-molokai-border',
  success: 'bg-molokai-success-light text-emerald-700 border border-emerald-200',
  warning: 'bg-molokai-warning-light text-amber-700 border border-amber-200',
  danger: 'bg-molokai-danger-light text-red-700 border border-red-200',
  gold: 'bg-molokai-gold/15 text-molokai-gold-dark border border-molokai-gold/30',
  navy: 'bg-molokai-navy text-white border border-molokai-navy-700',
  info: 'bg-blue-50 text-blue-700 border border-blue-200',
}

const dotColors: Record<BadgeVariant, string> = {
  default: 'bg-molokai-slate',
  success: 'bg-molokai-success',
  warning: 'bg-molokai-warning',
  danger: 'bg-molokai-danger',
  gold: 'bg-molokai-gold',
  navy: 'bg-white',
  info: 'bg-blue-500',
}

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'text-xs px-2 py-0.5',
  md: 'text-xs px-2.5 py-1',
}

export function Badge({
  variant = 'default',
  size = 'sm',
  dot = false,
  children,
  className,
  ...props
}: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full font-heading font-medium',
        variantClasses[variant],
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {dot && (
        <span className={clsx('w-1.5 h-1.5 rounded-full flex-shrink-0', dotColors[variant])} />
      )}
      {children}
    </span>
  )
}

// ─── Status Badge mapping ─────────────────────────────────────────────────────
export function GoalStatusBadge({ status }: { status: string }) {
  const map: Record<string, { variant: BadgeVariant; label: string }> = {
    on_track: { variant: 'success', label: 'On Track' },
    behind: { variant: 'warning', label: 'Behind' },
    at_risk: { variant: 'danger', label: 'At Risk' },
    achieved: { variant: 'gold', label: 'Achieved' },
  }
  const config = map[status] || { variant: 'default', label: status }
  return <Badge variant={config.variant} dot>{config.label}</Badge>
}
