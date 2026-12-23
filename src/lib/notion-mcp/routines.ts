/**
 * Daily Routines and Rules via the Notion connector formats (see
 * docs/artifact-port/SPIKE.md). Pure functions, no I/O. Parsers return exactly what
 * the REST mappers in server/notion/routines.ts and server/routes/rules.ts return.
 * Schema checked against docs/NOTION-SCHEMA.md only (live schema not read).
 */
import type { DailyRoutine, UpdateRoutine, Emotion, MarketBias } from '../schema'
import {
  type Raw, idFromUrl, rowText, fetchText, bool, numberOrNull, stringOrNull,
  dateStart, dateProperties, extractProperties, extractPageId,
} from './shared'

/** Shape returned by GET /api/rules (no schema.ts type exists for it). */
export interface Rule {
  id: string
  name: string
  ruleNumber: number | null
  ruleText: string | null
  reason: string | null
  isActive: boolean
}

type TextFn = (v: unknown) => string | null

/** Date of a fetch-mode row: expanded key, or a plain string value as fallback. */
function fetchDate(props: Raw, name: string): string | null {
  return dateStart(props, name) ?? stringOrNull(props[name])
}

function mapRoutine(id: string, p: Raw, text: TextFn, date: string | null): DailyRoutine {
  return {
    id,
    date: date ?? text(p.Name) ?? '',
    morningReviewDone: bool(p.MorningReviewDone),
    morningReviewTime: text(p.MorningReviewTime),
    eveningJournalDone: bool(p.EveningJournalDone),
    checklistCompleted: numberOrNull(p.ChecklistCompleted),
    checklistTotal: numberOrNull(p.ChecklistTotal),
    tradesCount: numberOrNull(p.TradesCount),
    ruleViolations: numberOrNull(p.RuleViolations),
    dailyNote: text(p.DailyNote),
    eveningNote: text(p.EveningNote),
    emotionAvg: stringOrNull(p.EmotionAvg) as Emotion | null,
    marketBias: stringOrNull(p.MarketBias) as MarketBias | null,
    marketScenarioA: text(p.MarketScenarioA),
    marketScenarioB: text(p.MarketScenarioB),
    marketScenarioC: text(p.MarketScenarioC),
  }
}

function mapRule(id: string, p: Raw, text: TextFn): Rule {
  return {
    id,
    name: text(p.Name) ?? '',
    ruleNumber: numberOrNull(p.RuleNumber),
    ruleText: text(p.RuleText),
    reason: text(p.Reason),
    isActive: bool(p.IsActive),
  }
}

/** Rows-mode row (notion-query-data-sources) → DailyRoutine. */
export function parseRoutineRow(row: Raw): DailyRoutine {
  return mapRoutine(idFromUrl(row.url) ?? '', row, rowText, dateStart(row, 'Date'))
}

/** notion-fetch result → DailyRoutine. */
export function parseRoutinePage(fetchResult: unknown): DailyRoutine {
  const p = extractProperties(fetchResult)
  return mapRoutine(extractPageId(fetchResult) ?? '', p, fetchText, fetchDate(p, 'Date'))
}

/** Rows-mode row → Rule. */
export function parseRuleRow(row: Raw): Rule {
  return mapRule(idFromUrl(row.url) ?? '', row, rowText)
}

/** notion-fetch result → Rule. */
export function parseRulePage(fetchResult: unknown): Rule {
  const p = extractProperties(fetchResult)
  return mapRule(extractPageId(fetchResult) ?? '', p, fetchText)
}

// TODO: verify checkbox write format ("__YES__"/"__NO__" vs true/false) on first real write.
const checkboxValue = (v: boolean) => (v ? '__YES__' : '__NO__')

/**
 * Write properties for notion-create-pages / notion-update-page. Only defined fields are
 * emitted (partial update). `Name` and `Date` come from `data.date` unless `opts.existing`.
 * Text is sent as plain strings (verified live in T8 on trades; routine create/update NOT tried live).
 */
export function toRoutineProperties(data: UpdateRoutine, opts: { existing?: boolean } = {}): Raw {
  // Name/Date only on create: an existing page keeps its own.
  const props: Raw = opts.existing ? {} : { Name: data.date, ...dateProperties('Date', data.date) }
  if (data.morningReviewDone != null) props.MorningReviewDone = checkboxValue(data.morningReviewDone)
  if (data.eveningJournalDone != null) props.EveningJournalDone = checkboxValue(data.eveningJournalDone)
  if (data.dailyNote != null) props.DailyNote = data.dailyNote
  if (data.eveningNote != null) props.EveningNote = data.eveningNote
  if (data.emotionAvg != null) props.EmotionAvg = data.emotionAvg
  if (data.marketBias != null) props.MarketBias = data.marketBias
  if (data.marketScenarioA != null) props.MarketScenarioA = data.marketScenarioA
  if (data.marketScenarioB != null) props.MarketScenarioB = data.marketScenarioB
  if (data.marketScenarioC != null) props.MarketScenarioC = data.marketScenarioC
  return props
}

/** Write properties for a Rule (no REST writer exists; mirrors docs/NOTION-SCHEMA.md). */
export function toRuleProperties(data: Omit<Rule, 'id'>): Raw {
  const props: Raw = {
    Name: data.name,
    RuleNumber: data.ruleNumber,
    IsActive: checkboxValue(data.isActive),
  }
  if (data.ruleText != null) props.RuleText = data.ruleText
  if (data.reason != null) props.Reason = data.reason
  return props
}
