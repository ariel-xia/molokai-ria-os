import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { format, formatDistanceToNow, parseISO } from 'date-fns'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Format currency (AUM, revenue, etc.)
export function formatCurrency(value: number, compact = false): string {
  if (compact) {
    if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)}B`
    if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`
    if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value)
}

// Format a number with commas
export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value)
}

// Format percentage
export function formatPct(value: number, decimals = 1): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(decimals)}%`
}

// Format date/time
export function formatDate(dateStr: string, fmt = 'MMM d, yyyy'): string {
  try {
    return format(parseISO(dateStr), fmt)
  } catch {
    return dateStr
  }
}

export function formatTime(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'h:mm a')
  } catch {
    return dateStr
  }
}

export function formatRelative(dateStr: string): string {
  try {
    return formatDistanceToNow(parseISO(dateStr), { addSuffix: true })
  } catch {
    return dateStr
  }
}

export function formatDateTime(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy h:mm a')
  } catch {
    return dateStr
  }
}

// File size formatting
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// Get initials from a name
export function getInitials(name: string): string {
  return name
    .split(' ')
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

// Severity helpers
export function getSeverityVariant(severity: string) {
  switch (severity) {
    case 'critical': return 'critical'
    case 'high': return 'high'
    case 'medium': return 'medium'
    case 'low': return 'low'
    default: return 'default'
  }
}

// Risk profile badge variant
export function getRiskVariant(risk: string) {
  switch (risk) {
    case 'Conservative': return 'info'
    case 'Moderate': return 'success'
    case 'Aggressive': return 'danger'
    default: return 'default'
  }
}

// Status badge variant
export function getStatusVariant(status: string) {
  switch (status) {
    case 'Active': return 'active'
    case 'Onboarding': return 'onboarding'
    case 'Prospect': return 'prospect'
    case 'Inactive': return 'inactive'
    default: return 'default'
  }
}

// Prep status colors
export function getPrepStatusLabel(status: string) {
  switch (status) {
    case 'ready': return { label: 'Ready', className: 'text-emerald-600' }
    case 'in-progress': return { label: 'Generating...', className: 'text-amber-600' }
    case 'not-started': return { label: 'Not Started', className: 'text-slate-400' }
    default: return { label: status, className: 'text-slate-400' }
  }
}

// Meeting type label
export function getMeetingTypeLabel(type: string): string {
  switch (type) {
    case 'review': return 'Annual Review'
    case 'onboarding': return 'Onboarding'
    case 'planning': return 'Planning Session'
    case 'ad-hoc': return 'Ad-hoc'
    default: return type
  }
}
