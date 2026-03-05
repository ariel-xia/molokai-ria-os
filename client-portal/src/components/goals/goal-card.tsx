'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { format, differenceInMonths } from 'date-fns'
import type { Goal } from '@/lib/api-client'
import { GoalStatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  PencilSquareIcon,
  TrashIcon,
  HomeIcon,
  AcademicCapIcon,
  BuildingLibraryIcon,
  ShieldCheckIcon,
  StarIcon,
} from '@heroicons/react/24/outline'
import { clsx } from 'clsx'

const GOAL_ICONS: Record<Goal['type'], React.ElementType> = {
  retirement: BuildingLibraryIcon,
  education: AcademicCapIcon,
  home: HomeIcon,
  emergency: ShieldCheckIcon,
  custom: StarIcon,
}

const GOAL_COLORS: Record<Goal['type'], string> = {
  retirement: 'text-molokai-gold bg-molokai-gold/10',
  education: 'text-blue-600 bg-blue-50',
  home: 'text-emerald-600 bg-emerald-50',
  emergency: 'text-purple-600 bg-purple-50',
  custom: 'text-molokai-slate bg-molokai-off-white',
}

const STATUS_BAR_COLORS: Record<Goal['status'], string> = {
  on_track: 'bg-molokai-success',
  behind: 'bg-molokai-warning',
  at_risk: 'bg-molokai-danger',
  achieved: 'bg-molokai-gold',
}

const formatCurrency = (v: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)

interface GoalCardProps {
  goal: Goal
  onEdit: (goal: Goal) => void
  onDelete: (goalId: string) => void
}

export default function GoalCard({ goal, onEdit, onDelete }: GoalCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const Icon = GOAL_ICONS[goal.type]
  const iconClass = GOAL_COLORS[goal.type]
  const progress = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100)
  const targetDate = new Date(goal.targetDate)
  const monthsRemaining = Math.max(0, differenceInMonths(targetDate, new Date()))
  const projectedPercent = Math.min((goal.projectedOutcome / goal.targetAmount) * 100, 120)
  const onTrack = goal.projectedOutcome >= goal.targetAmount * 0.95

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-xl border border-molokai-border shadow-card p-5 hover:shadow-card-hover transition-shadow"
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={clsx('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0', iconClass)}>
            <Icon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-heading font-semibold text-molokai-navy">{goal.name}</h3>
            <p className="text-xs text-molokai-slate font-body capitalize mt-0.5">
              {goal.type.replace('_', ' ')} · Target: {format(targetDate, 'MMM yyyy')}
            </p>
          </div>
        </div>
        <GoalStatusBadge status={goal.status} />
      </div>

      {/* Progress Bar */}
      <div className="mb-3">
        <div className="flex items-center justify-between text-xs font-body text-molokai-slate mb-1.5">
          <span>{formatCurrency(goal.currentAmount)}</span>
          <span className="font-heading font-semibold text-molokai-navy">
            {progress.toFixed(0)}%
          </span>
          <span>{formatCurrency(goal.targetAmount)}</span>
        </div>
        <div className="h-2.5 bg-molokai-off-white rounded-full overflow-hidden border border-molokai-border/50">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.8, ease: 'easeOut', delay: 0.1 }}
            className={clsx('h-full rounded-full', STATUS_BAR_COLORS[goal.status])}
          />
        </div>
        {/* Projected outcome indicator */}
        {goal.projectedOutcome > 0 && projectedPercent < 100 && (
          <div className="relative mt-1 h-1 bg-molokai-off-white rounded-full overflow-visible">
            <div
              className="absolute -top-0.5 w-0.5 h-2 bg-molokai-slate-light rounded-full"
              style={{ left: `${Math.min(projectedPercent, 98)}%` }}
              title={`Projected: ${formatCurrency(goal.projectedOutcome)}`}
            />
          </div>
        )}
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="bg-molokai-off-white rounded-lg p-2.5">
          <p className="text-xs text-molokai-slate font-body">Monthly</p>
          <p className="text-sm font-heading font-semibold text-molokai-navy mt-0.5">
            {formatCurrency(goal.monthlyContribution)}
          </p>
        </div>
        <div className="bg-molokai-off-white rounded-lg p-2.5">
          <p className="text-xs text-molokai-slate font-body">Months Left</p>
          <p className="text-sm font-heading font-semibold text-molokai-navy mt-0.5">
            {monthsRemaining}
          </p>
        </div>
        <div className={clsx('rounded-lg p-2.5', onTrack ? 'bg-emerald-50' : 'bg-amber-50')}>
          <p className="text-xs text-molokai-slate font-body">Projected</p>
          <p className={clsx('text-sm font-heading font-semibold mt-0.5', onTrack ? 'text-emerald-700' : 'text-amber-700')}>
            {formatCurrency(goal.projectedOutcome)}
          </p>
        </div>
      </div>

      {/* Shortfall / Surplus */}
      {goal.status !== 'achieved' && (
        <div className={clsx(
          'rounded-lg px-3 py-2 mb-4 text-xs font-body',
          onTrack ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
        )}>
          {onTrack ? (
            <>✓ Projected surplus: <strong>{formatCurrency(goal.projectedOutcome - goal.targetAmount)}</strong></>
          ) : (
            <>⚠ Projected shortfall: <strong>{formatCurrency(goal.targetAmount - goal.projectedOutcome)}</strong> — consider increasing contributions</>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<PencilSquareIcon className="w-3.5 h-3.5" />}
          onClick={() => onEdit(goal)}
          className="flex-1"
        >
          Edit Goal
        </Button>
        {confirmDelete ? (
          <div className="flex items-center gap-1">
            <Button variant="danger" size="sm" onClick={() => onDelete(goal.id)}>
              Confirm
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setConfirmDelete(true)}
            className="text-molokai-slate hover:text-molokai-danger hover:bg-red-50"
          >
            <TrashIcon className="w-4 h-4" />
          </Button>
        )}
      </div>
    </motion.div>
  )
}
