'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import ProjectionChart from './projection-chart'
import type { Goal, CreateGoalInput } from '@/lib/api-client'

const GOAL_TYPE_OPTIONS = [
  { value: 'retirement', label: '🏛 Retirement' },
  { value: 'education', label: '🎓 Education' },
  { value: 'home', label: '🏠 Home Purchase' },
  { value: 'emergency', label: '🛡 Emergency Fund' },
  { value: 'custom', label: '⭐ Custom Goal' },
]

interface GoalFormProps {
  initial?: Goal
  onSave: (data: CreateGoalInput) => Promise<void>
  onCancel: () => void
  loading?: boolean
}

function computeProjection(
  currentAmount: number,
  monthlyContribution: number,
  targetDate: string,
  annualReturn = 0.07
) {
  if (!targetDate) return []
  const months = Math.max(
    0,
    Math.round((new Date(targetDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.44))
  )
  const monthlyReturn = annualReturn / 12
  const points: { year: number; projected: number; required: number; contributions: number }[] = []
  const years = Math.ceil(months / 12)

  let fv = currentAmount
  let contributions = currentAmount
  for (let m = 0; m <= months; m++) {
    fv = fv * (1 + monthlyReturn) + monthlyContribution
    contributions += monthlyContribution
    if (m % 12 === 0 || m === months) {
      points.push({
        year: new Date().getFullYear() + Math.floor(m / 12),
        projected: Math.round(fv),
        required: 0,
        contributions: Math.round(contributions),
      })
    }
  }
  return points
}

export default function GoalForm({ initial, onSave, onCancel, loading }: GoalFormProps) {
  const [type, setType] = useState<string>(initial?.type || 'retirement')
  const [name, setName] = useState(initial?.name || '')
  const [targetAmount, setTargetAmount] = useState(
    initial ? String(initial.targetAmount) : ''
  )
  const [currentAmount, setCurrentAmount] = useState(
    initial ? String(initial.currentAmount) : ''
  )
  const [monthly, setMonthly] = useState(
    initial ? String(initial.monthlyContribution) : ''
  )
  const [targetDate, setTargetDate] = useState(
    initial ? initial.targetDate.slice(0, 10) : ''
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [projectionData, setProjectionData] = useState<ReturnType<typeof computeProjection>>([])

  // Auto-fill name based on type
  useEffect(() => {
    if (!initial && !name) {
      const names: Record<string, string> = {
        retirement: 'Retirement Fund',
        education: 'Education Fund',
        home: 'Home Down Payment',
        emergency: 'Emergency Fund',
        custom: 'Custom Goal',
      }
      setName(names[type] || '')
    }
  }, [type, initial, name])

  // Update projection
  useEffect(() => {
    const ca = parseFloat(currentAmount) || 0
    const mc = parseFloat(monthly) || 0
    if (targetDate) {
      setProjectionData(computeProjection(ca, mc, targetDate))
    }
  }, [currentAmount, monthly, targetDate])

  const validate = () => {
    const e: Record<string, string> = {}
    if (!name.trim()) e.name = 'Goal name is required'
    if (!targetAmount || parseFloat(targetAmount) <= 0) e.targetAmount = 'Enter a valid target amount'
    if (!targetDate) e.targetDate = 'Target date is required'
    if (new Date(targetDate) <= new Date()) e.targetDate = 'Target date must be in the future'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleSubmit = async () => {
    if (!validate()) return
    await onSave({
      name: name.trim(),
      type: type as Goal['type'],
      targetAmount: parseFloat(targetAmount),
      currentAmount: parseFloat(currentAmount) || 0,
      monthlyContribution: parseFloat(monthly) || 0,
      targetDate,
    })
  }

  const projectedValue = projectionData[projectionData.length - 1]?.projected || 0
  const target = parseFloat(targetAmount) || 0
  const onTrack = projectedValue >= target * 0.95

  return (
    <div className="space-y-5">
      {/* Goal Type */}
      <Select
        label="Goal Type"
        options={GOAL_TYPE_OPTIONS}
        value={type}
        onChange={setType}
        fullWidth
        required
      />

      {/* Name */}
      <Input
        label="Goal Name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. Retirement at 65"
        fullWidth
        required
        error={errors.name}
      />

      <div className="grid grid-cols-2 gap-4">
        {/* Target Amount */}
        <Input
          label="Target Amount"
          value={targetAmount}
          onChange={(e) => setTargetAmount(e.target.value)}
          placeholder="500,000"
          type="number"
          min="0"
          fullWidth
          required
          error={errors.targetAmount}
          leftIcon={<span className="text-sm text-molokai-slate">$</span>}
        />

        {/* Current Amount */}
        <Input
          label="Current Saved"
          value={currentAmount}
          onChange={(e) => setCurrentAmount(e.target.value)}
          placeholder="0"
          type="number"
          min="0"
          fullWidth
          leftIcon={<span className="text-sm text-molokai-slate">$</span>}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Monthly Contribution */}
        <Input
          label="Monthly Contribution"
          value={monthly}
          onChange={(e) => setMonthly(e.target.value)}
          placeholder="500"
          type="number"
          min="0"
          fullWidth
          leftIcon={<span className="text-sm text-molokai-slate">$</span>}
        />

        {/* Target Date */}
        <Input
          label="Target Date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          type="date"
          fullWidth
          required
          error={errors.targetDate}
        />
      </div>

      {/* Projection Preview */}
      {projectionData.length > 0 && (
        <div className="bg-molokai-off-white rounded-xl p-4 border border-molokai-border">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-heading font-semibold text-molokai-navy">Projection Preview</p>
            <span className={`text-xs font-body font-medium px-2 py-0.5 rounded-full ${
              onTrack ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
            }`}>
              {onTrack ? '✓ On Track' : '⚠ Behind Target'}
            </span>
          </div>
          <ProjectionChart data={projectionData} targetAmount={target} compact />
          <div className="flex justify-between text-xs font-body text-molokai-slate mt-2">
            <span>Projected at target date: <strong className="text-molokai-navy">
              {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(projectedValue)}
            </strong></span>
            <span>Goal: <strong className="text-molokai-navy">
              {new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(target)}
            </strong></span>
          </div>
        </div>
      )}

      {/* Buttons */}
      <div className="flex gap-3 pt-2">
        <Button variant="secondary" onClick={onCancel} fullWidth disabled={loading}>
          Cancel
        </Button>
        <Button variant="gold" onClick={handleSubmit} fullWidth loading={loading}>
          {initial ? 'Save Changes' : 'Create Goal'}
        </Button>
      </div>
    </div>
  )
}
