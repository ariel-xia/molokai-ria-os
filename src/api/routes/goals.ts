// ─────────────────────────────────────────────────────────────
// src/api/routes/goals.ts
// Goal tracking API — CRUD + deterministic projection
// ─────────────────────────────────────────────────────────────

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { requirePermissions } from '../middleware/auth';
import { GoalCalculatorAgent } from '../../agents/client-facing/goal-calculator';
import { GoalTracker, GoalType } from '../../types/client';
import { UserRole } from '../../types/auth';
import logger from '../../lib/logger';

const router = Router();

// In-memory store — replace with Cosmos in production
const _goals = new Map<string, GoalTracker[]>();

function getClientGoals(clientId: string): GoalTracker[] {
  return _goals.get(clientId) ?? [];
}

// ── GET /api/goals/:clientId ──────────────────────────────────
router.get(
  '/:clientId',
  requirePermissions('read:goals'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const user = req.user!;

    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const goals = getClientGoals(clientId);
    res.json({ clientId, goals, total: goals.length });
  },
);

// ── POST /api/goals/:clientId ─────────────────────────────────
router.post(
  '/:clientId',
  requirePermissions('write:goals'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const user = req.user!;

    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const {
      goalType, name, targetAmount, currentAmount = 0,
      targetDate, monthlyContribution = 0, notes,
    } = req.body as {
      goalType: GoalType;
      name: string;
      targetAmount: number;
      currentAmount?: number;
      targetDate: string;
      monthlyContribution?: number;
      notes?: string;
    };

    if (!goalType || !name || !targetAmount || !targetDate) {
      res.status(400).json({ error: 'goalType, name, targetAmount, targetDate are required' });
      return;
    }

    const validGoalTypes: GoalType[] = [
      'RETIREMENT', 'EDUCATION', 'HOME_PURCHASE', 'EMERGENCY_FUND', 'WEALTH_BUILDING', 'OTHER',
    ];
    if (!validGoalTypes.includes(goalType)) {
      res.status(400).json({ error: `Invalid goalType. Must be one of: ${validGoalTypes.join(', ')}` });
      return;
    }

    // Calculate projection
    const targetDateObj = new Date(targetDate);
    const yearsToTarget = Math.max(0.1, (targetDateObj.getTime() - Date.now()) / (365.25 * 86400_000));
    const calc = new GoalCalculatorAgent();
    const projection = calc.projectGoal({
      currentAmount,
      monthlyContribution,
      expectedAnnualReturn: 0.07,
      inflationRate: 0.03,
      years: yearsToTarget,
      targetAmount,
    });

    const goal: GoalTracker = {
      goalId: uuidv4(),
      clientId,
      goalType,
      name,
      targetAmount,
      currentAmount,
      targetDate: targetDateObj,
      monthlyContribution,
      projectedValue: projection.projectedValue,
      projectedSuccessProbability: projection.onTrack ? 0.82 : 0.41,
      onTrack: projection.onTrack,
      createdAt: new Date(),
      updatedAt: new Date(),
      notes,
    };

    const existing = getClientGoals(clientId);
    _goals.set(clientId, [...existing, goal]);

    logger.info('[Goals] Goal created', { goalId: goal.goalId, clientId, goalType });
    res.status(201).json(goal);
  },
);

// ── PUT /api/goals/:clientId/:goalId ─────────────────────────
router.put(
  '/:clientId/:goalId',
  requirePermissions('write:goals'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId, goalId } = req.params;
    const user = req.user!;

    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const goals = getClientGoals(clientId);
    const idx = goals.findIndex((g) => g.goalId === goalId);
    if (idx === -1) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }

    const updates = req.body as Partial<GoalTracker>;
    const updated: GoalTracker = {
      ...goals[idx]!,
      ...updates,
      goalId, // never change
      clientId, // never change
      updatedAt: new Date(),
    };

    // Recalculate projection if any numeric fields changed
    if (updates.targetAmount || updates.currentAmount !== undefined || updates.monthlyContribution !== undefined || updates.targetDate) {
      const yearsToTarget = Math.max(0.1, (new Date(updated.targetDate).getTime() - Date.now()) / (365.25 * 86400_000));
      const calc = new GoalCalculatorAgent();
      const projection = calc.projectGoal({
        currentAmount: updated.currentAmount,
        monthlyContribution: updated.monthlyContribution,
        expectedAnnualReturn: 0.07,
        inflationRate: 0.03,
        years: yearsToTarget,
        targetAmount: updated.targetAmount,
      });
      updated.projectedValue = projection.projectedValue;
      updated.onTrack = projection.onTrack;
      updated.projectedSuccessProbability = projection.onTrack ? 0.82 : 0.41;
    }

    goals[idx] = updated;
    _goals.set(clientId, goals);

    res.json(updated);
  },
);

// ── GET /api/goals/:clientId/:goalId/projection ───────────────
router.get(
  '/:clientId/:goalId/projection',
  requirePermissions('read:goals'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId, goalId } = req.params;
    const {
      expectedReturn = '0.07',
      inflationRate = '0.03',
    } = req.query as { expectedReturn?: string; inflationRate?: string };
    const user = req.user!;

    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const goals = getClientGoals(clientId);
    const goal = goals.find((g) => g.goalId === goalId);

    if (!goal) {
      res.status(404).json({ error: 'Goal not found' });
      return;
    }

    const yearsToTarget = Math.max(0.1, (new Date(goal.targetDate).getTime() - Date.now()) / (365.25 * 86400_000));

    const calc = new GoalCalculatorAgent();
    const projection = calc.projectGoal({
      currentAmount: goal.currentAmount,
      monthlyContribution: goal.monthlyContribution,
      expectedAnnualReturn: parseFloat(expectedReturn),
      inflationRate: parseFloat(inflationRate),
      years: yearsToTarget,
      targetAmount: goal.targetAmount,
    });

    res.json({
      goalId,
      goalName: goal.name,
      goalType: goal.goalType,
      targetAmount: goal.targetAmount,
      targetDate: goal.targetDate,
      projection,
    });
  },
);

export default router;
