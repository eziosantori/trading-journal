/**
 * Trades <-> Notion connector formats (see docs/artifact-port/SPIKE.md).
 * Mirrors `mapPage` in server/notion/trades.ts: same defaults, same null handling.
 * Pure functions, no I/O; Notion values are data, never markup.
 */
import type { Trade, PartialClose, SetupType, SetupGrade, Timeframe, Emotion, Mistake, TradeStatus, TradeDirection } from '../schema'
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

function parsePartialCloses(raw: string | null): PartialClose[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as PartialClose[]) : []
  } catch {
    return []
  }
}

/** Common mapping; `text` is the format-specific text decoder, `id` comes from the caller. */
function mapProps(id: string, p: Raw, text: TextFn): Trade {
  const num = (k: string) => numberOrNull(p[k])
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
    partialCloses: parsePartialCloses(text(p.PartialCloses)),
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

  // TODO: verify text round-trip escaping on write (markdown escapes, PartialCloses JSON)
  set('PreTradeNote', data.preTradeNote)
  set('LessonLearned', data.lessonLearned)
  set('Notes', data.notes)
  if (data.partialCloses !== undefined) out.PartialCloses = JSON.stringify(data.partialCloses)

  // TODO: verify multi-select write format (best guess: JSON-string array)
  if (data.mistakes !== undefined) out.Mistakes = JSON.stringify(data.mistakes)
  if (data.tags !== undefined) out.Tags = JSON.stringify(data.tags)

  if (data.openDate !== undefined) Object.assign(out, dateProperties('OpenDate', data.openDate))
  if (data.closeDate !== undefined) Object.assign(out, dateProperties('CloseDate', data.closeDate))

  if (data.accountId !== undefined) out.JournalId = data.accountId ? [pageUrl(data.accountId)] : []
  if (data.instrumentId !== undefined) out.InstrumentId = data.instrumentId ? [pageUrl(data.instrumentId)] : []

  return out
}
