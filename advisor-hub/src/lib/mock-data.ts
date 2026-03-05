// Mock data for development — realistic RIA advisor data

import type {
  Client, Meeting, ApprovalRequest, ComplianceFlag, DashboardSummary,
  UsageSummary, UsageBreakdown, Portfolio, Goal, Communication, ActivityItem, Document
} from './api-client'

// ─── Clients ─────────────────────────────────────────────────────────────────

export const MOCK_CLIENTS: Client[] = [
  {
    id: 'c1',
    firstName: 'Harrison',
    lastName: 'Whitfield',
    email: 'h.whitfield@outlook.com',
    phone: '+1 (415) 555-0192',
    aum: 4_250_000,
    riskProfile: 'Moderate',
    onboardingStatus: 'Active',
    lastContact: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    advisor: 'Rep-001',
    tags: ['HNW', 'Retirement', 'Tech'],
  },
  {
    id: 'c2',
    firstName: 'Priya',
    lastName: 'Mehta-Sharma',
    email: 'priya.ms@gmail.com',
    phone: '+1 (650) 555-0347',
    aum: 1_850_000,
    riskProfile: 'Aggressive',
    onboardingStatus: 'Active',
    lastContact: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    advisor: 'Rep-001',
    tags: ['STO', 'Growth'],
  },
  {
    id: 'c3',
    firstName: 'Robert',
    lastName: 'Castellano',
    email: 'rcastellano@corp.com',
    phone: '+1 (212) 555-0758',
    aum: 8_750_000,
    riskProfile: 'Conservative',
    onboardingStatus: 'Active',
    lastContact: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    advisor: 'Rep-001',
    tags: ['UHNW', 'Estate', 'Tax'],
  },
  {
    id: 'c4',
    firstName: 'Samantha',
    lastName: 'Okonkwo',
    email: 'sam.okonkwo@proton.me',
    phone: '+1 (773) 555-0291',
    aum: 650_000,
    riskProfile: 'Moderate',
    onboardingStatus: 'Onboarding',
    lastContact: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    advisor: 'Rep-001',
    tags: ['New Client'],
  },
  {
    id: 'c5',
    firstName: 'David',
    lastName: 'Huang',
    email: 'dhuang@ventures.io',
    phone: '+1 (408) 555-0614',
    aum: 3_100_000,
    riskProfile: 'Aggressive',
    onboardingStatus: 'Active',
    lastContact: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
    advisor: 'Rep-001',
    tags: ['STO', 'HNW', 'Alternative'],
  },
  {
    id: 'c6',
    firstName: 'Margaret',
    lastName: 'Thornton',
    email: 'mthornton@family.com',
    phone: '+1 (617) 555-0482',
    aum: 12_400_000,
    riskProfile: 'Conservative',
    onboardingStatus: 'Active',
    lastContact: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    advisor: 'Rep-001',
    tags: ['UHNW', 'Trust', 'Philanthropy'],
  },
  {
    id: 'c7',
    firstName: 'James',
    lastName: 'Nakamura',
    email: 'j.nakamura@law.com',
    phone: '+1 (206) 555-0193',
    aum: 2_200_000,
    riskProfile: 'Moderate',
    onboardingStatus: 'Active',
    lastContact: new Date(Date.now() - 21 * 24 * 60 * 60 * 1000).toISOString(),
    advisor: 'Rep-001',
    tags: ['Professional', 'Retirement'],
  },
  {
    id: 'c8',
    firstName: 'Elena',
    lastName: 'Vasquez',
    email: 'evasquez@startup.com',
    phone: '+1 (512) 555-0827',
    aum: 0,
    riskProfile: 'Aggressive',
    onboardingStatus: 'Prospect',
    lastContact: new Date(Date.now() - 0.5 * 24 * 60 * 60 * 1000).toISOString(),
    advisor: 'Rep-001',
    tags: ['Prospect', 'STO'],
  },
]

