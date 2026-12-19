/**
 * Trades <-> Notion connector formats (see docs/artifact-port/SPIKE.md).
 * Mirrors `mapPage` in server/notion/trades.ts: same defaults, same null handling.
 * Pure functions, no I/O; Notion values are data, never markup.
 */
import { z } from 'zod'
import { PartialCloseSchema } from '../schema'
import type { Trade, CreateTrade, UpdateTrade, CloseTradeRequest, PartialClose, SetupType, SetupGrade, Timeframe, Emotion, Mistake, TradeStatus, TradeDirection } from '../schema'
import {
  type Raw,
  rowText,
  fetchText,
  idFromUrl,
  pageUrl,
  stringArray,
  firstRelationId,
  numberOrNull,
  stringOrNull,
  dateStart,
  dateProperties,
  extractProperties,
  extractPageId,
} from './shared'

type TextFn = (v: unknown) => string | null

const PartialClosesSchema = z.array(PartialCloseSchema)

/** Empty text is a trade with no partial closes; non-empty but invalid text is flagged so the UI
 *  never builds a new history on top of (and overwrites) something it could not read. */
function parsePartialCloses(raw: string | null): { list: PartialClose[]; invalid: boolean } {
  if (!raw || !raw.trim()) return { list: [], invalid: false }
  try {
    const parsed = PartialClosesSchema.safeParse(JSON.parse(raw))
    return parsed.success ? { list: parsed.data, invalid: false } : { list: [], invalid: true }
  } catch {
    return { list: [], invalid: true }
  }
}

/** Common mapping; `text` is the format-specific text decoder, `id` comes from the caller. */
function mapProps(id: string, p: Raw, text: TextFn): Trade {
  const num = (k: string) => numberOrNull(p[k])
  const closes = parsePartialCloses(text(p.PartialCloses))
  return {
    id,
    name: text(p.Name) ?? '',
    direction: (stringOrNull(p.Direction) ?? 'Long') as TradeDirection,
    entryPrice: num('EntryPrice') ?? 0,
    exitPrice: num('ExitPrice'),
    sl: num('SL'),
    tp: num('TP'),
    size: num('Size') ?? 0,
    pnl: num('PnL'),
    riskPercent: num('RiskPercent'),
    riskAmount: num('RiskAmount'),
    rrRatio: num('RR_Ratio'),
    leverage: num('Leverage'),
    atr14: num('ATR14'),
    spread: num('Spread'),
    status: (stringOrNull(p.Status) ?? 'Open') as TradeStatus,
    setupType: stringOrNull(p.Strategy) as SetupType | null,
    setupGrade: stringOrNull(p.SetupGrade) as SetupGrade | null,
    timeframe: (stringOrNull(p.Timeframe) ?? '1h') as Timeframe,
    emotion: stringOrNull(p.Sentiment) as Emotion | null,
    mistakes: stringArray(p.Mistakes) as Mistake[],
    preTradeNote: text(p.PreTradeNote),
    lessonLearned: text(p.LessonLearned),
    notes: text(p.Notes),
    checklistScore: num('ChecklistScore'),
    tags: stringArray(p.Tags),
    openDate: dateStart(p, 'OpenDate'),
    closeDate: dateStart(p, 'CloseDate'),
    accountId: firstRelationId(p.JournalId),
    instrumentId: firstRelationId(p.InstrumentId),
    partialCloses: closes.list,
    ...(closes.invalid ? { partialClosesInvalid: true } : {}),
  }
}

/** Rows mode (notion-query-data-sources): flat row, id from `url`. */
export function parseTradeRow(row: Raw): Trade {
  const id = idFromUrl(row.url)
  if (!id) throw new Error('Trade row has no valid url')
  return mapProps(id, row, rowText)
}

/** notion-fetch result of a single trade page. */
export function parseTradePage(fetchResult: unknown): Trade {
  const id = extractPageId(fetchResult)
  if (!id) throw new Error('Trade page has no valid url')
  return mapProps(id, extractProperties(fetchResult), fetchText)
}

/** Fields accepted for writing: union of create and update payloads. */
export type TradeWriteData = Partial<Omit<Trade, 'id' | 'partialCloses'>> & {
  partialCloses?: PartialClose[]
}

/**
 * Properties for notion-create-pages / notion-update-page. Only defined (not undefined)
 * fields are emitted; null on a nullable field clears it.
 */
