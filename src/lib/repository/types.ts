/**
 * Data-access contract for the journal. Components and hooks depend on this
 * interface only; implementations (HTTP backend, Notion connector) are selected
 * in `./index.ts`.
 *
 * Every method is async and may reject (network error, connector error, ...).
 */
import type {
  Trade,
  Account,
  Instrument,
  CreateTrade,
  UpdateTrade,
  CloseTradeRequest,
  DailyRoutine,
  UpdateRoutine,
} from '../schema'

export interface TradeFilters {
  accountId?: string
  instrument?: string
  from?: string
  to?: string
}

export interface DashboardStats {
  equityCurve: { date: string; balance: number }[]
  todayPnl: number
  todayTradeCount: number
  todayWinRate: number | null
  weeklyWinRate: number | null
  ftmoProgress: {
    profitPct: number
    dailyLossUsedPct: number
    overallLossUsedPct: number
    tradingDays: number
    equity: number
    maxLossBalance: number | null
  } | null
  recentTrades: Trade[]
  ruleViolationsToday: number
}

export interface TodayRoutine {
  date: string
  routine: DailyRoutine | null
  streak: number
  tradesToday: number
  dailyTradeLimit: number
}

export interface JournalRepository {
  // Trades
  getTrades(filters?: TradeFilters): Promise<Trade[]>
  getTrade(id: string): Promise<Trade>
  createTrade(data: CreateTrade): Promise<Trade>
  updateTrade(id: string, data: UpdateTrade): Promise<Trade>
  closeTrade(id: string, data: CloseTradeRequest): Promise<Trade>
  uploadTradeImage(tradeId: string, file: File): Promise<void>

  // Accounts
  getAccounts(): Promise<Account[]>
  getAccount(id: string): Promise<Account>

  // Instruments
  getInstruments(journalId?: string): Promise<Instrument[]>
  getInstrument(id: string): Promise<Instrument>

  // Dashboard
  getDashboard(accountId: string): Promise<DashboardStats>

  // Routines
  getTodayRoutine(accountId?: string, date?: string): Promise<TodayRoutine>
  updateRoutine(data: UpdateRoutine): Promise<DailyRoutine>
  getRecentRoutines(limit?: number): Promise<DailyRoutine[]>
}
