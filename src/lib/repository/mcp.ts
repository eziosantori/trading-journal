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
import { computeDashboard, dayQueryRange, localDateString, tradesOnDay } from '../stats'
import { idFromUrl, pageUrl, type Raw } from '../notion-mcp/shared'
import {
  parseTradeRow, parseTradePage, toTradeProperties, createTradeData, updateTradeData,
  closeTradeData, optimisticTrade, type TradeWriteData,
} from '../notion-mcp/trades'
import { parseAccountRow, parseAccountPage } from '../notion-mcp/accounts'
import { parseInstrumentRow, parseInstrumentPage } from '../notion-mcp/instruments'
import { parseRoutineRow, parseRoutinePage, toRoutineProperties } from '../notion-mcp/routines'
import type { DailyRoutine } from '../schema'
import { createMcpClient, McpError, NotImplementedError, type McpClient } from './mcp-client'
import type { Trade } from '../schema'

import type { JournalRepository, TodayRoutine, TradeFilters } from './types'

/**
 * Creates in flight (module level, so it survives a page unmount/remount): a second identical
 * create is refused instead of making a duplicate while claude.ai still waits for approval.
 */
const createsInFlight = new Set<string>()
async function guardCreate<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (createsInFlight.has(key)) {
    throw new McpError(
      'Un salvataggio identico è già in corso: attendi la risposta di claude.ai prima di riprovare.',
      'duplicate',
    )
  }
  createsInFlight.add(key)
  try {
    return await fn()
  } finally {
    createsInFlight.delete(key)
  }
}

/**
 * Routine saves of the same day run one after the other (module level): two quick clicks on
 * different fields must both land, each doing its own find-then-write after the previous ended.
 * If a save ends with an UNKNOWN outcome the ones already queued behind it do not start (they
 * could duplicate the page); after a certain refusal the queue goes on.
 */
type RoutineOutcome = 'ok' | 'unknown' | 'refused'
const routineTail = new Map<string, Promise<RoutineOutcome>>()
/** Page of the day created/updated by this session: the rows query may not see a fresh page yet. */
const routineKnown = new Map<string, DailyRoutine>()

/** Test helper. */
export function resetRoutineState(): void {
  routineTail.clear()
  routineKnown.clear()
}

const isUnknownOutcome = (e: unknown) =>
  e instanceof McpError && (e.kind === 'write_unknown' || e.kind === 'write_unconfirmed')

