/**
 * Accounts (Journals database) via the Notion connector formats.
 * Mirrors `mapPage` in server/notion/accounts.ts: same domain type, defaults and null handling.
 * Values coming from Notion are data, never markup.
 */
import type { Account } from '../schema'
import {
  type Raw, idFromUrl, extractPageId, extractProperties, rowText, fetchText,
  numberOrNull, stringOrNull, dateStart, dateProperties,
} from './shared'

type TextFn = (v: unknown) => string | null

function build(id: string, props: Raw, text: TextFn, date: string | null): Account {
  return {
    id,
    name: text(props.Name) ?? '',
    broker: stringOrNull(props.Broker),
    balance: numberOrNull(props.Balance) ?? 0,
    startBalance: numberOrNull(props.StartBalance),
    currency: stringOrNull(props.Currency) ?? 'USD',
    status: (stringOrNull(props.Status) ?? 'Active') as Account['status'],
    category: stringOrNull(props.Category),
    challengeType: stringOrNull(props.ChallengeType),
    profitTargetPct: numberOrNull(props.ProfitTargetPct),
    maxDailyLossPct: numberOrNull(props.MaxDailyLossPct),
    maxOverallLossPct: numberOrNull(props.MaxOverallLossPct),
    minTradingDays: numberOrNull(props.MinTradingDays),
    description: text(props.Description),
    date,
  }
}

/** Rows mode (notion-query-data-sources): flat object, expanded dates, id from `url`. */
export function parseAccountRow(row: Raw): Account {
  return build(idFromUrl(row.url) ?? '', row, rowText, dateStart(row, 'Date'))
}

/** notion-fetch result of a single page: `<properties>` JSON, real values, `<br />` newlines. */
export function parseAccountPage(fetchResult: unknown): Account {
  const props = extractProperties(fetchResult)
  // Fetch format may expose the date either expanded or as a plain string.
  const date = dateStart(props, 'Date') ?? stringOrNull(props.Date)
  return build(extractPageId(fetchResult) ?? '', props, fetchText, date)
}

export interface AccountWriteData {
  name?: string
  broker?: string
  balance?: number
  startBalance?: number
  currency?: string
  status?: string
  category?: string
  challengeType?: string
  profitTargetPct?: number | null
  maxDailyLossPct?: number | null
  maxOverallLossPct?: number | null
  minTradingDays?: number | null
  description?: string
  date?: string
}

/**
 * Properties for notion-create-pages / notion-update-page. Same inclusion rules as the
 * current REST create/update: strings only when non-empty, numbers when defined
 * (nullable percentages/days may be sent as null to clear them).
 */
export function toAccountProperties(data: AccountWriteData): Raw {
  const out: Raw = {}
  if (data.name) out.Name = data.name
  if (data.broker) out.Broker = data.broker
  if (data.balance != null) out.Balance = data.balance
  if (data.startBalance != null) out.StartBalance = data.startBalance
  if (data.currency) out.Currency = data.currency
  if (data.status) out.Status = data.status
  if (data.category) out.Category = data.category
  if (data.challengeType) out.ChallengeType = data.challengeType
  if (data.profitTargetPct !== undefined) out.ProfitTargetPct = data.profitTargetPct
  if (data.maxDailyLossPct !== undefined) out.MaxDailyLossPct = data.maxDailyLossPct
  if (data.maxOverallLossPct !== undefined) out.MaxOverallLossPct = data.maxOverallLossPct
  if (data.minTradingDays !== undefined) out.MinTradingDays = data.minTradingDays
  // TODO: verify text round-trip escaping on write (markdown characters in Name/Description).
  if (data.description) out.Description = data.description
  if (data.date) Object.assign(out, dateProperties('Date', data.date))
  // No multi-select or relation properties on Accounts.
  // TODO: verify multi-select write format (not needed here; kept for parity with other entities).
  return out
}
