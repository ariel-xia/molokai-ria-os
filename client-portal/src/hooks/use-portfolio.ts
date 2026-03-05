'use client'

import useSWR from 'swr'
import { useAuth } from '@/lib/auth-provider'
import type {
  PortfolioSummary,
  Holding,
  PerformanceData,
  AllocationData,
} from '@/lib/api-client'

// ─── Mock Data ─────────────────────────────────────────────────────────────────
const mockSummary: PortfolioSummary = {
  totalValue: 2847391.50,
  dayChange: 12483.22,
  dayChangePercent: 0.44,
  ytdReturn: 187291.40,
  ytdReturnPercent: 7.04,
  totalGainLoss: 623847.12,
  totalGainLossPercent: 28.06,
  lastUpdated: new Date().toISOString(),
}

const mockHoldings: Holding[] = [
  { id: '1', ticker: 'AAPL', name: 'Apple Inc.', assetClass: 'Equity', sector: 'Technology', shares: 250, purchasePrice: 142.50, currentPrice: 228.87, marketValue: 57217.50, dayChange: 1.24, dayChangePercent: 0.55, totalGainLoss: 21593.75, totalGainLossPercent: 60.67, weight: 2.01 },
  { id: '2', ticker: 'MSFT', name: 'Microsoft Corporation', assetClass: 'Equity', sector: 'Technology', shares: 180, purchasePrice: 285.00, currentPrice: 414.32, marketValue: 74577.60, dayChange: 2.15, dayChangePercent: 0.52, totalGainLoss: 23277.60, totalGainLossPercent: 45.43, weight: 2.62 },
  { id: '3', ticker: 'GOOGL', name: 'Alphabet Inc.', assetClass: 'Equity', sector: 'Technology', shares: 120, purchasePrice: 125.00, currentPrice: 178.55, marketValue: 21426.00, dayChange: -0.87, dayChangePercent: -0.48, totalGainLoss: 6426.00, totalGainLossPercent: 42.84, weight: 0.75 },
  { id: '4', ticker: 'BRK.B', name: 'Berkshire Hathaway B', assetClass: 'Equity', sector: 'Financials', shares: 400, purchasePrice: 285.00, currentPrice: 437.21, marketValue: 174884.00, dayChange: 1.89, dayChangePercent: 0.43, totalGainLoss: 60884.00, totalGainLossPercent: 53.46, weight: 6.14 },
  { id: '5', ticker: 'VTI', name: 'Vanguard Total Stock Mkt ETF', assetClass: 'ETF', sector: 'Broad Market', shares: 1200, purchasePrice: 190.00, currentPrice: 262.45, marketValue: 314940.00, dayChange: 0.98, dayChangePercent: 0.37, totalGainLoss: 86940.00, totalGainLossPercent: 38.18, weight: 11.06 },
  { id: '6', ticker: 'AGG', name: 'iShares Core US Agg Bond ETF', assetClass: 'Fixed Income', sector: 'Bonds', shares: 2500, purchasePrice: 102.00, currentPrice: 97.83, marketValue: 244575.00, dayChange: -0.22, dayChangePercent: -0.22, totalGainLoss: -10425.00, totalGainLossPercent: -4.09, weight: 8.59 },
  { id: '7', ticker: 'VNQ', name: 'Vanguard Real Estate ETF', assetClass: 'Real Estate', sector: 'REIT', shares: 600, purchasePrice: 85.00, currentPrice: 91.24, marketValue: 54744.00, dayChange: 0.45, dayChangePercent: 0.50, totalGainLoss: 3744.00, totalGainLossPercent: 7.34, weight: 1.92 },
  { id: '8', ticker: 'GLD', name: 'SPDR Gold Trust', assetClass: 'Commodities', sector: 'Gold', shares: 300, purchasePrice: 168.00, currentPrice: 231.15, marketValue: 69345.00, dayChange: 3.21, dayChangePercent: 1.41, totalGainLoss: 18945.00, totalGainLossPercent: 37.58, weight: 2.44 },
  { id: '9', ticker: 'INTL BOND', name: 'International Bond Fund', assetClass: 'Fixed Income', sector: 'International', shares: 5000, purchasePrice: 10.00, currentPrice: 10.45, marketValue: 52250.00, dayChange: 0.05, dayChangePercent: 0.05, totalGainLoss: 2250.00, totalGainLossPercent: 4.50, weight: 1.84 },
  { id: '10', ticker: 'PRIV-RE', name: 'Private Real Estate Fund I', assetClass: 'Alternatives', sector: 'Private RE', shares: 1, purchasePrice: 500000.00, currentPrice: 612000.00, marketValue: 612000.00, dayChange: 0, dayChangePercent: 0, totalGainLoss: 112000.00, totalGainLossPercent: 22.40, weight: 21.49 },
]