function queueRoutine<T>(day: string, fn: () => Promise<T>): Promise<T> {
  const prev = routineTail.get(day)
  const run = (async () => {
    if (prev && (await prev) === 'unknown') {
      throw new McpError(
        'Il salvataggio precedente ha avuto esito incerto: questa modifica NON è stata salvata. Controlla su Notion, poi riprova.',
        'write_unknown',
      )
    }
    return fn()
  })()
  const outcome: Promise<RoutineOutcome> = run.then(
    () => 'ok' as const,
    (e) => (isUnknownOutcome(e) ? ('unknown' as const) : ('refused' as const)),
  )
  routineTail.set(day, outcome)
  void outcome.then(() => {
    if (routineTail.get(day) === outcome) routineTail.delete(day)
  })
  return run
}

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
      // Wide range, then filtered by local day: openDate is a UTC instant.
      accountId ? getTrades({ accountId, ...dayQueryRange(day) }) : Promise.resolve([]),
    ])
    const today: TodayRoutine = {
      date: day,
      routine: routineRows[0] ? parseRoutineRow(routineRows[0]) : null,
      streak: computeStreak(recent, day),
      tradesToday: tradesOnDay(trades, day).length,
      dailyTradeLimit: DAILY_TRADE_LIMIT,
    }
    return today
  }

  // --- writes: never retried; the page is re-read afterwards ---

  /** Id of the page created by notion-create-pages (`{pages:[{id,url,properties}]}`, verified live in T8). */
  const createdId = (payload: unknown): string | null => {
    const first = ((payload as { pages?: unknown[] } | null)?.pages ?? [])[0] as { id?: unknown; url?: unknown } | undefined
    return idFromUrl(first?.id) ?? idFromUrl(first?.url)
  }

  /** Re-reads a page; a failed re-read after a successful write must not look like a failed save. */
  async function reread<T>(id: string, parse: (r: unknown) => T, fallback: () => T): Promise<T> {
    try {
      return parse(await fetchPage(id))
    } catch (e) {
      console.warn('Salvato su Notion, ma la rilettura è fallita:', e)
      return fallback()
    }
  }

  const writeTrade = async (id: string, w: TradeWriteData): Promise<Trade> => {
    await client.write(TOOLS.update, {
      page_id: id, command: 'update_properties', properties: toTradeProperties(w), allow_async: false,
    })
    return reread(id, parseTradePage, () => optimisticTrade(id, w))
  }

  const getInstrument: JournalRepository['getInstrument'] = async (id) => parseInstrumentPage(await fetchPage(id))

  return {
    getTrades,
    getTrade: async (id) => parseTradePage(await fetchPage(id)),
    createTrade: (data) => guardCreate(`trade:${JSON.stringify(data)}`, async () => {
      const symbol = (await getInstrument(data.instrumentId).catch(() => null))?.symbol || 'Trade'
      const w = createTradeData(data, symbol)
      const payload = await client.write(TOOLS.create, {
        parent: { type: 'data_source_id', data_source_id: SOURCES.trades.replace('collection://', '') },
        pages: [{ properties: toTradeProperties(w) }],
        allow_async: false,
      })
      const id = createdId(payload)
      if (!id) throw new McpError('Trade creato, ma Notion non ha restituito il suo id. Controlla su Notion prima di salvare di nuovo.', 'write_unknown')
      return reread(id, parseTradePage, () => optimisticTrade(id, w))
    }),
    updateTrade: (id, data) => writeTrade(id, updateTradeData(data)),
    closeTrade: (id, data) => writeTrade(id, closeTradeData(data, new Date().toISOString())),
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
    getInstrument,

    getDashboard: async (accountId) => {
      const [account, trades] = await Promise.all([getAccount(accountId), getTrades({ accountId })])
      return computeDashboard(account, trades, localDateString())
    },

    getTodayRoutine,
    updateRoutine: (data) => queueRoutine(data.date, async () => {
      // Find + write is not atomic (see MAPPING.md): two concurrent saves could create two pages.
      const rows = await queryRows({
        source: SOURCES.dailyRoutines,
        filters: [dateFilter('Date', 'date_is_on_or_after', data.date), dateFilter('Date', 'date_is_on_or_before', data.date)],
        max: 1,
      })
      const existing = rows[0] ? parseRoutineRow(rows[0]) : (routineKnown.get(data.date) ?? null)
      const props = toRoutineProperties(data, { existing: !!existing })
      // Review time only when morning review flips false → true (local HH:mm), as the server did.
      if (data.morningReviewDone && !existing?.morningReviewDone) {
        const now = new Date()
        props.MorningReviewTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      }
      const fallback = (id: string): DailyRoutine => ({
        id, date: data.date, morningReviewDone: false, morningReviewTime: null, eveningJournalDone: false,
        checklistCompleted: null, checklistTotal: null, tradesCount: null, ruleViolations: null,
        dailyNote: null, eveningNote: null, emotionAvg: null, marketBias: null,
        marketScenarioA: null, marketScenarioB: null, marketScenarioC: null,
        ...(existing ?? {}),
        ...(data.morningReviewDone != null && { morningReviewDone: data.morningReviewDone }),
        ...(data.eveningJournalDone != null && { eveningJournalDone: data.eveningJournalDone }),
        ...(data.dailyNote != null && { dailyNote: data.dailyNote }),
        ...(data.eveningNote != null && { eveningNote: data.eveningNote }),
        ...(data.emotionAvg != null && { emotionAvg: data.emotionAvg }),
        ...(data.marketBias != null && { marketBias: data.marketBias }),
        ...(data.marketScenarioA != null && { marketScenarioA: data.marketScenarioA }),
        ...(data.marketScenarioB != null && { marketScenarioB: data.marketScenarioB }),
        ...(data.marketScenarioC != null && { marketScenarioC: data.marketScenarioC }),
      })
      if (existing) {
        await client.write(TOOLS.update, {
          page_id: existing.id, command: 'update_properties', properties: props, allow_async: false,
        })
        const updated = await reread(existing.id, parseRoutinePage, () => fallback(existing.id))
        routineKnown.set(data.date, updated)
        return updated
      }
      const payload = await client.write(TOOLS.create, {
        parent: { type: 'data_source_id', data_source_id: SOURCES.dailyRoutines.replace('collection://', '') },
        pages: [{ properties: props }],
        allow_async: false,
      })
      const id = createdId(payload)
      if (!id) throw new McpError('Routine creata, ma Notion non ha restituito il suo id. Controlla su Notion prima di salvare di nuovo.', 'write_unknown')
      const created = await reread(id, parseRoutinePage, () => fallback(id))
      routineKnown.set(data.date, created)
      return created
    }),
    getRecentRoutines,
  }
}

export const mcpRepository: JournalRepository = createMcpRepository()
