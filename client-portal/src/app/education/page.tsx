'use client'

import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import AuthenticatedLayout from '@/app/layout/authenticated-layout'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  MagnifyingGlassIcon,
  ArrowLeftIcon,
  ClockIcon,
  BookOpenIcon,
} from '@heroicons/react/24/outline'

type Category = 'all' | 'getting-started' | 'portfolio' | 'tax' | 'estate' | 'insights'

const CATEGORIES: { key: Category; label: string; emoji: string; color: string }[] = [
  { key: 'all', label: 'All Topics', emoji: '📚', color: 'bg-molokai-navy text-white' },
  { key: 'getting-started', label: 'Getting Started', emoji: '🌱', color: 'bg-emerald-600 text-white' },
  { key: 'portfolio', label: 'Portfolio Basics', emoji: '📊', color: 'bg-blue-600 text-white' },
  { key: 'tax', label: 'Tax Planning', emoji: '📋', color: 'bg-amber-600 text-white' },
  { key: 'estate', label: 'Estate Planning', emoji: '🏛', color: 'bg-purple-600 text-white' },
  { key: 'insights', label: 'Market Insights', emoji: '📰', color: 'bg-molokai-gold text-molokai-navy' },
]

const ARTICLES = [
  {
    id: '1', category: 'getting-started', title: 'Understanding Your Investment Account', readTime: 5,
    excerpt: 'A comprehensive guide to understanding the different types of investment accounts available to you, from taxable brokerage accounts to tax-advantaged IRAs and 401(k)s.',
    content: `## Understanding Your Investment Account

Welcome to investing! This guide will walk you through the fundamental types of investment accounts and help you understand how each one works.

### Types of Investment Accounts

**Taxable Brokerage Accounts**
A taxable brokerage account is the most flexible type of investment account. There are no contribution limits and no restrictions on when you can withdraw your money. However, you will owe taxes on any dividends, interest, and capital gains earned.

**Traditional IRA**
An Individual Retirement Account (IRA) allows you to make pre-tax contributions, reducing your taxable income today. Your investments grow tax-deferred, meaning you don't pay taxes until you withdraw the money in retirement.

Key limits:
- 2026 contribution limit: $7,000 ($8,000 if age 50+)
- Withdrawals taxed as ordinary income in retirement
- Required Minimum Distributions (RMDs) starting at age 73

**Roth IRA**
With a Roth IRA, you contribute after-tax dollars, but your money grows tax-free and qualified withdrawals in retirement are completely tax-free.

Key limits:
- 2026 income limits apply
- Same contribution limits as Traditional IRA
- No RMDs during the account owner's lifetime

### How Your Account is Managed

Your investment portfolio is managed according to your Investment Policy Statement (IPS), which reflects your:
- Risk tolerance
- Time horizon
- Financial goals
- Specific constraints or preferences

### Next Steps

Review your Investment Policy Statement in the Documents section to understand your current investment strategy and how it aligns with your goals.`,
  },
  {
    id: '2', category: 'getting-started', title: 'How to Read Your Account Statement', readTime: 4,
    excerpt: 'Learn how to interpret your quarterly account statements, understand performance calculations, and identify key metrics.',
    content: `## How to Read Your Account Statement

Your quarterly statement is a snapshot of your financial picture. Here's how to interpret the key sections.

### Portfolio Summary

The first page shows your total portfolio value, which includes all investments minus any outstanding fees or pending transactions.

**Beginning vs. Ending Value**: The difference represents your portfolio's change during the quarter, including market gains/losses and any contributions or withdrawals.

### Performance Section

Performance is shown in both dollar terms and percentage terms. It's important to understand:

- **Time-Weighted Return (TWR)**: Eliminates the impact of cash flows and shows how your investments performed
- **Money-Weighted Return (MWR)**: Shows the actual return on your invested dollars, accounting for the timing of contributions

### Holdings Detail

Each holding shows:
- Current market value
- Percentage of portfolio
- Gain or loss since purchase
- Income received (dividends, interest)`,
  },
  {
    id: '3', category: 'portfolio', title: 'The Principles of Diversification', readTime: 6,
    excerpt: 'Why spreading investments across different asset classes, sectors, and geographies is one of the most powerful risk-management tools available.',
    content: `## The Principles of Diversification

Diversification is often called "the only free lunch in investing." Here's why.

### What is Diversification?

Diversification is the practice of spreading investments across different types of assets so that the poor performance of any single investment won't significantly hurt your overall portfolio.

### Asset Class Diversification

Different asset classes tend to move differently in response to market conditions:

- **Stocks**: Higher return potential, higher volatility
- **Bonds**: Lower volatility, income generation, often negative correlation to stocks
- **Real Estate**: Inflation hedge, income generation
- **Commodities**: Inflation hedge, low correlation to stocks/bonds
- **Cash**: Stability, liquidity

### Geographic Diversification

Investing globally reduces your exposure to any single country's economic or political risks:
- U.S. stocks represent roughly 60% of global market cap
- International exposure provides different growth opportunities
- Currency diversification can reduce volatility

### Correlation: The Key Concept

The true power of diversification comes from combining assets with low or negative correlations. When some positions fall, others may rise or hold steady.`,
  },
  {
    id: '4', category: 'portfolio', title: 'Understanding Rebalancing', readTime: 5,
    excerpt: 'What portfolio rebalancing means, why it matters for long-term returns, and how your advisor approaches this process.',
    content: `## Understanding Rebalancing

Over time, your portfolio will drift from its target allocation as different assets grow at different rates. Rebalancing restores your portfolio to its intended risk profile.

### Why Rebalance?

If stocks outperform bonds over a period, your portfolio becomes more heavily weighted toward equities than intended. This exposes you to more risk than your Investment Policy Statement calls for.

Rebalancing systematically forces you to **sell high** (trim outperformers) and **buy low** (add to underperformers).

### How We Rebalance

Your portfolio is monitored continuously. We rebalance when:
- Any asset class drifts more than 5% from its target weight
- You make significant contributions or withdrawals
- We conduct your annual portfolio review

### Tax-Efficient Rebalancing

We minimize the tax impact of rebalancing by:
- Using new contributions to purchase underweighted assets
- Harvesting tax losses to offset gains
- Prioritizing rebalancing in tax-advantaged accounts`,
  },
  {
    id: '5', category: 'tax', title: 'Tax-Loss Harvesting Explained', readTime: 7,
    excerpt: 'How strategically realizing investment losses can offset gains and reduce your tax bill without significantly changing your investment exposure.',
    content: `## Tax-Loss Harvesting Explained

Tax-loss harvesting is a strategy that can add meaningful value over time by converting unrealized losses into tax savings.

### The Basic Concept

When you have investments that have declined in value, you can sell them to realize a loss. This loss can then offset capital gains from other investments, reducing your overall tax liability.

### The Wash-Sale Rule

The IRS prohibits claiming a loss if you buy the same or "substantially identical" security within 30 days before or after the sale. We navigate this by:
- Replacing sold positions with similar (not identical) securities
- Maintaining similar market exposure throughout

### Annual Benefit

Research suggests systematic tax-loss harvesting can add 0.5–1.5% in after-tax returns annually for taxable accounts.

### What We Do

Your advisory team reviews your portfolio regularly for tax-loss harvesting opportunities, particularly during market volatility.`,
  },
  {
    id: '6', category: 'tax', title: 'Roth Conversion Strategy', readTime: 8,
    excerpt: 'When and why converting traditional IRA assets to a Roth IRA can be a powerful long-term tax planning strategy.',
    content: `## Roth Conversion Strategy

A Roth conversion involves moving money from a Traditional IRA (pre-tax) to a Roth IRA (after-tax). The converted amount is taxed as ordinary income in the year of conversion.

### When Conversions Make Sense

Conversions are most valuable when:
- Your current tax rate is lower than your expected future rate
- You have a long time horizon for the converted funds to grow
- You want to reduce future Required Minimum Distributions (RMDs)
- You want to leave tax-free assets to heirs

### The "Filling the Bracket" Strategy

Many advisors recommend converting just enough each year to "fill up" your current tax bracket without crossing into the next one. This spreads the tax impact over multiple years.

### Important Considerations

Discuss Roth conversions with your advisor and tax professional, as they require careful analysis of your specific situation.`,
  },
  {
    id: '7', category: 'estate', title: 'Beneficiary Designations: The Basics', readTime: 5,
    excerpt: 'Why keeping beneficiary designations updated is one of the most important and often overlooked aspects of estate planning.',
    content: `## Beneficiary Designations: The Basics

Beneficiary designations on retirement accounts and life insurance policies override your will. This makes keeping them current critically important.

### Why They Matter

Assets with beneficiary designations transfer directly to the named beneficiary outside of probate. This means:
- The transfer is faster and often simpler
- It's private (not public record like a will)
- But it can conflict with your intentions if not updated

### Primary vs. Contingent Beneficiaries

- **Primary Beneficiary**: First in line to receive assets
- **Contingent Beneficiary**: Receives assets if primary beneficiary predeceases you

### When to Review

Review and update beneficiary designations after:
- Marriage or divorce
- Birth or adoption of a child
- Death of a beneficiary
- Significant changes in your financial situation

Your beneficiary designation forms are in the Account Docs section of your document vault.`,
  },
  {
    id: '8', category: 'estate', title: 'Trust Basics for High-Net-Worth Clients', readTime: 9,
    excerpt: 'An overview of revocable and irrevocable trusts, and when establishing a trust can add value to your estate plan.',
    content: `## Trust Basics for High-Net-Worth Clients

A trust is a legal arrangement in which a trustee holds assets for the benefit of beneficiaries. Trusts can serve many purposes in a comprehensive estate plan.

### Revocable Living Trust

A revocable trust (also called a living trust) is the most common type. Key features:
- You maintain control during your lifetime
- Avoids probate at death
- Provides continuity if you become incapacitated
- Does not provide asset protection or estate tax benefits

### Irrevocable Trust

Once established, an irrevocable trust generally cannot be changed. This sacrifice of control provides significant benefits:
- Assets removed from your taxable estate
- Creditor protection
- Can be structured to benefit multiple generations

### Common Trust Structures

- **SLAT (Spousal Lifetime Access Trust)**: Irrevocable trust that provides access to assets through your spouse
- **GRAT (Grantor Retained Annuity Trust)**: Transfers appreciation out of your estate with low gift tax cost
- **ILT (Irrevocable Life Insurance Trust)**: Keeps life insurance death benefit out of your estate

Discuss trust strategies with your attorney and advisor, as the right structure depends on your specific situation.`,
  },
  {
    id: '9', category: 'insights', title: 'Navigating Market Volatility', readTime: 4,
    excerpt: 'A framework for staying calm and making rational decisions when markets experience turbulence.',
    content: `## Navigating Market Volatility

Market volatility is uncomfortable but normal. Understanding it can help you make better decisions during turbulent times.

### Historical Context

Markets have experienced significant drawdowns many times:
- 2020 COVID Crash: S&P 500 fell 34% in 33 days — then recovered to new highs within 6 months
- 2008-2009 Financial Crisis: S&P 500 fell 57% — then delivered 400%+ gains over the next decade
- 1987 Black Monday: 22% single-day drop — markets recovered within 2 years

### The Behavioral Trap

The biggest threat to investment success isn't market volatility — it's investor behavior. Selling during downturns locks in losses and causes investors to miss the recovery.

### What to Do (and Not Do)

**Do:**
- Stay invested and maintain your asset allocation
- Review your portfolio with a calm, long-term perspective
- Consider tax-loss harvesting opportunities
- Rebalance if your allocation has drifted

**Don't:**
- Make major changes based on short-term market moves
- Try to "time the market"
- Compare your portfolio to inappropriate benchmarks

Your advisor is available to discuss any concerns during volatile periods.`,
  },
  {
    id: '10', category: 'insights', title: 'Understanding the Fed and Interest Rates', readTime: 5,
    excerpt: 'How Federal Reserve policy decisions ripple through your portfolio and what they mean for your long-term wealth strategy.',
    content: `## Understanding the Fed and Interest Rates

The Federal Reserve's interest rate decisions affect virtually every corner of your portfolio. Here's a plain-language explanation.

### What the Fed Does

The Federal Reserve (the "Fed") is the U.S. central bank. Its two primary mandates are:
1. Maximum employment
2. Stable prices (targeting ~2% inflation)

The Fed influences these goals primarily through the federal funds rate — the rate at which banks lend to each other overnight.

### How Rate Changes Affect Investments

**Stocks**: Rate increases generally pressure stock valuations (higher discount rates reduce the present value of future earnings). However, the economic context matters more than the rate level itself.

**Bonds**: When rates rise, existing bond prices fall (inverse relationship). When rates fall, existing bond prices rise.

**Real Estate**: Higher rates increase mortgage costs, which can pressure property values.

**Cash/Money Markets**: Rate increases benefit cash holders through higher yields on savings accounts and money market funds.

### The Long-Term Perspective

For long-term investors, short-term rate cycles matter less than staying invested in a well-diversified portfolio aligned with your goals.`,
  },
]

