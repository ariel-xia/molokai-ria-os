// ─────────────────────────────────────────────────────────────
// src/api/routes/portfolio.ts
// Portfolio API — holdings, performance, allocation
// ─────────────────────────────────────────────────────────────

import { Router, Request, Response } from 'express';
import { requirePermissions } from '../middleware/auth';
import { UserRole } from '../../types/auth';
import { Portfolio, PerformanceMetrics, AllocationBreakdown, AssetClass } from '../../types/client';
import logger from '../../lib/logger';

const router = Router();

// ── Custodian stub — returns realistic mock data ──────────────
// In production: calls custodian API (Schwab, Fidelity, etc.)

function getMockPortfolio(clientId: string): Portfolio {
  const seed = clientId.charCodeAt(0) + clientId.charCodeAt(1);
  const totalValue = 250_000 + (seed * 1_337);
  return {
    clientId,
    accountNumber: `****${(seed * 7) % 10000}`.padStart(8, '*'),
    totalValue,
    totalCostBasis: totalValue * 0.82,
    totalUnrealizedGainLoss: totalValue * 0.18,
    dayChange: totalValue * 0.0034,
    dayChangePct: 0.34,
    holdings: [
      {
        symbol: 'VTI', name: 'Vanguard Total Stock Market ETF',
        quantity: 200, marketValue: totalValue * 0.35, costBasis: totalValue * 0.28,
        unrealizedGainLoss: totalValue * 0.07, unrealizedGainLossPct: 25.0,
        sector: 'Diversified', assetClass: 'EQUITY' as AssetClass,
        lastPrice: totalValue * 0.35 / 200, priceAsOf: new Date(),
      },
      {
        symbol: 'BND', name: 'Vanguard Total Bond Market ETF',
        quantity: 500, marketValue: totalValue * 0.25, costBasis: totalValue * 0.25,
        unrealizedGainLoss: totalValue * 0.00, unrealizedGainLossPct: 0.1,
        sector: 'Fixed Income', assetClass: 'FIXED_INCOME' as AssetClass,
        lastPrice: totalValue * 0.25 / 500, priceAsOf: new Date(),
      },
      {
        symbol: 'VXUS', name: 'Vanguard Total International Stock ETF',
        quantity: 300, marketValue: totalValue * 0.20, costBasis: totalValue * 0.18,
        unrealizedGainLoss: totalValue * 0.02, unrealizedGainLossPct: 11.1,
        sector: 'International', assetClass: 'EQUITY' as AssetClass,
        lastPrice: totalValue * 0.20 / 300, priceAsOf: new Date(),
      },
      {
        symbol: 'VNQ', name: 'Vanguard Real Estate ETF',
        quantity: 150, marketValue: totalValue * 0.10, costBasis: totalValue * 0.09,
        unrealizedGainLoss: totalValue * 0.01, unrealizedGainLossPct: 11.1,
        sector: 'Real Estate', assetClass: 'REAL_ESTATE' as AssetClass,
        lastPrice: totalValue * 0.10 / 150, priceAsOf: new Date(),
      },
    ],
    cashBalance: totalValue * 0.10,
    asOf: new Date(),
    custodian: 'Schwab (stub)',
  };
}

function getMockPerformance(clientId: string, period: string): PerformanceMetrics {
  const periodReturnMap: Record<string, number> = {
    '1D': 0.0034, '1W': 0.0112, '1M': 0.0334, '3M': 0.0587,
    '6M': 0.0812, 'YTD': 0.0943, '1Y': 0.1234, '3Y': 0.0987, '5Y': 0.0834, 'ALL': 0.0912,
  };
  const ret = periodReturnMap[period] ?? 0.07;
  const startValue = 200_000;
  const endValue = startValue * (1 + ret);
  return {
    clientId, period: period as PerformanceMetrics['period'],
    returnPct: ret, returnAbs: endValue - startValue,
    benchmarkReturnPct: ret * 0.95,
    alpha: ret * 0.05, sharpeRatio: 1.24, maxDrawdown: -0.0823,
    startValue, endValue, startDate: new Date(Date.now() - 365 * 86400_000), endDate: new Date(),
  };
}

function getMockAllocation(clientId: string): AllocationBreakdown {
  return {
    clientId,
    byAssetClass: {
      EQUITY: 0.55, FIXED_INCOME: 0.25, CASH: 0.10,
      REAL_ESTATE: 0.10, ALTERNATIVE: 0, COMMODITY: 0,
    },
    bySector: {
      'US Equity': 0.35, 'International Equity': 0.20,
      'Fixed Income': 0.25, 'Real Estate': 0.10, 'Cash': 0.10,
    },
    byGeography: { 'United States': 0.70, 'International Developed': 0.20, 'Emerging Markets': 0.10 },
    targetAllocation: {
      EQUITY: 0.60, FIXED_INCOME: 0.25, CASH: 0.05,
      REAL_ESTATE: 0.10, ALTERNATIVE: 0, COMMODITY: 0,
    },
    drift: { EQUITY: -0.05, FIXED_INCOME: 0, CASH: 0.05, REAL_ESTATE: 0, ALTERNATIVE: 0, COMMODITY: 0 },
  };
}

// ── GET /api/portfolio/:clientId ─────────────────────────────
router.get(
  '/:clientId',
  requirePermissions('read:own_portfolio'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const user = req.user!;

    // Client can only see their own
    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    try {
      const portfolio = getMockPortfolio(clientId);
      // Mask account number for client role
      if (user.role === UserRole.CLIENT) {
        portfolio.accountNumber = `****${portfolio.accountNumber.slice(-4)}`;
      }
      res.json(portfolio);
    } catch (err) {
      logger.error('[Portfolio] Error fetching portfolio', { clientId, error: (err as Error).message });
      res.status(500).json({ error: 'Failed to fetch portfolio' });
    }
  },
);

// ── GET /api/portfolio/:clientId/performance ─────────────────
router.get(
  '/:clientId/performance',
  requirePermissions('read:own_portfolio'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const { period = '1Y' } = req.query as { period?: string };
    const user = req.user!;

    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const validPeriods = ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '3Y', '5Y', 'ALL'];
    if (!validPeriods.includes(period)) {
      res.status(400).json({ error: `Invalid period. Must be one of: ${validPeriods.join(', ')}` });
      return;
    }

    res.json(getMockPerformance(clientId, period));
  },
);

// ── GET /api/portfolio/:clientId/allocation ──────────────────
router.get(
  '/:clientId/allocation',
  requirePermissions('read:own_portfolio'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const user = req.user!;

    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    res.json(getMockAllocation(clientId));
  },
);

export default router;
