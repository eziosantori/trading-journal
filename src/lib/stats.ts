/**
 * Dashboard statistics — pure functions, unit tested.
 * No server-only imports: runs both in the Hono route and in the browser.
 */
import type { Account, Trade } from './schema'

export interface EquityPoint {
  date: string
  balance: number
}

export interface FtmoProgress {
  profitPct: number
  dailyLossUsedPct: number
  overallLossUsedPct: number
  tradingDays: number
  equity: number
  maxLossBalance: number | null
}

export interface DashboardStats {
  equityCurve: EquityPoint[]
  todayPnl: number
  todayTradeCount: number
  todayWinRate: number | null
  weeklyWinRate: number | null
  ftmoProgress: FtmoProgress | null
  recentTrades: Trade[]
  ruleViolationsToday: number
}

/** Local calendar date as YYYY-MM-DD (not UTC, unlike toISOString). */
export function localDateString(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Calendar day (YYYY-MM-DD) of a trade date. Notion datetimes are UTC instants, so the local
 * day is not the string prefix (a trade opened 00:30 in Rome is the previous day in UTC).
 * Date-only values are returned unchanged. `timeZone` (IANA) exists for tests; by default
 * the runtime's local zone is used, like `today`.
 */
export function localDateOf(value: string, timeZone?: string): string {
  if (!value.includes('T')) return value.slice(0, 10)
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value.slice(0, 10)
  if (!timeZone) return localDateString(d)
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

/** Trades opened on the local calendar day `day`. */
export function tradesOnDay(trades: Trade[], day: string, timeZone?: string): Trade[] {
  return trades.filter((t) => t.openDate != null && localDateOf(t.openDate, timeZone) === day)
}

/**
 * Query range that surely contains every trade of the local day `day`, whatever the time zone
 * and however the data source compares dates: one day each side. Filter the result with
 * `tradesOnDay`.
 */
export function dayQueryRange(day: string): { from: string; to: string } {
  const [y, m, d] = day.split('-').map(Number)
  const shift = (n: number) => localDateString(new Date(y, m - 1, d + n, 12))
  return { from: shift(-1), to: shift(1) }
}

/** Win rate (%) over closed trades that have a P&L; null when there are none. */
export function computeWinRate(trades: Trade[]): number | null {
  const closed = trades.filter((t) => t.status === 'Closed' && t.pnl != null)
  if (closed.length === 0) return null
  return (closed.filter((t) => (t.pnl ?? 0) > 0).length / closed.length) * 100
}

// Funded account: Balance = balance when journaling started (Date), StartBalance = the
// account size the loss limits are computed on. P&L before journaling is the gap between them.
const isFundedAccount = (account: Account) => account.category === 'Funded'

/** One point per closed trade (with a closeDate), sorted by close date. */
export function computeEquityCurve(
  account: Account,
  trades: Trade[],
  today: string,
): EquityPoint[] {
  let balance = isFundedAccount(account) ? account.balance : (account.startBalance ?? account.balance)
  const curve: EquityPoint[] = [{ date: account.date ?? today, balance }]
  const sorted = trades
    .filter((t) => t.status === 'Closed' && t.closeDate)
    .sort((a, b) => (a.closeDate! > b.closeDate! ? 1 : -1))
  for (const t of sorted) {
    balance += t.pnl ?? 0
    curve.push({ date: t.closeDate!, balance })
  }
  return curve
}

export function computeFtmoProgress(
  account: Account,
  trades: Trade[],
  today: string,
  timeZone?: string,
): FtmoProgress | null {
  const isFunded = isFundedAccount(account)
  if (!account.startBalance) return null
  if (!account.profitTargetPct && !isFunded) return null
  const closedTrades = trades.filter((t) => t.status === 'Closed')
  const todayTrades = tradesOnDay(trades, today, timeZone)
  const journalPnl = closedTrades.reduce((s, t) => s + (t.pnl ?? 0), 0)
  const totalPnl = isFunded ? account.balance - account.startBalance + journalPnl : journalPnl
  const todayPnl = todayTrades.reduce((s, t) => s + (t.pnl ?? 0), 0)
  const profitPct = (totalPnl / account.startBalance) * 100
  const dailyLossUsedPct = todayPnl < 0 ? (Math.abs(todayPnl) / account.startBalance) * 100 : 0
  const overallLossUsedPct = totalPnl < 0 ? (Math.abs(totalPnl) / account.startBalance) * 100 : 0
  const tradingDays = new Set(closedTrades.map((t) => t.closeDate?.split('T')[0])).size
  const equity = account.startBalance + totalPnl
  const maxLossBalance =
    account.maxOverallLossPct != null
      ? account.startBalance * (1 - account.maxOverallLossPct / 100)
      : null
  return { profitPct, dailyLossUsedPct, overallLossUsedPct, tradingDays, equity, maxLossBalance }
}

/** `today` is a local YYYY-MM-DD date (see localDateString). */
export function computeDashboard(
  account: Account,
  trades: Trade[],
  today: string,
  timeZone?: string,
): DashboardStats {
  const todayTrades = tradesOnDay(trades, today, timeZone)
  return {
    equityCurve: computeEquityCurve(account, trades, today),
    todayPnl: todayTrades.reduce((s, t) => s + (t.pnl ?? 0), 0),
    todayTradeCount: todayTrades.length,
    todayWinRate: computeWinRate(todayTrades),
    weeklyWinRate: computeWinRate(trades),
    ftmoProgress: computeFtmoProgress(account, trades, today, timeZone),
    recentTrades: trades.slice(0, 5),
    ruleViolationsToday: 0, // TODO: calculate from DailyRoutines
  }
}