const mockAllocation: AllocationData[] = [
  { name: 'US Equities', value: 842000, percentage: 29.6, color: '#0A1628' },
  { name: 'International Equities', value: 512000, percentage: 18.0, color: '#163063' },
  { name: 'Fixed Income', value: 568000, percentage: 19.9, color: '#C9A84C' },
  { name: 'Alternatives', value: 612000, percentage: 21.5, color: '#E2C47A' },
  { name: 'Real Estate', value: 241000, percentage: 8.5, color: '#64748B' },
  { name: 'Commodities', value: 72000, percentage: 2.5, color: '#94A3B8' },
]

function generatePerformanceData(days: number, startValue = 2200000): PerformanceData[] {
  const data: PerformanceData[] = []
  let value = startValue
  const benchmarkValue = startValue * 0.98
  let bv = benchmarkValue
  for (let i = days; i >= 0; i--) {
    const date = new Date()
    date.setDate(date.getDate() - i)
    const change = (Math.random() - 0.46) * 0.012
    const benchChange = (Math.random() - 0.47) * 0.011
    value = value * (1 + change)
    bv = bv * (1 + benchChange)
    data.push({
      date: date.toISOString().split('T')[0],
      value: Math.round(value),
      benchmarkValue: Math.round(bv),
    })
  }
  return data
}

const performanceCache: Record<string, PerformanceData[]> = {
  '1M': generatePerformanceData(30, 2700000),
  '3M': generatePerformanceData(90, 2600000),
  '6M': generatePerformanceData(180, 2500000),
  YTD: generatePerformanceData(59, 2650000),
  '1Y': generatePerformanceData(365, 2300000),
  ALL: generatePerformanceData(730, 1800000),
}

// ─── Hooks ─────────────────────────────────────────────────────────────────────
const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL

export function usePortfolioSummary() {
  const { getToken, isAuthenticated } = useAuth()

  return useSWR(
    isAuthenticated ? '/portfolio/summary' : null,
    async () => {
      // In production, fetch from real API:
      // const token = await getToken()
      // const res = await fetch(`${BASE_URL}/portfolio/summary`, { headers: { Authorization: `Bearer ${token}` } })
      // return res.json()
      await new Promise((r) => setTimeout(r, 600))
      return mockSummary
    },
    { refreshInterval: 60000, revalidateOnFocus: false }
  )
}

export function usePortfolioHoldings() {
  const { isAuthenticated } = useAuth()

  return useSWR(
    isAuthenticated ? '/portfolio/holdings' : null,
    async () => {
      await new Promise((r) => setTimeout(r, 800))
      return mockHoldings
    },
    { refreshInterval: 60000, revalidateOnFocus: false }
  )
}

export function usePortfolioPerformance(period: string) {
  const { isAuthenticated } = useAuth()

  return useSWR(
    isAuthenticated ? `/portfolio/performance/${period}` : null,
    async () => {
      await new Promise((r) => setTimeout(r, 400))
      return performanceCache[period] || performanceCache['1Y']
    },
    { revalidateOnFocus: false }
  )
}

export function usePortfolioAllocation() {
  const { isAuthenticated } = useAuth()

  return useSWR(
    isAuthenticated ? '/portfolio/allocation' : null,
    async () => {
      await new Promise((r) => setTimeout(r, 400))
      return mockAllocation
    },
    { revalidateOnFocus: false }
  )
}
