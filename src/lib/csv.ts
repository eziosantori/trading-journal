/**
 * Trade CSV generation, shared by the local download and the artifact clipboard copy.
 * Pure functions; Notion values are data, never markup.
 */
import type { Trade } from './schema'

export const CSV_HEADERS = [
  'Date', 'Name', 'Direction', 'Setup', 'Status',
  'Entry', 'Exit', 'SL', 'TP', 'Size',
  'P&L', 'Risk%', 'R:R', 'Checklist', 'Mistakes',
] as const

export interface CsvOptions {
  /**
   * false (default, the local export, unchanged): every cell is `"value"` verbatim.
   * true (artifact clipboard): text cells starting with = + - @ get a leading `'` so a
   * spreadsheet does not run them as formulas, and `"` inside a cell is doubled.
   * Numbers are never touched, so negative P&L stays `-12.5`.
   */
  safe?: boolean
}

type Cell = string | number

function tradeRow(t: Trade): Cell[] {
  return [
    t.openDate ? new Date(t.openDate).toISOString().split('T')[0] : '',
    t.name, t.direction, t.setupType ?? '', t.status,
    t.entryPrice, t.exitPrice ?? '', t.sl ?? '', t.tp ?? '', t.size,
    t.pnl ?? '', t.riskPercent ?? '', t.rrRatio ?? '',
    t.checklistScore ?? '', t.mistakes.join(' | '),
  ]
}

function formatCell(v: Cell, safe: boolean): string {
  if (!safe) return `"${v}"`
  let s = String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

export function tradesToCsv(trades: Trade[], options: CsvOptions = {}): string {
  const safe = options.safe === true
  return [[...CSV_HEADERS] as Cell[], ...trades.map(tradeRow)]
    .map((row) => row.map((v) => formatCell(v, safe)).join(','))
    .join('\n')
}

/** `trades-YYYY-MM-DD.csv` (UTC date, as before). */
export function csvFileName(now: Date = new Date()): string {
  return `trades-${now.toISOString().split('T')[0]}.csv`
}
