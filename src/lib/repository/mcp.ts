/**
 * Read-only JournalRepository over the Notion connector (artifact runtime).
 * Writes are T8. Every method is a closure: none depends on `this`
 * (LogTrade.tsx passes `repository.createTrade` unbound).
 *
 * Data flows only through TanStack Query `queryFn`s calling these methods: no extra cache.
 * Notion values are data, never markup.
 */
import { SOURCES, TOOLS } from '@/config/notion-sources'
import { computeStreak, DAILY_TRADE_LIMIT } from '../routine'
import { computeDashboard, localDateString } from '../stats'
import { pageUrl, type Raw } from '../notion-mcp/shared'
import { parseTradeRow, parseTradePage } from '../notion-mcp/trades'
import { parseAccountRow, parseAccountPage } from '../notion-mcp/accounts'
import { parseInstrumentRow, parseInstrumentPage } from '../notion-mcp/instruments'
import { parseRoutineRow } from '../notion-mcp/routines'
import { createMcpClient, NotImplementedError, type McpClient } from './mcp-client'
import type { JournalRepository, TodayRoutine, TradeFilters } from './types'

const PAGE_LIMIT = 100
const MAX_PAGES = 50 // safety stop against a cursor loop

// --- filter builders (shape from the notion-query-data-sources schema) ---

type Filter = Record<string, unknown>
const exact = (value: unknown) => ({ type: 'exact', value })

const dateFilter = (property: string, operator: 'date_is_on_or_after' | 'date_is_on_or_before', day: string): Filter => ({
  type: 'property', property, propertyType: 'date', operator, value: exact(day),
})
/** Relation filters accept ONLY the full page URL (SPIKE). */
const relationFilter = (property: string, id: string): Filter => ({
  type: 'property', property, propertyType: 'relation', operator: 'relation_contains', value: exact(pageUrl(id)),
})
const checkboxFilter = (property: string, v: boolean): Filter => ({
  type: 'property', property, propertyType: 'checkbox', operator: 'checkbox_is', value: exact(v),
})
const group = (filters: Filter[]): Filter | undefined =>
  filters.length === 0 ? undefined : { type: 'group', operator: 'and', filters }

interface RowsQuery {
  source: string
  filters?: Filter[]
  sort?: { property: string; direction: 'ascending' | 'descending' }[]
  /** Stop after this many rows (single page when ≤ 100). Default: all rows. */
  max?: number
}

/** Rows page of a payload. TODO(T7): confirm the key holding rows (`results` assumed). */
function pageOf(payload: unknown): { rows: Raw[]; next: string | null } {
  if (Array.isArray(payload)) return { rows: payload as Raw[], next: null }
  const p = (payload ?? {}) as { results?: unknown; rows?: unknown; next_cursor?: unknown; has_more?: unknown }
  const list = Array.isArray(p.results) ? p.results : Array.isArray(p.rows) ? p.rows : []
  const next = p.has_more !== false && typeof p.next_cursor === 'string' && p.next_cursor ? p.next_cursor : null
  return { rows: list as Raw[], next }
}

export function createMcpRepository(client: McpClient = createMcpClient()): JournalRepository {
  async function queryRows(q: RowsQuery): Promise<Raw[]> {
    const out: Raw[] = []
    let cursor: string | undefined
    for (let i = 0; i < MAX_PAGES; i++) {
      const remaining = q.max != null ? q.max - out.length : PAGE_LIMIT
      const data: Record<string, unknown> = {
        mode: 'rows',
        data_source_url: q.source,
        limit: Math.min(PAGE_LIMIT, remaining),
      }
      const filter = group(q.filters ?? [])
      if (filter) data.filter = filter
      if (q.sort) data.sort = q.sort
      if (cursor) data.start_cursor = cursor
      const { rows, next } = pageOf(await client.read(TOOLS.query, { data }))
      out.push(...rows)
      if (!next || (q.max != null && out.length >= q.max)) break
      cursor = next
    }
    return q.max != null ? out.slice(0, q.max) : out
  }

  const fetchPage = (id: string) => client.read(TOOLS.fetch, { id: pageUrl(id) })

  const getTrades: JournalRepository['getTrades'] = async (filters: TradeFilters = {}) => {
    const f: Filter[] = []
    if (filters.accountId) f.push(relationFilter('JournalId', filters.accountId))
    if (filters.from) f.push(dateFilter('OpenDate', 'date_is_on_or_after', filters.from))
    if (filters.to) f.push(dateFilter('OpenDate', 'date_is_on_or_before', filters.to))
    // `instrument` is accepted but ignored, like the HTTP backend.
    const rows = await queryRows({
      source: SOURCES.trades, filters: f,
      sort: [{ property: 'OpenDate', direction: 'descending' }],
    })
    return rows.map(parseTradeRow)
  }

  const getAccount: JournalRepository['getAccount'] = async (id) => parseAccountPage(await fetchPage(id))

  const getRecentRoutines: JournalRepository['getRecentRoutines'] = async (limit = 7) => {
    const rows = await queryRows({
      source: SOURCES.dailyRoutines,
      sort: [{ property: 'Date', direction: 'descending' }],
      max: Math.min(limit, 100),
    })
    return rows.map(parseRoutineRow)
  }

  const getTodayRoutine: JournalRepository['getTodayRoutine'] = async (accountId, date) => {
    const day = date ?? localDateString()
    const [routineRows, recent, trades] = await Promise.all([
      queryRows({
        source: SOURCES.dailyRoutines,
        // equality via both bounds with the same date (SPIKE verified on_or_after/before)
        filters: [dateFilter('Date', 'date_is_on_or_after', day), dateFilter('Date', 'date_is_on_or_before', day)],
        max: 1,
      }),
      getRecentRoutines(60),
      accountId ? getTrades({ accountId, from: day, to: day }) : Promise.resolve([]),
    ])
    const today: TodayRoutine = {
      date: day,
      routine: routineRows[0] ? parseRoutineRow(routineRows[0]) : null,
      streak: computeStreak(recent, day),
      tradesToday: trades.length,
      dailyTradeLimit: DAILY_TRADE_LIMIT,
    }
    return today
  }

  return {
    getTrades,
    getTrade: async (id) => parseTradePage(await fetchPage(id)),
    createTrade: async () => { throw new NotImplementedError('Creare un trade') },
    updateTrade: async () => { throw new NotImplementedError('Modificare un trade') },
    closeTrade: async () => { throw new NotImplementedError('Chiudere un trade') },
    uploadTradeImage: async () => { throw new NotImplementedError('Caricare uno screenshot') },

    getAccounts: async () =>
      (await queryRows({ source: SOURCES.accounts, sort: [{ property: 'Date', direction: 'descending' }] }))
        .map(parseAccountRow),
    getAccount,

    getInstruments: async (journalId) => {
      const f: Filter[] = [checkboxFilter('Active', true)]
      if (journalId) f.push(relationFilter('JournalId', journalId))
      const rows = await queryRows({
        source: SOURCES.instruments, filters: f,
        sort: [{ property: 'Name', direction: 'ascending' }],
      })
      return rows.map(parseInstrumentRow)
    },
    getInstrument: async (id) => parseInstrumentPage(await fetchPage(id)),

    getDashboard: async (accountId) => {
      const [account, trades] = await Promise.all([getAccount(accountId), getTrades({ accountId })])
      return computeDashboard(account, trades, localDateString())
    },

    getTodayRoutine,
    updateRoutine: async () => { throw new NotImplementedError('Salvare la routine') },
    getRecentRoutines,
  }
}

export const mcpRepository: JournalRepository = createMcpRepository()
