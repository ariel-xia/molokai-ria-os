import { forwardRef, InputHTMLAttributes, ReactNode } from 'react'
import { clsx } from 'clsx'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helper?: string
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  fullWidth?: boolean
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { label, error, helper, leftIcon, rightIcon, fullWidth = false, className, id, ...props },
    ref
  ) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, '-')

    return (
      <div className={clsx('flex flex-col gap-1.5', fullWidth && 'w-full')}>
        {label && (
          <label
            htmlFor={inputId}
            className="text-xs font-heading font-semibold text-molokai-navy uppercase tracking-wider"
          >
            {label}
            {props.required && <span className="text-molokai-gold ml-0.5">*</span>}
          </label>
        )}
        <div className="relative">
          {leftIcon && (
            <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-molokai-slate">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            className={clsx(
              'w-full rounded-lg border bg-white font-body text-sm text-molokai-navy',
              'placeholder:text-molokai-slate-light',
              'transition-all duration-150',
              'focus:outline-none focus:ring-2 focus:ring-molokai-gold/30 focus:border-molokai-gold',
              error
                ? 'border-molokai-danger focus:ring-molokai-danger/20 focus:border-molokai-danger'
                : 'border-molokai-border hover:border-molokai-border-dark',
              leftIcon ? 'pl-9' : 'pl-3',
              rightIcon ? 'pr-9' : 'pr-3',
              'py-2.5',
              className
            )}
            {...props}
          />
          {rightIcon && (
            <div className="absolute inset-y-0 right-0 flex items-center pr-3 text-molokai-slate">
              {rightIcon}
            </div>
          )}
        </div>
        {error && (
          <p className="text-xs text-molokai-danger font-body flex items-center gap-1">
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {error}
          </p>
        )}
        {helper && !error && (
          <p className="text-xs text-molokai-slate font-body">{helper}</p>
        )}
      </div>
    )
  }
)

Input.displayName = 'Input'

// ─── Select ───────────────────────────────────────────────────────────────────
interface SelectProps {
  label?: string
  error?: string
  helper?: string
  fullWidth?: boolean
  options: { value: string; label: string }[]
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  required?: boolean
  disabled?: boolean
}

export function Select({
  label,
  error,
  helper,
  fullWidth,
  options,
  value,
  onChange,
  placeholder,
  required,
  disabled,
}: SelectProps) {
  return (
    <div className={clsx('flex flex-col gap-1.5', fullWidth && 'w-full')}>
      {label && (
        <label className="text-xs font-heading font-semibold text-molokai-navy uppercase tracking-wider">
          {label}
          {required && <span className="text-molokai-gold ml-0.5">*</span>}
        </label>
      )}
      <select
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={disabled}
        className={clsx(
          'w-full rounded-lg border bg-white font-body text-sm text-molokai-navy',
          'transition-all duration-150 py-2.5 px-3 pr-8 appearance-none',
          'focus:outline-none focus:ring-2 focus:ring-molokai-gold/30 focus:border-molokai-gold',
          error
            ? 'border-molokai-danger'
            : 'border-molokai-border hover:border-molokai-border-dark',
          disabled && 'opacity-50 cursor-not-allowed bg-molokai-off-white',
        )}
        style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke='%2364748B'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M19 9l-7 7-7-7'/%3E%3C/svg%3E")`, backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.5rem center', backgroundSize: '1.2rem' }}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {error && <p className="text-xs text-molokai-danger font-body">{error}</p>}
      {helper && !error && <p className="text-xs text-molokai-slate font-body">{helper}</p>}
    </div>
  )
}

// ─── Textarea ─────────────────────────────────────────────────────────────────
interface TextareaProps {
  label?: string
  error?: string
  helper?: string
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  rows?: number
  required?: boolean
  fullWidth?: boolean
}

export function Textarea({
  label, error, helper, value, onChange, placeholder, rows = 4, required, fullWidth
}: TextareaProps) {
  return (
    <div className={clsx('flex flex-col gap-1.5', fullWidth && 'w-full')}>
      {label && (
        <label className="text-xs font-heading font-semibold text-molokai-navy uppercase tracking-wider">
          {label}
          {required && <span className="text-molokai-gold ml-0.5">*</span>}
        </label>
      )}
      <textarea
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        required={required}
        className={clsx(
          'w-full rounded-lg border bg-white font-body text-sm text-molokai-navy',
          'placeholder:text-molokai-slate-light resize-none',
          'transition-all duration-150 py-2.5 px-3',
          'focus:outline-none focus:ring-2 focus:ring-molokai-gold/30 focus:border-molokai-gold',
          error
            ? 'border-molokai-danger'
            : 'border-molokai-border hover:border-molokai-border-dark',
        )}
      />
      {error && <p className="text-xs text-molokai-danger font-body">{error}</p>}
      {helper && !error && <p className="text-xs text-molokai-slate font-body">{helper}</p>}
    </div>
  )
}