// ─── Meetings ─────────────────────────────────────────────────────────────────

const today = new Date()
const todayISO = today.toISOString().slice(0, 10)

export const MOCK_MEETINGS: Meeting[] = [
  {
    id: 'm1',
    subject: 'Annual Portfolio Review — Harrison Whitfield',
    clientId: 'c1',
    clientName: 'Harrison Whitfield',
    startTime: `${todayISO}T10:00:00`,
    endTime: `${todayISO}T11:00:00`,
    location: 'Video Call',
    type: 'review',
    prepStatus: 'ready',
    hasSummary: false,
  },
  {
    id: 'm2',
    subject: 'Onboarding Session — Samantha Okonkwo',
    clientId: 'c4',
    clientName: 'Samantha Okonkwo',
    startTime: `${todayISO}T14:00:00`,
    endTime: `${todayISO}T15:00:00`,
    location: 'Office — Conf Room B',
    type: 'onboarding',
    prepStatus: 'in-progress',
    hasSummary: false,
  },
  {
    id: 'm3',
    subject: 'Q3 Planning — Priya Mehta-Sharma',
    clientId: 'c2',
    clientName: 'Priya Mehta-Sharma',
    startTime: `${todayISO}T16:30:00`,
    endTime: `${todayISO}T17:30:00`,
    location: 'Phone',
    type: 'planning',
    prepStatus: 'not-started',
    hasSummary: false,
  },
  {
    id: 'm4',
    subject: 'Trust Distribution Discussion — Robert Castellano',
    clientId: 'c3',
    clientName: 'Robert Castellano',
    startTime: new Date(today.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    endTime: new Date(today.getTime() + 24 * 60 * 60 * 1000 + 60 * 60 * 1000).toISOString().slice(0, 16),
    location: 'Office — Board Room',
    type: 'planning',
    prepStatus: 'not-started',
    hasSummary: false,
  },
  {
    id: 'm5',
    subject: 'Estate Planning Review — Margaret Thornton',
    clientId: 'c6',
    clientName: 'Margaret Thornton',
    startTime: new Date(today.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16),
    endTime: new Date(today.getTime() + 2 * 24 * 60 * 60 * 1000 + 90 * 60 * 1000).toISOString().slice(0, 16),
    location: 'Video Call',
    type: 'review',
    prepStatus: 'not-started',
    hasSummary: true,
  },
]

// ─── Approvals ────────────────────────────────────────────────────────────────

export const MOCK_APPROVALS: ApprovalRequest[] = [
  {
    id: 'apr1',
    agentType: 'EmailDraftAgent',
    actionType: 'send_email',
    summary: 'Follow-up email to Harrison Whitfield re: portfolio rebalancing proposal',
    priority: 'urgent',
    status: 'pending',
    createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    clientId: 'c1',
    clientName: 'Harrison Whitfield',
    riskScore: 12,
    autoApproveEligible: false,
    draftContent: {
      to: 'h.whitfield@outlook.com',
      subject: 'Your Portfolio Rebalancing Proposal — Action Required',
      body: `Dear Harrison,

Following our discussion last Tuesday, I've completed the rebalancing analysis for your portfolio.

Key recommendations:
• Reduce FAANG concentration from 28% → 18% (free ~$430K)
• Increase international developed exposure to 15% (VXUS)
• Initiate a 5% allocation to short-duration Treasury ETF (SGOV) for liquidity buffer

Estimated tax impact: ~$24,500 in short-term capital gains (manageable within your bracket).

I've attached the full proposal PDF. Please review and let me know if you'd like to schedule a call to walk through the details.

Best regards,
[Advisor Name]
Molokai RIA`,
    },
  },
  {
    id: 'apr2',
    agentType: 'CRMUpdateAgent',
    actionType: 'crm_update',
    summary: 'Update Priya Mehta-Sharma — record new risk tolerance assessment results',
    priority: 'normal',
    status: 'pending',
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    clientId: 'c2',
    clientName: 'Priya Mehta-Sharma',
    riskScore: 4,
    autoApproveEligible: true,
    draftContent: {
      fields: {
        riskTolerance: 'Aggressive',
        riskAssessmentDate: new Date().toISOString().slice(0, 10),
        investmentObjective: 'Growth',
        timeHorizon: '20+ years',
        notes: 'Client completed updated risk questionnaire via client portal on 2026-02-27. Moved from Moderate to Aggressive based on increased income ($480K/yr) and extended time horizon.',
      },
    },
  },
  {
    id: 'apr3',
    agentType: 'OnboardingAgent',
    actionType: 'send_welcome_packet',
    summary: 'Send welcome packet and account opening documents to Samantha Okonkwo',
    priority: 'normal',
    status: 'pending',
    createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
    clientId: 'c4',
    clientName: 'Samantha Okonkwo',
    riskScore: 6,
    autoApproveEligible: true,
    draftContent: {
      to: 'sam.okonkwo@proton.me',
      subject: 'Welcome to Molokai RIA — Your Account Opening Documents',
      body: `Dear Samantha,

Welcome! We're thrilled to have you as a client.

Attached are your account opening documents. Please complete and return by March 5, 2026:

1. New Account Form (sections 1–4)
2. Investment Policy Statement — please review and sign
3. W-9 Tax Certification
4. ACH Authorization (for initial funding of $650,000)

You'll also receive a separate secure link to verify your identity via our KYC provider.

If you have any questions, don't hesitate to reach out.

Warmly,
[Advisor Name]`,
      attachments: ['New_Account_Form.pdf', 'IPS_Template.pdf', 'W9_Blank.pdf'],
    },
  },
  {
    id: 'apr4',
    agentType: 'ClientResponseAgent',
    actionType: 'send_email',
    summary: 'Reply to Robert Castellano inquiry about trust distribution timing',
    priority: 'urgent',
    status: 'pending',
    createdAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    expiresAt: new Date(Date.now() + 1 * 60 * 60 * 1000).toISOString(),
    clientId: 'c3',
    clientName: 'Robert Castellano',
    riskScore: 18,
    autoApproveEligible: false,
    draftContent: {
      to: 'rcastellano@corp.com',
      subject: 'Re: Trust Distribution — Q1 2026 Schedule',
      body: `Dear Robert,

Thank you for your message. I've reviewed the trust documentation and consulted with our trust operations team.

For the Q1 2026 distribution:
• Scheduled date: March 15, 2026
• Amount: $125,000 (per trust terms, Section 4.2)
• Destination: Chase account ending in 7734

Note: The distribution requires a 5-business-day notice to the custodian. I've already initiated the paperwork — you should see funds by March 15.

I'll follow up with a confirmation once the distribution processes. Let me know if you'd like any changes.

Best,
[Advisor Name]`,
    },
  },
  {
    id: 'apr5',
    agentType: 'MeetingSummaryAgent',
    actionType: 'log_meeting_notes',
    summary: 'Log meeting notes from Harrison Whitfield annual review to CRM',
    priority: 'low',
    status: 'pending',
    createdAt: new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString(),
    clientId: 'c1',
    clientName: 'Harrison Whitfield',
    riskScore: 2,
    autoApproveEligible: true,
    draftContent: {
      meetingDate: new Date().toISOString().slice(0, 10),
      attendees: ['Harrison Whitfield', 'Advisor'],
      summary: 'Annual portfolio review. Client satisfied with YTD performance (+12.4% vs. 8.9% benchmark). Discussed upcoming retirement date (2028) and need to de-risk over 24 months. Client expressed interest in structured notes for downside protection. Agreed to explore 10% allocation.',
      actionItems: [
        'Prepare structured note proposal — 3 options, varying terms',
        'Model de-risking glide path for 2026–2028',
        'Schedule next meeting in 90 days',
      ],
      nextMeetingDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    },
  },
  {
    id: 'apr6',
    agentType: 'EmailDraftAgent',
    actionType: 'send_email',
    summary: 'Market update newsletter — February 2026 to all active clients',
    priority: 'normal',
    status: 'pending',
    createdAt: new Date(Date.now() - 8 * 60 * 60 * 1000).toISOString(),
    riskScore: 8,
    autoApproveEligible: false,
    draftContent: {
      recipients: 'All Active Clients (5)',
      subject: 'February 2026 Market Update — Molokai RIA',
      body: `Dear Valued Client,

February brought mixed signals across global markets. Here's what matters for your portfolio:

**Equity Markets**
The S&P 500 gained 2.1% in February, led by energy (+5.8%) and financials (+3.2%). Technology lagged as rate expectations shifted modestly higher.

**Fixed Income**
The 10Y Treasury yield rose from 4.45% to 4.68%, creating modest headwinds for long-duration bonds. Short-duration holdings performed well.

**What This Means For You**
Your portfolios are positioned to benefit from the current environment. We've maintained appropriate diversification and will continue to monitor for rebalancing opportunities.

We look forward to reviewing these developments at our next meeting.

Best regards,
[Advisor Name]
Molokai RIA`,
    },
  },
]

// ─── Compliance Flags ─────────────────────────────────────────────────────────

export const MOCK_FLAGS: ComplianceFlag[] = [
  {
    id: 'f1',
    type: 'Performance Guarantee',
    source: 'EmailDraftAgent',
    severity: 'critical',
    contentPreview: '"...guaranteed to outperform the S&P 500 by at least 3%..."',
    fullContent: 'Draft email to Harrison Whitfield contained the phrase "guaranteed to outperform the S&P 500 by at least 3% annually based on our strategy." This constitutes a prohibited performance guarantee under SEC Rule 206(4)-1.',
    originalMessage: 'Agent generated email with language: "Our Dynamic Equity strategy is guaranteed to outperform the S&P 500 by at least 3% annually based on our proprietary methodology."',
    detectedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    status: 'open',
    suggestedAction: 'Block draft. Require manual re-draft with compliant language. No performance guarantees permitted.',
    clientId: 'c1',
    clientName: 'Harrison Whitfield',
    agentType: 'EmailDraftAgent',
  },
  {
    id: 'f2',
    type: 'Suitability Concern',
    source: 'PortfolioAgent',
    severity: 'high',
    contentPreview: 'Agent proposed 25% allocation to leveraged ETFs for Conservative client...',
    fullContent: 'PortfolioAgent proposed a 25% allocation to 3x leveraged S&P 500 ETF (SPXL) for Robert Castellano, whose IPS specifies Conservative risk profile and maximum equity concentration of 50%. This recommendation violates suitability standards.',
    originalMessage: 'Recommendation: Allocate $2.1M (25% of portfolio) to SPXL to capture upside in rising equity environment.',
    detectedAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
    status: 'open',
    suggestedAction: 'Block recommendation. Leverage instruments are not suitable for Conservative profile. Review agent context window.',
    clientId: 'c3',
    clientName: 'Robert Castellano',
    agentType: 'PortfolioAgent',
  },
  {
    id: 'f3',
    type: 'Material Non-Public Information',
    source: 'ClientResponseAgent',
    severity: 'high',
    contentPreview: 'Client mentioned pending acquisition — agent response referenced it...',
    fullContent: 'During transcript analysis, client David Huang mentioned knowledge of a pending M&A transaction involving a public company (NVDA). Agent response acknowledged this without flagging potential MNPI concern.',
    originalMessage: 'Client transcript excerpt: "...I heard from someone at NVIDIA that they\'re about to acquire [company] next quarter, so I want to increase my position." Agent responded: "That\'s interesting context, let me look at increasing your NVDA position."',
    detectedAt: new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(),
    status: 'open',
    suggestedAction: 'Escalate to CCO immediately. Do not act on any NVDA trades. Document client conversation. Place client on watch list.',
    clientId: 'c5',
    clientName: 'David Huang',
    agentType: 'ClientResponseAgent',
  },
  {
    id: 'f4',
    type: 'Missing Risk Disclosure',
    source: 'OnboardingAgent',
    severity: 'medium',
    contentPreview: 'Welcome packet sent without ADV Part 2 attachment...',
    fullContent: 'Onboarding agent sent welcome packet to Samantha Okonkwo without attaching Form ADV Part 2A as required under SEC Rule 204-3. The document must be delivered at or before the commencement of the advisory relationship.',
    originalMessage: 'Email sent with attachments: [New_Account_Form.pdf, IPS_Template.pdf, W9_Blank.pdf]. Missing: Form_ADV_Part2A.pdf.',
    detectedAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    status: 'open',
    suggestedAction: 'Send follow-up email with ADV Part 2A immediately. Log disclosure delivery date.',
    clientId: 'c4',
    clientName: 'Samantha Okonkwo',
    agentType: 'OnboardingAgent',
  },
  {
    id: 'f5',
    type: 'Churning Pattern',
    source: 'TradeMonitor',
    severity: 'medium',
    contentPreview: '6 trades in 30 days for James Nakamura, turnover ratio 142%...',
    fullContent: 'Trade monitoring detected elevated transaction frequency for James Nakamura account. 6 trades executed in 30 days resulting in 142% annual turnover ratio. This is significantly above the account\'s historical average of 35% and warrants suitability review.',
    originalMessage: 'Trade log: 2026-02-01 BUY AAPL $85K, 2026-02-05 SELL AAPL $87K, 2026-02-08 BUY MSFT $90K... [6 total]',
    detectedAt: new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString(),
    status: 'open',
    suggestedAction: 'Review trade rationale. Document suitability justification for each trade. Contact compliance department.',
    clientId: 'c7',
    clientName: 'James Nakamura',
    agentType: 'TradeMonitor',
  },
  {
    id: 'f6',
    type: 'Communication Record',
    source: 'EmailMonitor',
    severity: 'low',
    contentPreview: 'Personal email used for client communication — non-archivable...',
    fullContent: 'Advisor sent client communication from personal Gmail account rather than firm email. Communication with Priya Mehta-Sharma on 2026-02-25 was sent from personal email and may not be captured in firm archiving system.',
    originalMessage: 'Email origin: personal.advisor@gmail.com → priya.ms@gmail.com, subject: "Quick note on your account"',
    detectedAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    status: 'reviewed',
    suggestedAction: 'Forward communication to firm email for archiving. Remind advisor of communication policies.',
    clientId: 'c2',
    clientName: 'Priya Mehta-Sharma',
    agentType: 'EmailMonitor',
  },
]

// ─── Dashboard Summary ────────────────────────────────────────────────────────

export const MOCK_DASHBOARD: DashboardSummary = {
  totalAum: 32_400_000,
  clientCount: 8,
  pendingApprovals: 6,
  urgentApprovals: 2,
  monthlyRevenue: 27_000,
  aiCostMtd: 47.82,
  aiCostLimit: 80,
  todaysMeetings: MOCK_MEETINGS.slice(0, 3),
  recentActivity: [
    {
      id: 'act1',
      timestamp: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
      agentType: 'EmailDraftAgent',
      action: 'Draft created',
      description: 'Follow-up email drafted for Harrison Whitfield re: portfolio rebalancing',
      status: 'pending',
    },
    {
      id: 'act2',
      timestamp: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
      agentType: 'ComplianceMonitor',
      action: 'Flag raised',
      description: 'Performance guarantee language detected in email draft',
      status: 'completed',
    },
    {
      id: 'act3',
      timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      agentType: 'CRMUpdateAgent',
      action: 'CRM update queued',
      description: 'Risk tolerance update for Priya Mehta-Sharma awaiting approval',
      status: 'pending',
    },
    {
      id: 'act4',
      timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      agentType: 'MeetingPrepAgent',
      action: 'Prep brief generated',
      description: 'Meeting prep brief ready for Harrison Whitfield annual review',
      status: 'completed',
    },
    {
      id: 'act5',
      timestamp: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
      agentType: 'OnboardingAgent',
      action: 'Welcome packet sent',
      description: 'Account opening documents sent to Samantha Okonkwo',
      status: 'completed',
    },
  ],
  complianceAlerts: { critical: 1, high: 2, medium: 2, low: 1 },
}

// ─── Usage ────────────────────────────────────────────────────────────────────

export const MOCK_USAGE: UsageSummary = {
  currentMonth: {
    cost: 47.82,
    limit: 80.00,
    interactions: 234,
    startDate: '2026-02-01',
    endDate: '2026-02-28',
  },
  trend: [
    { month: '2025-09', cost: 32.14, interactions: 156 },
    { month: '2025-10', cost: 41.87, interactions: 203 },
    { month: '2025-11', cost: 38.55, interactions: 187 },
    { month: '2025-12', cost: 29.12, interactions: 141 },
    { month: '2026-01', cost: 62.44, interactions: 298 },
    { month: '2026-02', cost: 47.82, interactions: 234 },
  ],
}

export const MOCK_USAGE_BREAKDOWN: UsageBreakdown = {
  byAgent: [
    { agentType: 'EmailDraftAgent', cost: 14.25, interactions: 72, pct: 29.8 },
    { agentType: 'MeetingPrepAgent', cost: 11.80, interactions: 45, pct: 24.7 },
    { agentType: 'ClientResponseAgent', cost: 9.44, interactions: 58, pct: 19.7 },
    { agentType: 'ComplianceMonitor', cost: 6.91, interactions: 34, pct: 14.5 },
    { agentType: 'CRMUpdateAgent', cost: 3.22, interactions: 16, pct: 6.7 },
    { agentType: 'OnboardingAgent', cost: 2.20, interactions: 9, pct: 4.6 },
  ],
  byDay: Array.from({ length: 27 }, (_, i) => ({
    date: `2026-02-${String(i + 1).padStart(2, '0')}`,
    cost: Math.random() * 4 + 0.5,
    interactions: Math.floor(Math.random() * 15 + 3),
  })),
}

// ─── Client Portfolio ─────────────────────────────────────────────────────────

export const MOCK_PORTFOLIO: Portfolio = {
  totalValue: 4_250_000,
  cashBalance: 127_500,
  unrealizedGains: 384_000,
  ytdReturn: 12.4,
  holdings: [
    { ticker: 'AAPL', name: 'Apple Inc.', shares: 850, price: 189.42, value: 160_907, weight: 3.79, dayChange: 2.14, dayChangePct: 1.14 },
    { ticker: 'MSFT', name: 'Microsoft Corp.', shares: 480, price: 415.22, value: 199_306, weight: 4.69, dayChange: -1.82, dayChangePct: -0.44 },
    { ticker: 'VTI', name: 'Vanguard Total Mkt ETF', shares: 4200, price: 238.15, value: 1_000_230, weight: 23.54, dayChange: 1.05, dayChangePct: 0.44 },
    { ticker: 'VXUS', name: 'Vanguard Intl ETF', shares: 6800, price: 61.22, value: 416_296, weight: 9.79, dayChange: 0.31, dayChangePct: 0.51 },
    { ticker: 'BND', name: 'Vanguard Bond ETF', shares: 8500, price: 74.85, value: 636_225, weight: 14.97, dayChange: -0.22, dayChangePct: -0.29 },
    { ticker: 'GLD', name: 'SPDR Gold ETF', shares: 1200, price: 198.44, value: 238_128, weight: 5.60, dayChange: 3.22, dayChangePct: 1.65 },
    { ticker: 'SGOV', name: 'iShares 0-3M Treasury', shares: 14000, price: 100.47, value: 1_406_580, weight: 33.10, dayChange: 0.02, dayChangePct: 0.02 },
    { ticker: 'CASH', name: 'Cash & Equivalents', shares: 1, price: 127_500, value: 127_500, weight: 3.00, dayChange: 0, dayChangePct: 0 },
  ],
  allocation: [
    { category: 'US Equity', value: 1_360_443, pct: 32.01, color: '#0A1628' },
    { category: 'Intl Equity', value: 416_296, pct: 9.79, color: '#C9A84C' },
    { category: 'Fixed Income', value: 636_225, pct: 14.97, color: '#3B82F6' },
    { category: 'Treasury', value: 1_406_580, pct: 33.10, color: '#10B981' },
    { category: 'Alternatives', value: 238_128, pct: 5.60, color: '#8B5CF6' },
    { category: 'Cash', value: 127_500, pct: 3.00, color: '#94A3B8' },
  ],
  performanceHistory: Array.from({ length: 12 }, (_, i) => {
    const base = 3_800_000
    return {
      date: `2026-${String(i + 3).padStart(2, '0')}-01`,
      value: base + (i * 40_000) + (Math.random() * 80_000 - 20_000),
      benchmark: base + (i * 28_000) + (Math.random() * 50_000 - 15_000),
    }
  }),
}

// ─── Client Goals ─────────────────────────────────────────────────────────────

export const MOCK_GOALS: Goal[] = [
  {
    id: 'g1',
    name: 'Retirement at 62',
    targetAmount: 6_000_000,
    currentAmount: 4_250_000,
    targetDate: '2028-06-01',
    progress: 70.8,
    status: 'on-track',
  },
  {
    id: 'g2',
    name: 'Daughter\'s College Fund',
    targetAmount: 250_000,
    currentAmount: 187_000,
    targetDate: '2027-09-01',
    progress: 74.8,
    status: 'on-track',
  },
  {
    id: 'g3',
    name: 'Vacation Home (Sedona)',
    targetAmount: 800_000,
    currentAmount: 210_000,
    targetDate: '2027-03-01',
    progress: 26.3,
    status: 'at-risk',
  },
]

// ─── Client Communications ────────────────────────────────────────────────────

export const MOCK_COMMUNICATIONS: Communication[] = [
  {
    id: 'cm1',
    type: 'email',
    subject: 'Re: Portfolio Rebalancing Proposal',
    preview: 'Thanks for the analysis. The FAANG reduction makes sense given my timeline...',
    date: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    direction: 'inbound',
  },
  {
    id: 'cm2',
    type: 'email',
    subject: 'Annual Review Agenda',
    preview: 'Attached please find the agenda for our meeting on February 27...',
    date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    direction: 'outbound',
  },
  {
    id: 'cm3',
    type: 'call',
    subject: '15-min Check-in Call',
    preview: 'Brief call discussing market volatility and client comfort level...',
    date: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    direction: 'outbound',
  },
]

// ─── Client Activity ──────────────────────────────────────────────────────────

export const MOCK_CLIENT_ACTIVITY: ActivityItem[] = [
  {
    id: 'ca1',
    timestamp: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    agentType: 'EmailDraftAgent',
    action: 'Email draft created',
    description: 'Rebalancing proposal follow-up email drafted and submitted for advisor approval',
    status: 'pending',
  },
  {
    id: 'ca2',
    timestamp: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    agentType: 'MeetingPrepAgent',
    action: 'Prep brief generated',
    description: 'Annual review prep brief generated — includes portfolio analysis and talking points',
    status: 'completed',
  },
  {
    id: 'ca3',
    timestamp: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    agentType: 'ComplianceMonitor',
    action: 'Compliance flag raised',
    description: 'Performance guarantee language detected in email draft — blocked pending review',
    status: 'completed',
  },
  {
    id: 'ca4',
    timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    agentType: 'Advisor',
    action: 'Meeting notes logged',
    description: 'Q4 2025 review notes logged to CRM',
    status: 'completed',
    userId: 'advisor-001',
  },
]

// ─── Client Documents ─────────────────────────────────────────────────────────

export const MOCK_DOCUMENTS: Document[] = [
  {
    id: 'doc1',
    name: 'Investment Policy Statement 2025.pdf',
    type: 'PDF',
    size: 245_000,
    uploadedAt: '2025-01-15T10:30:00Z',
    uploadedBy: 'Advisor',
    url: '#',
  },
  {
    id: 'doc2',
    name: 'Annual Review — Q4 2025.pdf',
    type: 'PDF',
    size: 892_000,
    uploadedAt: '2026-01-20T14:15:00Z',
    uploadedBy: 'MeetingSummaryAgent',
    url: '#',
  },
  {
    id: 'doc3',
    name: 'Risk Assessment Questionnaire.pdf',
    type: 'PDF',
    size: 128_000,
    uploadedAt: '2025-01-14T09:00:00Z',
    uploadedBy: 'Advisor',
    url: '#',
  },
  {
    id: 'doc4',
    name: 'Portfolio Statement — Feb 2026.pdf',
    type: 'PDF',
    size: 315_000,
    uploadedAt: '2026-02-28T06:00:00Z',
    uploadedBy: 'System',
    url: '#',
  },
  {
    id: 'doc5',
    name: 'Rebalancing Proposal Feb 2026.pdf',
    type: 'PDF',
    size: 512_000,
    uploadedAt: '2026-02-25T16:45:00Z',
    uploadedBy: 'PortfolioAgent',
    url: '#',
  },
]

// Mock prep brief
export const MOCK_PREP_BRIEF = {
  id: 'pb1',
  meetingId: 'm1',
  generatedAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  clientSummary: 'Harrison Whitfield, 58, tech executive (retired FAANG VP). $4.25M AUM, Moderate risk profile. Target retirement 2028 at 62. Portfolio YTD +12.4% vs. 8.9% benchmark. Strong relationship, 5+ years. Very data-driven, prefers detailed analysis.',
  portfolioChanges: 'FAANG exposure still at 28% (above IPS max of 25%). January rebalancing partially executed — AAPL reduced but MSFT/GOOG unchanged. Short-duration treasury allocation added (+$400K SGOV) in response to client request.',
  pendingTasks: [
    'Rebalancing proposal pending client approval (sent Feb 25)',
    'Structured notes research requested — 3 options to present',
    'Q1 2026 tax-loss harvesting review due by March 15',
    'Beneficiary designation update — client mentioned at last meeting',
  ],
  lifeEvents: [
    'Daughter applying to colleges — tuition planning relevant',
    'Mentioned Sedona vacation home goal — behind schedule (26% funded)',
    'Annual physical recently — no health concerns noted',
  ],
  marketContext: 'S&P 500 +2.1% in February. Rate expectations slightly elevated (10Y at 4.68%). Energy sector outperforming. Client\'s tech-heavy portion underperformed in Feb but ahead YTD. Gold +5.2% YTD — relevant to 5.6% GLD position.',
  talkingPoints: [
    'Review rebalancing proposal — get approval or address objections',
    'Present structured notes options for downside protection',
    'Discuss de-risking glide path for 2026–2028 (36 months to retirement)',
    'Update on college fund — Priya starting applications in fall',
    'Sedona home purchase timeline — gap analysis, options to accelerate',
    'Beneficiary designations — has he updated will/estate docs?',
  ],
  riskAlerts: [
    'FAANG concentration above IPS threshold — must address',
    'Compliance flag blocked rebalancing email draft — discuss with advisor',
  ],
}
