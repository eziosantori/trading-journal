import { describe, it, expect } from 'vitest'
import { tradesToCsv, csvFileName } from './csv'
import { TradeSchema, type Trade } from './schema'

const trade = (over: Partial<Trade> = {}): Trade =>
  TradeSchema.parse({
    id: 'x', name: 'TST 260101-0900', direction: 'Long', entryPrice: 100, exitPrice: 101, sl: null, tp: null,
    size: 1, pnl: -12.5, riskPercent: 0.5, riskAmount: null, rrRatio: 2, leverage: null, atr14: null,
    spread: null, status: 'Closed', setupType: 'Breakout', setupGrade: null, timeframe: '1h', emotion: null,
    mistakes: ['FOMO', 'Overtrading'], preTradeNote: null, lessonLearned: null, notes: null,
    checklistScore: null, tags: [], openDate: '2026-01-01T09:00:00.000Z', closeDate: null,
    accountId: null, instrumentId: null, partialCloses: [], ...over,
  })

describe('tradesToCsv', () => {
  it('local output: every cell quoted verbatim, header first', () => {
    const lines = tradesToCsv([trade()]).split('\n')
    expect(lines[0]).toBe('"Date","Name","Direction","Setup","Status","Entry","Exit","SL","TP","Size","P&L","Risk%","R:R","Checklist","Mistakes"')
    expect(lines[1]).toBe('"2026-01-01","TST 260101-0900","Long","Breakout","Closed","100","101","","","1","-12.5","0.5","2","","FOMO | Overtrading"')
  })

  it('safe mode leaves ordinary rows and negative numbers identical', () => {
    expect(tradesToCsv([trade()], { safe: true })).toBe(tradesToCsv([trade()]))
  })

  it('safe mode neutralises formula-like text and doubles quotes', () => {
    const csv = tradesToCsv([trade({ name: '=SUM(A1)', setupType: null, status: 'Open', mistakes: [] })], { safe: true })
    expect(csv.split('\n')[1]).toContain(`"'=SUM(A1)"`)
    for (const lead of ['+', '-', '@']) {
      expect(tradesToCsv([trade({ name: `${lead}x` })], { safe: true })).toContain(`"'${lead}x"`)
    }
    expect(tradesToCsv([trade({ name: 'say "hi"' })], { safe: true })).toContain('"say ""hi"""')
  })

  it('local mode stays unchanged for formula-like text', () => {
    expect(tradesToCsv([trade({ name: '=A1' })])).toContain('"=A1"')
  })

  it('file name uses the UTC date', () => {
    expect(csvFileName(new Date('2026-03-05T23:30:00Z'))).toBe('trades-2026-03-05.csv')
  })
})