export default function EducationPage() {
  const [activeCategory, setActiveCategory] = useState<Category>('all')
  const [search, setSearch] = useState('')
  const [selectedArticle, setSelectedArticle] = useState<typeof ARTICLES[0] | null>(null)

  const filtered = useMemo(() => {
    return ARTICLES.filter((a) => {
      const matchCat = activeCategory === 'all' || a.category === activeCategory
      const matchSearch = !search || a.title.toLowerCase().includes(search.toLowerCase()) ||
        a.excerpt.toLowerCase().includes(search.toLowerCase())
      return matchCat && matchSearch
    })
  }, [activeCategory, search])

  if (selectedArticle) {
    return (
      <AuthenticatedLayout>
        <div className="max-w-3xl mx-auto px-6 py-8">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<ArrowLeftIcon className="w-4 h-4" />}
            onClick={() => setSelectedArticle(null)}
            className="mb-6"
          >
            Back to Library
          </Button>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="flex items-center gap-2 mb-3">
              {(() => {
                const cat = CATEGORIES.find((c) => c.key === selectedArticle.category)
                return cat ? (
                  <Badge variant="gold" size="sm">{cat.emoji} {cat.label}</Badge>
                ) : null
              })()}
              <div className="flex items-center gap-1 text-molokai-slate-light">
                <ClockIcon className="w-3.5 h-3.5" />
                <span className="text-xs font-body">{selectedArticle.readTime} min read</span>
              </div>
            </div>

            <h1 className="font-heading font-bold text-3xl text-molokai-navy mb-6">
              {selectedArticle.title}
            </h1>

            <div className="bg-white rounded-xl border border-molokai-border shadow-card p-8">
              <div className="prose prose-sm max-w-none
                prose-headings:font-heading prose-headings:text-molokai-navy prose-headings:font-bold
                prose-h2:text-2xl prose-h3:text-lg prose-h2:mt-8 prose-h2:mb-4
                prose-p:text-molokai-navy prose-p:font-body prose-p:leading-relaxed
                prose-ul:text-molokai-navy prose-ol:text-molokai-navy
                prose-li:font-body prose-li:text-molokai-navy
                prose-strong:text-molokai-navy prose-strong:font-semibold
                prose-a:text-molokai-gold
              ">
                {selectedArticle.content.split('\n\n').map((para, i) => {
                  if (para.startsWith('## ')) {
                    return <h2 key={i} className="font-heading font-bold text-2xl text-molokai-navy mt-8 mb-4">{para.slice(3)}</h2>
                  }
                  if (para.startsWith('### ')) {
                    return <h3 key={i} className="font-heading font-semibold text-lg text-molokai-navy mt-6 mb-2">{para.slice(4)}</h3>
                  }
                  if (para.startsWith('- ')) {
                    return (
                      <ul key={i} className="list-disc list-inside space-y-1 my-3">
                        {para.split('\n').map((line, j) => (
                          line.startsWith('- ') ? (
                            <li key={j} className="text-molokai-navy font-body text-sm">{line.slice(2)}</li>
                          ) : null
                        ))}
                      </ul>
                    )
                  }
                  if (para.startsWith('**') && para.endsWith('**')) {
                    return <p key={i} className="font-heading font-semibold text-molokai-navy mt-4 mb-1">{para.slice(2, -2)}</p>
                  }
                  return (
                    <p key={i} className="text-molokai-navy font-body text-sm leading-relaxed mb-3">
                      {para}
                    </p>
                  )
                })}
              </div>
            </div>

            <div className="mt-6 p-4 bg-molokai-off-white rounded-xl border border-molokai-border text-xs text-molokai-slate font-body">
              📌 <strong>Disclaimer:</strong> This content is for educational purposes only and does not constitute investment, tax, or legal advice. Please consult your Molokai advisor for guidance tailored to your specific situation.
            </div>
          </motion.div>
        </div>
      </AuthenticatedLayout>
    )
  }

  return (
    <AuthenticatedLayout>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        {/* Search */}
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
          <div className="relative flex-1">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-molokai-slate" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search the education library..."
              className="w-full pl-9 pr-4 py-2.5 rounded-lg border border-molokai-border text-sm font-body bg-white focus:outline-none focus:ring-2 focus:ring-molokai-gold/30 focus:border-molokai-gold"
            />
          </div>
          <p className="text-xs text-molokai-slate font-body whitespace-nowrap">
            {filtered.length} articles
          </p>
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              onClick={() => setActiveCategory(cat.key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-heading font-semibold transition-all ${
                activeCategory === cat.key
                  ? cat.color + ' shadow-sm'
                  : 'bg-white border border-molokai-border text-molokai-slate hover:border-molokai-navy hover:text-molokai-navy'
              }`}
            >
              <span>{cat.emoji}</span>
              {cat.label}
            </button>
          ))}
        </div>

        {/* Articles Grid */}
        <motion.div
          layout
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          <AnimatePresence>
            {filtered.map((article) => {
              const cat = CATEGORIES.find((c) => c.key === article.category)
              return (
                <motion.button
                  key={article.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  onClick={() => setSelectedArticle(article)}
                  className="bg-white rounded-xl border border-molokai-border shadow-card hover:shadow-card-hover hover:border-molokai-gold/40 transition-all text-left group overflow-hidden"
                >
                  {/* Category Header */}
                  <div className={`px-4 py-2 ${cat?.color || 'bg-molokai-off-white'} bg-opacity-20`}>
                    <span className="text-xs font-heading font-semibold opacity-80">
                      {cat?.emoji} {cat?.label}
                    </span>
                  </div>
                  <div className="p-4">
                    <h3 className="font-heading font-semibold text-molokai-navy mb-2 group-hover:text-molokai-gold transition-colors leading-snug">
                      {article.title}
                    </h3>
                    <p className="text-xs text-molokai-slate font-body leading-relaxed line-clamp-3 mb-3">
                      {article.excerpt}
                    </p>
                    <div className="flex items-center gap-3 text-xs text-molokai-slate-light font-body">
                      <div className="flex items-center gap-1">
                        <ClockIcon className="w-3.5 h-3.5" />
                        <span>{article.readTime} min read</span>
                      </div>
                      <div className="flex items-center gap-1 text-molokai-gold group-hover:translate-x-0.5 transition-transform">
                        <span className="font-heading font-medium">Read →</span>
                      </div>
                    </div>
                  </div>
                </motion.button>
              )
            })}
          </AnimatePresence>
        </motion.div>

        {filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <BookOpenIcon className="w-12 h-12 text-molokai-border mb-3" />
            <p className="text-molokai-slate font-body">No articles match your search.</p>
          </div>
        )}
      </div>
    </AuthenticatedLayout>
  )
}
