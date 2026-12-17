import { describe, it, expect } from 'vitest'
import {
  parseRoutineRow, parseRoutinePage, toRoutineProperties,
  parseRuleRow, parseRulePage, toRuleProperties,
} from './routines'

const ID = '0123456789abcdef0123456789abcdef'
const URL = `https://app.notion.com/p/${ID}`

const fetchOf = (props: object) =>
  ({ text: `<page url="${URL}">\n<properties>\n${JSON.stringify(props)}\n</properties>\n</page>` })

describe('routine parsing', () => {
  it('parses a full row', () => {
    const r = parseRoutineRow({
      url: URL, Name: '2031-02-03', 'date:Date:start': '2031-02-03',
      MorningReviewDone: '__YES__', MorningReviewTime: '07:15', EveningJournalDone: '__NO__',
      ChecklistCompleted: 3, ChecklistTotal: 5, TradesCount: 1, RuleViolations: 0,
      DailyNote: 'Calm \\[ok\\]', EmotionAvg: 'Calm', MarketBias: 'Bullish',
      MarketScenarioA: '<b>a</b>',
    })
    expect(r).toEqual({
      id: ID, date: '2031-02-03', morningReviewDone: true, morningReviewTime: '07:15',
      eveningJournalDone: false, checklistCompleted: 3, checklistTotal: 5, tradesCount: 1,
      ruleViolations: 0, dailyNote: 'Calm [ok]', eveningNote: null, emotionAvg: 'Calm',
      marketBias: 'Bullish', marketScenarioA: '<b>a</b>', marketScenarioB: null, marketScenarioC: null,
    })
  })
  it('falls back to title for date and applies defaults', () => {
    const r = parseRoutineRow({ url: URL, Name: '2031-02-04' })
    expect(r.date).toBe('2031-02-04')
    expect(r.morningReviewDone).toBe(false)
    expect(r.checklistTotal).toBeNull()
    expect(r.emotionAvg).toBeNull()
    expect(parseRoutineRow({}).id).toBe('')
    expect(parseRoutineRow({}).date).toBe('')
  })
  it('parses a fetch page', () => {
    const r = parseRoutinePage(fetchOf({
      Name: '2031-02-05', 'date:Date:start': '2031-02-05', MorningReviewDone: '__YES__',
      TradesCount: 2, EveningNote: 'line1<br />line2', MarketBias: 'Bearish',
    }))
    expect(r.id).toBe(ID)
    expect(r.date).toBe('2031-02-05')
    expect(r.morningReviewDone).toBe(true)
    expect(r.tradesCount).toBe(2)
    expect(r.eveningNote).toBe('line1\nline2')
    expect(r.marketBias).toBe('Bearish')
    expect(r.dailyNote).toBeNull()
  })
  it('throws on a fetch result without properties', () => {
    expect(() => parseRoutinePage('nothing')).toThrow()
  })
})

describe('toRoutineProperties', () => {
  it('writes date keys and only defined fields', () => {
    expect(toRoutineProperties({ date: '2031-02-03', morningReviewDone: true, dailyNote: 'x', marketBias: 'Neutral' })).toEqual({
      Name: '2031-02-03', 'date:Date:start': '2031-02-03', 'date:Date:is_datetime': 0,
      MorningReviewDone: '__YES__', DailyNote: 'x', MarketBias: 'Neutral',
    })
  })
  it('writes false checkbox', () => {
    expect(toRoutineProperties({ date: '2031-02-03', eveningJournalDone: false }).EveningJournalDone).toBe('__NO__')
  })
})

describe('rules', () => {
  const rule = { id: ID, name: '1 — Max 3', ruleNumber: 1, ruleText: 'Max 3 trades', reason: null, isActive: true }
  it('parses a row', () => {
    expect(parseRuleRow({
      url: URL, Name: '1 \\— Max 3'.replace('\\—', '—'), RuleNumber: 1, RuleText: 'Max 3 trades', IsActive: '__YES__',
    })).toEqual(rule)
  })
  it('row defaults', () => {
    expect(parseRuleRow({ url: URL })).toEqual({
      id: ID, name: '', ruleNumber: null, ruleText: null, reason: null, isActive: false,
    })
  })
  it('parses a fetch page', () => {
    expect(parseRulePage(fetchOf({
      Name: '1 — Max 3', RuleNumber: 1, RuleText: 'Max 3 trades', IsActive: '__YES__',
    }))).toEqual(rule)
  })
  it('writes properties', () => {
    expect(toRuleProperties({ name: 'n', ruleNumber: 2, ruleText: 't', reason: null, isActive: false })).toEqual({
      Name: 'n', RuleNumber: 2, IsActive: '__NO__', RuleText: 't',
    })
  })
})
