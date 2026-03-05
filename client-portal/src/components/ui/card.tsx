import { forwardRef, HTMLAttributes, ReactNode } from 'react'
import { clsx } from 'clsx'

// ─── Card ─────────────────────────────────────────────────────────────────────
interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'bordered' | 'navy'
  noPadding?: boolean
  hover?: boolean
}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ variant = 'default', noPadding = false, hover = false, children, className, ...props }, ref) => {
    const variantClasses = {
      default: 'bg-white border border-molokai-border shadow-card',
      elevated: 'bg-white border border-molokai-border shadow-card-hover',
      bordered: 'bg-white border-2 border-molokai-border',
      navy: 'bg-molokai-navy border border-white/10',
    }

    return (
      <div
        ref={ref}
        className={clsx(
          'rounded-xl overflow-hidden',
          variantClasses[variant],
          !noPadding && 'p-6',
          hover && 'transition-shadow duration-200 hover:shadow-card-hover cursor-pointer',
          className
        )}
        {...props}
      >
        {children}
      </div>
    )
  }
)
Card.displayName = 'Card'

// ─── Card Header ─────────────────────────────────────────────────────────────
interface CardHeaderProps extends HTMLAttributes<HTMLDivElement> {
  title: string
  subtitle?: string
  action?: ReactNode
}

export function CardHeader({ title, subtitle, action, className, ...props }: CardHeaderProps) {
  return (
    <div
      className={clsx('flex items-start justify-between mb-4', className)}
      {...props}
    >
      <div>
        <h3 className="font-heading font-semibold text-molokai-navy text-base">{title}</h3>
        {subtitle && (
          <p className="text-xs text-molokai-slate mt-0.5 font-body">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex-shrink-0 ml-4">{action}</div>}
    </div>
  )
}

// ─── Card Body ────────────────────────────────────────────────────────────────
export function CardBody({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx('', className)} {...props}>
      {children}
    </div>
  )
}

// ─── Card Footer ─────────────────────────────────────────────────────────────
export function CardFooter({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx(
        'mt-4 pt-4 border-t border-molokai-border flex items-center justify-between',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
interface StatCardProps {
  label: string
  value: string
  change?: string
  changePositive?: boolean
  icon?: ReactNode
  className?: string
}

export function StatCard({ label, value, change, changePositive, icon, className }: StatCardProps) {
  return (
    <Card className={clsx('relative overflow-hidden', className)}>
      {icon && (
        <div className="absolute top-5 right-5 w-10 h-10 rounded-lg bg-molokai-off-white flex items-center justify-center text-molokai-slate">
          {icon}
        </div>
      )}
      <p className="text-xs font-body text-molokai-slate uppercase tracking-wider mb-1.5">{label}</p>
      <p className="font-heading font-bold text-2xl text-molokai-navy">{value}</p>
      {change !== undefined && (
        <p className={clsx(
          'text-sm font-body mt-1 font-medium',
          changePositive ? 'text-molokai-success' : 'text-molokai-danger'
        )}>
          {changePositive ? '▲' : '▼'} {change}
        </p>
      )}
    </Card>
  )
}
