import { describe, it, expect } from 'vitest'
import type { Account, Trade } from './schema'
import { computeDashboard, computeWinRate, localDateString, localDateOf, tradesOnDay, dayQueryRange } from './stats'

const TODAY = '2030-03-15'

function account(over: Partial<Account> = {}): Account {
  return {
    id: 'acc-1',
    name: 'Demo account',
    broker: null,
    balance: 10000,
    startBalance: 10000,
    currency: 'USD',
    status: 'Active',
    category: 'Challenge',
    challengeType: null,
    profitTargetPct: 10,
    maxDailyLossPct: 5,
    maxOverallLossPct: 10,
    minTradingDays: 4,
    description: null,
    date: '2030-03-01',
    ...over,
  }
}

function trade(over: Partial<Trade> = {}): Trade {
  return {
    id: 't',
    name: 'Trade',
    direction: 'Long',
    entryPrice: 100,
    exitPrice: null,
    sl: null,
    tp: null,
    size: 1,
    pnl: null,
    riskPercent: null,
    riskAmount: null,
    rrRatio: null,
    leverage: null,
    atr14: null,
    spread: null,
    status: 'Closed',
    setupType: null,
    setupGrade: null,
    timeframe: null,
    emotion: null,
    mistakes: [],
    preTradeNote: null,
    lessonLearned: null,
    notes: null,
    checklistScore: null,
    tags: [],
    openDate: null,
    closeDate: null,
    accountId: 'acc-1',
    instrumentId: null,
    partialCloses: [],
    ...over,
  } as Trade
}

describe('localDateString', () => {
  it('uses local calendar fields, zero-padded', () => {
    expect(localDateString(new Date(2030, 0, 5, 23, 59))).toBe('2030-01-05')
  })
})

describe('computeWinRate', () => {
  it('is null with no closed trades with pnl', () => {
    expect(computeWinRate([])).toBeNull()
    expect(computeWinRate([trade({ status: 'Open', pnl: 10 }), trade({ pnl: null })])).toBeNull()
  })
  it('counts only pnl > 0 as wins', () => {
    const ts = [trade({ pnl: 10 }), trade({ pnl: -5 }), trade({ pnl: 0 }), trade({ pnl: 3 })]
    expect(computeWinRate(ts)).toBe(50)
  })
})

describe('computeDashboard — non-Funded account', () => {
  const trades = [
    trade({ id: 'b', pnl: -200, openDate: '2030-03-15T09:00', closeDate: '2030-03-15T10:00' }),
    trade({ id: 'a', pnl: 500, openDate: '2030-03-10T09:00', closeDate: '2030-03-10T11:00' }),
    trade({ id: 'c', status: 'Open', openDate: '2030-03-15T12:00' }),
  ]
  const d = computeDashboard(account(), trades, TODAY)

  it('builds the equity curve from startBalance, sorted by closeDate', () => {
    expect(d.equityCurve).toEqual([
      { date: '2030-03-01', balance: 10000 },
      { date: '2030-03-10T11:00', balance: 10500 },
      { date: '2030-03-15T10:00', balance: 10300 },
    ])
  })
  it('computes today figures', () => {
    expect(d.todayPnl).toBe(-200)
    expect(d.todayTradeCount).toBe(2)
    expect(d.todayWinRate).toBe(0)
    expect(d.weeklyWinRate).toBe(50)
  })
  it('computes FTMO progress', () => {
    expect(d.ftmoProgress).toEqual({
      profitPct: 3,
      dailyLossUsedPct: 2,
      overallLossUsedPct: 0,
      tradingDays: 2,
      equity: 10300,
      maxLossBalance: 9000,
    })
  })
  it('returns recent trades (max 5) and the placeholder violations', () => {
    expect(d.recentTrades).toHaveLength(3)
    expect(d.ruleViolationsToday).toBe(0)
    const many = Array.from({ length: 8 }, (_, i) => trade({ id: String(i) }))
    expect(computeDashboard(account(), many, TODAY).recentTrades).toHaveLength(5)
  })
  it('falls back to balance when startBalance is null, and skips FTMO progress', () => {
    const a = account({ startBalance: null, balance: 7000 })
    const r = computeDashboard(a, [], TODAY)
    expect(r.equityCurve).toEqual([{ date: '2030-03-01', balance: 7000 }])
    expect(r.ftmoProgress).toBeNull()
  })
  it('has no FTMO progress without a profit target', () => {
    expect(computeDashboard(account({ profitTargetPct: null }), trades, TODAY).ftmoProgress).toBeNull()
  })
})

