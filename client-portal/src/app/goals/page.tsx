'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import AuthenticatedLayout from '@/app/layout/authenticated-layout'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import GoalCard from '@/components/goals/goal-card'
import GoalForm from '@/components/goals/goal-form'
import ProjectionChart from '@/components/goals/projection-chart'
import type { Goal, CreateGoalInput } from '@/lib/api-client'
import { PlusIcon } from '@heroicons/react/24/outline'

// Initial mock goals
const INITIAL_GOALS: Goal[] = [
  {
    id: '1',
    name: 'Retirement Fund',
    type: 'retirement',
    targetAmount: 4500000,
    currentAmount: 2847391,
    monthlyContribution: 5000,
    targetDate: '2042-07-01',
    status: 'on_track',
    projectedOutcome: 4718000,
    createdAt: '2020-01-01T00:00:00Z',
  },
  {
    id: '2',
    name: 'College Education Fund',
    type: 'education',
    targetAmount: 350000,
    currentAmount: 124500,
    monthlyContribution: 800,
    targetDate: '2031-09-01',
    status: 'behind',
    projectedOutcome: 298000,
    createdAt: '2022-06-01T00:00:00Z',
  },
  {
    id: '3',
    name: 'Lake House',
    type: 'home',
    targetAmount: 450000,
    currentAmount: 187000,
    monthlyContribution: 2500,
    targetDate: '2028-06-01',
    status: 'on_track',
    projectedOutcome: 463000,
    createdAt: '2023-01-01T00:00:00Z',
  },
]

