/**
 * Instruments: parsers/serializers for the Notion connector formats
 * (see docs/artifact-port/SPIKE.md). Mirrors `mapPage` in server/notion/instruments.ts.
 *
 * NOTE: in the live schema `ATRUpdatedAt` is a *number* property, not a date, so the
 * REST `mapPage` always yielded null for it. We keep that behaviour unless the
 * connector actually exposes a date (`date:ATRUpdatedAt:start`). It is never written.
 */
import type { Instrument } from '../schema'
import {
  type Raw,
  rowText,
  fetchText,
  bool,
  numberOrNull,
  stringOrNull,
  dateStart,
  firstRelationId,
  idFromUrl,
  extractProperties,
  extractPageId,
  pageUrl,
  dateProperties,
} from './shared'

const TYPES: readonly Instrument['type'][] = ['index', 'forex', 'commodity', 'stock', 'crypto']

function build(
  id: string,
  p: Raw,
  text: (v: unknown) => string | null,
  atrUpdatedAt: string | null,
): Instrument {
  return {
    id,
    name: text(p.Name) ?? '',
    symbol: text(p.Symbol) ?? '',
    type: (stringOrNull(p.Type) ?? 'index') as Instrument['type'],
    leverage: numberOrNull(p.Leverage) ?? 1,
    marketOpen: text(p.MarketOpen),
    marketClose: text(p.MarketClose),
    currency: stringOrNull(p.Currency),
    active: bool(p.Active),
    pipValue: numberOrNull(p.PipValue) ?? 1,
    contractSize: numberOrNull(p.ContractSize) ?? 1,
    tickSize: numberOrNull(p.TickSize) ?? 0.01,
    atr14: numberOrNull(p.ATR14),
    atrUpdatedAt,
    journalId: firstRelationId(p.JournalId),
  }
}

/** Rows-mode (notion-query-data-sources) row → Instrument. */
export function parseInstrumentRow(row: Raw): Instrument {
  return build(idFromUrl(row.url) ?? '', row, rowText, dateStart(row, 'ATRUpdatedAt'))
}

/** notion-fetch result of an Instrument page → Instrument. */
export function parseInstrumentPage(fetchResult: unknown): Instrument {
  const props = extractProperties(fetchResult)
  const id = extractPageId(fetchResult) ?? idFromUrl(props.url) ?? ''
  return build(id, props, fetchText, dateStart(props, 'ATRUpdatedAt'))
}

export interface InstrumentWriteData {
  name?: string
  symbol?: string
  type?: string
  leverage?: number
  pipValue?: number
  contractSize?: number
  tickSize?: number
  currency?: string
  marketOpen?: string
  marketClose?: string
  active?: boolean
  journalId?: string
  /** Not written by the REST version either; ATRUpdatedAt is a number column. */
  atrUpdatedAt?: string | null
}

/**
 * Properties for notion-create-pages / notion-update-page. Only provided fields are
 * emitted (like the REST create/update). Notion text is written as-is.
 * TODO: verify text escaping round-trip (markdown chars in Name/Symbol).
 */
export function toInstrumentProperties(data: InstrumentWriteData): Raw {
  const out: Raw = {}
  if (data.name !== undefined) out.Name = data.name
  if (data.symbol !== undefined) out.Symbol = data.symbol
  if (data.type) out.Type = data.type
  if (data.leverage != null) out.Leverage = data.leverage
  if (data.pipValue != null) out.PipValue = data.pipValue
  if (data.contractSize != null) out.ContractSize = data.contractSize
  if (data.tickSize != null) out.TickSize = data.tickSize
  if (data.currency) out.Currency = data.currency
  if (data.marketOpen) out.MarketOpen = data.marketOpen
  if (data.marketClose) out.MarketClose = data.marketClose
  // TODO: verify checkbox write format (`__YES__`/`__NO__` is a guess)
  if (data.active != null) out.Active = data.active ? '__YES__' : '__NO__'
  if (data.journalId) out.JournalId = [pageUrl(data.journalId)]
  if (data.atrUpdatedAt !== undefined && data.atrUpdatedAt !== null) {
    Object.assign(out, dateProperties('ATRUpdatedAt', data.atrUpdatedAt))
  }
  return out
}

export { TYPES as INSTRUMENT_TYPES }