describe('computeDashboard — Funded account', () => {
  // journaling started at 10 400 on a 10 000 account => 400 earned before journaling
  const a = account({ category: 'Funded', balance: 10400, startBalance: 10000, profitTargetPct: null })
  const trades = [trade({ pnl: -100, openDate: '2030-03-15T08:00', closeDate: '2030-03-15T09:00' })]
  const d = computeDashboard(a, trades, TODAY)

  it('starts the curve from balance, not startBalance', () => {
    expect(d.equityCurve).toEqual([
      { date: '2030-03-01', balance: 10400 },
      { date: '2030-03-15T09:00', balance: 10300 },
    ])
  })
  it('includes pre-journal P&L in FTMO progress even without a profit target', () => {
    expect(d.ftmoProgress).toEqual({
      profitPct: 3,
      dailyLossUsedPct: 1,
      overallLossUsedPct: 0,
      tradingDays: 1,
      equity: 10300,
      maxLossBalance: 9000,
    })
  })
  it('maxLossBalance is null when no overall limit is set', () => {
    const r = computeDashboard({ ...a, maxOverallLossPct: null }, trades, TODAY)
    expect(r.ftmoProgress?.maxLossBalance).toBeNull()
  })
})

describe('computeDashboard — edge cases', () => {
  it('handles a day with no trades', () => {
    const d = computeDashboard(account(), [trade({ pnl: 50, openDate: '2030-03-01', closeDate: '2030-03-01' })], TODAY)
    expect(d.todayPnl).toBe(0)
    expect(d.todayTradeCount).toBe(0)
    expect(d.todayWinRate).toBeNull()
    expect(d.ftmoProgress?.dailyLossUsedPct).toBe(0)
  })
  it('ignores trades without closeDate in the curve but counts their pnl', () => {
    const d = computeDashboard(account(), [trade({ pnl: 100, closeDate: null })], TODAY)
    expect(d.equityCurve).toHaveLength(1)
    expect(d.ftmoProgress?.profitPct).toBe(1)
    expect(d.ftmoProgress?.tradingDays).toBe(1) // the undefined date still counts as one entry
  })
  it('uses today as curve start date when the account has no date', () => {
    expect(computeDashboard(account({ date: null }), [], TODAY).equityCurve[0].date).toBe(TODAY)
  })
})

describe('local day of a trade (Europe/Rome)', () => {
  const ROME = 'Europe/Rome'

  it('a trade opened 00:30 local in summer (UTC+2) belongs to that local day, not the UTC one', () => {
    // 2030-06-15T22:30Z = 2030-06-16 00:30 in Rome
    expect(localDateOf('2030-06-15T22:30:00.000Z', ROME)).toBe('2030-06-16')
  })

  it('winter (UTC+1): 23:30Z is already the next local day, 22:30Z is not', () => {
    expect(localDateOf('2030-01-15T23:30:00.000Z', ROME)).toBe('2030-01-16')
    expect(localDateOf('2030-01-15T22:30:00.000Z', ROME)).toBe('2030-01-15')
  })

  it('date-only values are left unchanged', () => {
    expect(localDateOf('2030-03-15', ROME)).toBe('2030-03-15')
  })

  it('tradesOnDay counts the 00:30-local trade on its local day only', () => {
    const t = trade({ openDate: '2030-06-15T22:30:00.000Z' })
    expect(tradesOnDay([t], '2030-06-16', ROME)).toHaveLength(1)
    expect(tradesOnDay([t], '2030-06-15', ROME)).toHaveLength(0)
  })

  it('the daily loss and today counters include a trade opened between 00:00 and 02:00 local', () => {
    const t = trade({ openDate: '2030-06-15T22:30:00.000Z', pnl: -300, status: 'Closed', closeDate: '2030-06-16' })
    const d = computeDashboard(account(), [t], '2030-06-16', ROME)
    expect(d.todayTradeCount).toBe(1)
    expect(d.todayPnl).toBe(-300)
    expect(d.ftmoProgress?.dailyLossUsedPct).toBeCloseTo(3)
  })

  it('dayQueryRange covers the day with one day on each side', () => {
    expect(dayQueryRange('2030-03-01')).toEqual({ from: '2030-02-28', to: '2030-03-02' })
    expect(dayQueryRange('2030-12-31')).toEqual({ from: '2030-12-30', to: '2031-01-01' })
  })
})