function computeProjection(goal: Goal) {
  const months = Math.max(0,
    Math.round((new Date(goal.targetDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.44))
  )
  const monthlyReturn = 0.07 / 12
  const points: { year: number; projected: number; required: number; contributions: number }[] = []
  let fv = goal.currentAmount
  let contributions = goal.currentAmount
  for (let m = 0; m <= months; m++) {
    fv = fv * (1 + monthlyReturn) + goal.monthlyContribution
    contributions += goal.monthlyContribution
    if (m % 12 === 0 || m === months) {
      points.push({
        year: new Date().getFullYear() + Math.floor(m / 12),
        projected: Math.round(fv),
        required: goal.targetAmount,
        contributions: Math.round(contributions),
      })
    }
  }
  return points
}

export default function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>(INITIAL_GOALS)
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null)
  const [saving, setSaving] = useState(false)
  const [selectedGoal, setSelectedGoal] = useState<Goal | null>(goals[0])

  const handleSave = async (data: CreateGoalInput) => {
    setSaving(true)
    await new Promise((r) => setTimeout(r, 800))

    if (editingGoal) {
      setGoals((prev) => prev.map((g) =>
        g.id === editingGoal.id ? {
          ...g,
          ...data,
          projectedOutcome: computeProjection({ ...g, ...data }).at(-1)?.projected || 0,
          status: 'on_track' as Goal['status'],
        } : g
      ))
      setEditingGoal(null)
    } else {
      const newGoal: Goal = {
        id: Date.now().toString(),
        ...data,
        status: 'on_track',
        projectedOutcome: 0,
        createdAt: new Date().toISOString(),
      }
      newGoal.projectedOutcome = computeProjection(newGoal).at(-1)?.projected || 0
      setGoals((prev) => [newGoal, ...prev])
      setSelectedGoal(newGoal)
    }

    setSaving(false)
    setShowAddModal(false)
  }

  const handleDelete = (id: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== id))
    if (selectedGoal?.id === id) {
      setSelectedGoal(goals.find((g) => g.id !== id) || null)
    }
  }

  const formatCurrency = (v: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v)

  const totalTarget = goals.reduce((sum, g) => sum + g.targetAmount, 0)
  const totalCurrent = goals.reduce((sum, g) => sum + g.currentAmount, 0)
  const onTrackCount = goals.filter((g) => g.status === 'on_track' || g.status === 'achieved').length

  return (
    <AuthenticatedLayout>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* Summary Strip */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-3 gap-4"
        >
          {[
            { label: 'Active Goals', value: goals.length.toString() },
            { label: 'On Track', value: `${onTrackCount}/${goals.length}` },
            { label: 'Total Progress', value: formatCurrency(totalCurrent) },
          ].map((stat) => (
            <Card key={stat.label} className="text-center">
              <p className="molokai-label mb-1">{stat.label}</p>
              <p className="font-heading font-bold text-2xl text-molokai-navy">{stat.value}</p>
            </Card>
          ))}
        </motion.div>

        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-heading font-semibold text-lg text-molokai-navy">Financial Goals</h2>
            <p className="text-xs text-molokai-slate font-body">Track and manage your long-term financial objectives</p>
          </div>
          <Button
            variant="gold"
            size="md"
            leftIcon={<PlusIcon className="w-4 h-4" />}
            onClick={() => { setEditingGoal(null); setShowAddModal(true) }}
          >
            Add Goal
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Goal Cards */}
          <div className="space-y-4">
            {goals.map((goal) => (
              <div key={goal.id} onClick={() => setSelectedGoal(goal)}>
                <GoalCard
                  goal={goal}
                  onEdit={(g) => { setEditingGoal(g); setShowAddModal(true) }}
                  onDelete={handleDelete}
                />
              </div>
            ))}

            {goals.length === 0 && (
              <div className="text-center py-12 bg-white rounded-xl border border-dashed border-molokai-border">
                <p className="text-molokai-slate font-body text-sm mb-3">No goals yet</p>
                <Button
                  variant="gold"
                  size="sm"
                  leftIcon={<PlusIcon className="w-3.5 h-3.5" />}
                  onClick={() => setShowAddModal(true)}
                >
                  Create your first goal
                </Button>
              </div>
            )}
          </div>

          {/* Projection Detail */}
          {selectedGoal && (
            <motion.div
              key={selectedGoal.id}
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              className="lg:col-span-2"
            >
              <Card>
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-heading font-semibold text-lg text-molokai-navy">{selectedGoal.name}</h3>
                    <p className="text-xs text-molokai-slate font-body capitalize mt-0.5">
                      {selectedGoal.type} · Assumed 7% annual return
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => { setEditingGoal(selectedGoal); setShowAddModal(true) }}
                  >
                    Edit
                  </Button>
                </div>

                <ProjectionChart
                  data={computeProjection(selectedGoal)}
                  targetAmount={selectedGoal.targetAmount}
                />

                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Current', value: formatCurrency(selectedGoal.currentAmount) },
                    { label: 'Target', value: formatCurrency(selectedGoal.targetAmount) },
                    { label: 'Projected', value: formatCurrency(selectedGoal.projectedOutcome) },
                    {
                      label: selectedGoal.projectedOutcome >= selectedGoal.targetAmount ? 'Surplus' : 'Shortfall',
                      value: formatCurrency(Math.abs(selectedGoal.projectedOutcome - selectedGoal.targetAmount)),
                      highlight: selectedGoal.projectedOutcome >= selectedGoal.targetAmount ? 'success' : 'warning'
                    },
                  ].map((stat) => (
                    <div key={stat.label} className="bg-molokai-off-white rounded-lg p-3">
                      <p className="text-xs text-molokai-slate font-body">{stat.label}</p>
                      <p className={`text-sm font-heading font-semibold mt-0.5 ${
                        stat.highlight === 'success' ? 'text-molokai-success' :
                        stat.highlight === 'warning' ? 'text-molokai-warning' :
                        'text-molokai-navy'
                      }`}>{stat.value}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-4 p-3 bg-molokai-off-white rounded-lg border border-molokai-border text-xs text-molokai-slate font-body">
                  💡 <strong>Projection assumes</strong> a 7% annual return, monthly compounding, and consistent contributions. Actual results will vary. This is not investment advice — consult your advisor for personalized planning.
                </div>
              </Card>
            </motion.div>
          )}
        </div>

        {/* Add/Edit Modal */}
        <Modal
          open={showAddModal}
          onClose={() => { setShowAddModal(false); setEditingGoal(null) }}
          title={editingGoal ? 'Edit Goal' : 'Create New Goal'}
          description="Define your financial objective and track your progress."
          size="lg"
        >
          <GoalForm
            initial={editingGoal || undefined}
            onSave={handleSave}
            onCancel={() => { setShowAddModal(false); setEditingGoal(null) }}
            loading={saving}
          />
        </Modal>
      </div>
    </AuthenticatedLayout>
  )
}
