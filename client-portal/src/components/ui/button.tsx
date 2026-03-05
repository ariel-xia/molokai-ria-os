import { forwardRef, ButtonHTMLAttributes } from 'react'
import { clsx } from 'clsx'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold'
type Size = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  fullWidth?: boolean
}

const variantClasses: Record<Variant, string> = {
  primary: `
    bg-molokai-navy text-white hover:bg-molokai-navy-700
    border border-molokai-navy-700 shadow-sm
    active:bg-molokai-navy-800 disabled:opacity-50
  `,
  gold: `
    bg-molokai-gold text-molokai-navy hover:bg-molokai-gold-light
    border border-molokai-gold-dark shadow-sm
    active:bg-molokai-gold-dark disabled:opacity-50
    font-semibold
  `,
  secondary: `
    bg-white text-molokai-navy hover:bg-molokai-off-white
    border border-molokai-border shadow-sm
    active:bg-molokai-border/50 disabled:opacity-50
  `,
  ghost: `
    bg-transparent text-molokai-slate hover:bg-molokai-off-white hover:text-molokai-navy
    border border-transparent
    active:bg-molokai-border/50 disabled:opacity-50
  `,
  danger: `
    bg-molokai-danger text-white hover:bg-red-600
    border border-red-600 shadow-sm
    active:bg-red-700 disabled:opacity-50
  `,
}

const sizeClasses: Record<Size, string> = {
  sm: 'px-3 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-sm gap-2',
  lg: 'px-6 py-3 text-base gap-2.5',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      children,
      className,
      disabled,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={clsx(
          'inline-flex items-center justify-center rounded-lg font-heading font-medium',
          'transition-all duration-150 cursor-pointer',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-molokai-gold focus-visible:ring-offset-2',
          variantClasses[variant],
          sizeClasses[size],
          fullWidth && 'w-full',
          (disabled || loading) && 'cursor-not-allowed',
          className
        )}
        {...props}
      >
        {loading ? (
          <svg
            className="animate-spin w-4 h-4 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
        ) : leftIcon ? (
          <span className="flex-shrink-0">{leftIcon}</span>
        ) : null}
        {children}
        {!loading && rightIcon && <span className="flex-shrink-0">{rightIcon}</span>}
      </button>
    )
  }
)

Button.displayName = 'Button'
