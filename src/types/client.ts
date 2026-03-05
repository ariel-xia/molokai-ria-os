// ─────────────────────────────────────────────────────────────
// src/types/client.ts
// Client profile and portfolio types
// ─────────────────────────────────────────────────────────────

export type RiskProfile = 'CONSERVATIVE' | 'MODERATE_CONSERVATIVE' | 'MODERATE' | 'MODERATE_AGGRESSIVE' | 'AGGRESSIVE';

export type OnboardingStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'KYC_PENDING'
  | 'DOCUMENTS_PENDING'
  | 'REVIEW_PENDING'
  | 'ACTIVE'
  | 'SUSPENDED';

export type AssetClass = 'EQUITY' | 'FIXED_INCOME' | 'CASH' | 'ALTERNATIVE' | 'REAL_ESTATE' | 'COMMODITY';

export type GoalType = 'RETIREMENT' | 'EDUCATION' | 'HOME_PURCHASE' | 'EMERGENCY_FUND' | 'WEALTH_BUILDING' | 'OTHER';

export interface ClientDocument {
  docId: string;
  name: string;
  type: 'ID' | 'ADDRESS_PROOF' | 'W9' | 'IPS' | 'ACCOUNT_FORM' | 'RISK_QUESTIONNAIRE' | 'OTHER';
  uploadedAt: Date;
  sharePointUrl: string;
  verified: boolean;
  verifiedBy?: string;
  verifiedAt?: Date;
}

export interface ClientProfile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  repId: string;
  firmId: string;
  riskProfile: RiskProfile;
  investableAssets: number; // USD
  goals: GoalTracker[];
  documents: ClientDocument[];
  onboardingStatus: OnboardingStatus;
  hubspotContactId?: string;
  createdAt: Date;
  updatedAt: Date;
  dateOfBirth?: string; // YYYY-MM-DD — treated as sensitive
  address?: ClientAddress;
  taxId?: string; // encrypted at rest
  investmentHorizonYears?: number;
  annualIncome?: number;
  netWorth?: number;
}

export interface ClientAddress {
  street1: string;
  street2?: string;
  city: string;
  state: string;
  zip: string;
  country: string;
}

export interface PortfolioHolding {
  symbol: string;
  name: string;
  quantity: number;
  marketValue: number; // USD
  costBasis: number; // USD
  unrealizedGainLoss: number; // USD
  unrealizedGainLossPct: number;
  sector: string;
  assetClass: AssetClass;
  lastPrice: number;
  priceAsOf: Date;
}

export interface Portfolio {
  clientId: string;
  accountNumber: string; // masked on display
  totalValue: number;
  totalCostBasis: number;
  totalUnrealizedGainLoss: number;
  dayChange: number;
  dayChangePct: number;
  holdings: PortfolioHolding[];
  cashBalance: number;
  asOf: Date;
  custodian: string;
}

export interface PerformanceMetrics {
  clientId: string;
  period: '1D' | '1W' | '1M' | '3M' | '6M' | 'YTD' | '1Y' | '3Y' | '5Y' | 'ALL';
  returnPct: number;
  returnAbs: number;
  benchmarkReturnPct: number;
  alpha: number;
  sharpeRatio: number;
  maxDrawdown: number;
  startValue: number;
  endValue: number;
  startDate: Date;
  endDate: Date;
}

export interface AllocationBreakdown {
  clientId: string;
  byAssetClass: Record<AssetClass, number>; // pct 0-1
  bySector: Record<string, number>;
  byGeography: Record<string, number>;
  targetAllocation?: Record<AssetClass, number>;
  drift?: Record<AssetClass, number>; // actual - target
}

export interface GoalTracker {
  goalId: string;
  clientId: string;
  goalType: GoalType;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: Date;
  monthlyContribution: number;
  projectedValue: number;
  projectedSuccessProbability: number; // 0-1
  onTrack: boolean;
  createdAt: Date;
  updatedAt: Date;
  notes?: string;
}

export interface GoalProjectionInput {
  currentAmount: number;
  monthlyContribution: number;
  expectedAnnualReturn: number; // decimal e.g. 0.07
  inflationRate: number; // decimal e.g. 0.03
  years: number;
  targetAmount: number;
}

export interface GoalProjectionResult {
  projectedValue: number;
  inflationAdjustedValue: number;
  totalContributions: number;
  totalGrowth: number;
  onTrack: boolean;
  gapAmount: number; // if negative = surplus
  requiredMonthlyContribution: number; // to exactly hit target
  yearByYearProjection: Array<{
    year: number;
    projectedValue: number;
    contributions: number;
    growth: number;
  }>;
}