export function toTradeProperties(data: TradeWriteData): Raw {
  const out: Raw = {}
  const set = (key: string, v: unknown) => {
    if (v !== undefined) out[key] = v
  }

  set('Name', data.name)
  set('Direction', data.direction)
  set('EntryPrice', data.entryPrice)
  set('ExitPrice', data.exitPrice)
  set('SL', data.sl)
  set('TP', data.tp)
  set('Size', data.size)
  set('PnL', data.pnl)
  set('RiskPercent', data.riskPercent)
  set('RiskAmount', data.riskAmount)
  set('RR_Ratio', data.rrRatio)
  set('Leverage', data.leverage)
  set('ATR14', data.atr14)
  set('Spread', data.spread)
  set('Status', data.status)
  set('Strategy', data.setupType)
  set('SetupGrade', data.setupGrade)
  set('Timeframe', data.timeframe)
  set('Sentiment', data.emotion)
  set('ChecklistScore', data.checklistScore)

  // Verified live (T8): plain strings are accepted as-is; Notion stores them and returns them markdown-escaped on read (handled by fetchText/rowText).
  set('PreTradeNote', data.preTradeNote)
  set('LessonLearned', data.lessonLearned)
  set('Notes', data.notes)
  if (data.partialCloses !== undefined) out.PartialCloses = JSON.stringify(data.partialCloses)

  // Multi-select: JSON-string array (per the data source's SQLite schema; verified live in T8).
  if (data.mistakes !== undefined) out.Mistakes = JSON.stringify(data.mistakes)
  if (data.tags !== undefined) out.Tags = JSON.stringify(data.tags)

  if (data.openDate !== undefined) Object.assign(out, dateProperties('OpenDate', data.openDate))
  if (data.closeDate !== undefined) Object.assign(out, dateProperties('CloseDate', data.closeDate))

  if (data.accountId !== undefined) out.JournalId = data.accountId ? [pageUrl(data.accountId)] : []
  if (data.instrumentId !== undefined) out.InstrumentId = data.instrumentId ? [pageUrl(data.instrumentId)] : []

  return out
}

/** Trade name like the REST backend: `SYMBOL yymmdd-hhmm` in UTC (symbol falls back to "Trade"). */
export function formatTradeName(symbol: string, openDate: string): string {
  const d = new Date(openDate)
  const pad = (n: number) => String(n).padStart(2, '0')
  const yy = String(d.getUTCFullYear()).slice(-2)
  return `${symbol} ${yy}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`
}

/** Create payload → write data, with the same field rules as `createTrade` in server/notion/trades.ts. */
export function createTradeData(data: CreateTrade, symbol: string): TradeWriteData {
  const w: TradeWriteData = {
    name: formatTradeName(symbol, data.openDate),
    direction: data.direction,
    entryPrice: data.entryPrice,
    size: data.size,
    status: data.status ?? 'Open',
    openDate: data.openDate,
    riskPercent: data.riskPercent,
    riskAmount: data.riskAmount,
    preTradeNote: data.preTradeNote,
    setupType: data.setupType,
    timeframe: data.timeframe ?? '1h',
    accountId: data.accountId,
    instrumentId: data.instrumentId,
  }
  if (data.sl != null) w.sl = data.sl
  if (data.tp != null) w.tp = data.tp
  if (data.rrRatio != null) w.rrRatio = data.rrRatio
  if (data.leverage != null) w.leverage = data.leverage
  if (data.atr14 != null) w.atr14 = data.atr14
  if (data.spread != null) w.spread = data.spread
  if (data.emotion) w.emotion = data.emotion
  if (data.mistakes?.length) w.mistakes = data.mistakes
  if (data.tags?.length) w.tags = data.tags
  if (data.checklistScore != null) w.checklistScore = data.checklistScore
  if (data.setupGrade) w.setupGrade = data.setupGrade
  if (data.notes) w.notes = data.notes
  return w
}

/** Update payload → write data, same rules as `updateTrade` in server/notion/trades.ts. */
export function updateTradeData(data: UpdateTrade): TradeWriteData {
  const w: TradeWriteData = {}
  if (data.exitPrice != null) w.exitPrice = data.exitPrice
  if (data.pnl != null) w.pnl = data.pnl
  if (data.status) w.status = data.status
  if (data.closeDate) w.closeDate = data.closeDate
  if (data.lessonLearned != null) w.lessonLearned = data.lessonLearned
  if (data.mistakes) w.mistakes = data.mistakes
  if (data.notes) w.notes = data.notes
  return w
}

/** Close payload → write data; `now` is the final-close timestamp (ISO), as the server did. */
export function closeTradeData(data: CloseTradeRequest, now: string): TradeWriteData {
  const w: TradeWriteData = { partialCloses: data.partialCloses }
  if (data.isFinalClose) {
    w.status = 'Closed'
    w.pnl = data.pnl
    w.exitPrice = data.exitPrice
    w.closeDate = now
  } else {
    w.status = 'Partial'
  }
  return w
}

/** Trade built from what was sent, for when the write succeeded but the re-read failed. */
export function optimisticTrade(id: string, w: TradeWriteData): Trade {
  const base: Trade = {
    id, name: '', direction: 'Long', entryPrice: 0, exitPrice: null, sl: null, tp: null, size: 0,
    pnl: null, riskPercent: null, riskAmount: null, rrRatio: null, leverage: null, atr14: null,
    spread: null, status: 'Open', setupType: null, setupGrade: null, timeframe: '1h', emotion: null,
    mistakes: [], preTradeNote: null, lessonLearned: null, notes: null, checklistScore: null,
    tags: [], openDate: null, closeDate: null, accountId: null, instrumentId: null, partialCloses: [],
  }
  const defined = Object.fromEntries(Object.entries(w).filter(([, v]) => v !== undefined))
  return { ...base, ...defined } as Trade
}
