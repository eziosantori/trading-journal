import { describe, it, expect } from 'vitest'
import { parseTradeRow, parseTradePage, toTradeProperties } from './trades'

const ID = 'aaaaaaaabbbbccccddddeeeeeeeeeeee'
const ACC = '11111111222233334444555555555555'
const INS = '99999999888877776666555555555555'
const url = (id: string) => `https://app.notion.com/p/${id}`
const partials = [{ exitPrice: 1.1, size: 0.5, pnl: 12.5, date: '2026-01-02T10:00:00.000Z' }]

describe('parseTradeRow', () => {
  it('maps a full row', () => {
    const t = parseTradeRow({
      url: url(ID),
      Name: 'TEST 260102\\-1000',
      Direction: 'Short',
      EntryPrice: 1.2,
      ExitPrice: 1.1,
      SL: 1.3,
      Size: 2,
      PnL: 50,
      Status: 'Closed',
      Strategy: 'Breakout',
      Timeframe: '4h',
      Mistakes: '["FOMO"]',
      Tags: '["a","b"]',
      PreTradeNote: 'note \\[x\\]',
      PartialCloses: JSON.stringify(partials).replace(/[[\]{}]/g, '\\$&'),
      'date:OpenDate:start': '2026-01-02T09:00:00.000Z',
      JournalId: JSON.stringify([url(ACC)]),
      InstrumentId: JSON.stringify([url(INS)]),
    })
    expect(t).toMatchObject({
      id: ID, name: 'TEST 260102-1000', direction: 'Short', entryPrice: 1.2, exitPrice: 1.1,
      sl: 1.3, tp: null, size: 2, status: 'Closed', setupType: 'Breakout', timeframe: '4h',
      mistakes: ['FOMO'], tags: ['a', 'b'], preTradeNote: 'note [x]',
      openDate: '2026-01-02T09:00:00.000Z', closeDate: null, accountId: ACC, instrumentId: INS,
      partialCloses: partials,
    })
  })

  it('applies defaults for an empty row', () => {
    const t = parseTradeRow({ url: url(ID) })
    expect(t).toMatchObject({
      name: '', direction: 'Long', entryPrice: 0, size: 0, status: 'Open', timeframe: '1h',
      exitPrice: null, setupType: null, emotion: null, mistakes: [], tags: [], partialCloses: [],
      preTradeNote: null, accountId: null, instrumentId: null, openDate: null,
    })
  })

  it('tolerates invalid PartialCloses and throws without url', () => {
    expect(parseTradeRow({ url: url(ID), PartialCloses: 'not json' }).partialCloses).toEqual([])
    expect(parseTradeRow({ url: url(ID), PartialCloses: '{"a":1}' }).partialCloses).toEqual([])
    expect(parseTradeRow({ url: url(ID) }).partialClosesInvalid).toBeUndefined()
    expect(parseTradeRow({ url: url(ID), PartialCloses: '  ' }).partialClosesInvalid).toBeUndefined()
  })

  it('flags a non-empty but invalid PartialCloses (closing must be blocked)', () => {
    for (const bad of ['not json', '{"a":1}', '[{"size":"x"}]', '[1,2]']) {
      const t = parseTradeRow({ url: url(ID), PartialCloses: bad })
      expect(t.partialClosesInvalid).toBe(true)
      expect(t.partialCloses).toEqual([])
    }
    expect(() => parseTradeRow({})).toThrow()
  })
})

describe('parseTradePage', () => {
  it('maps a fetch result', () => {
    const props = {
      Name: 'TEST x',
      Direction: 'Long',
      EntryPrice: 3,
      Status: 'Partial',
      Mistakes: ['FOMO'],
      Notes: 'line1<br />line2',
      PartialCloses: JSON.stringify(partials),
      'date:CloseDate:start': '2026-02-01',
      JournalId: [url(ACC)],
    }
    const text = `<page url="${url(ID)}">\n<properties>\n${JSON.stringify(props)}\n</properties>\n</page>`
    const t = parseTradePage({ text })
    expect(t).toMatchObject({
      id: ID, name: 'TEST x', entryPrice: 3, status: 'Partial', mistakes: ['FOMO'],
      notes: 'line1\nline2', closeDate: '2026-02-01', accountId: ACC, instrumentId: null,
      partialCloses: partials,
    })
  })

  it('throws without properties or url', () => {
    expect(() => parseTradePage({ text: `<page url="${url(ID)}"></page>` })).toThrow()
    expect(() => parseTradePage({ text: '<properties>{}</properties>' })).toThrow()
  })
})

describe('toTradeProperties', () => {
  it('builds the write format', () => {
    const p = toTradeProperties({
      direction: 'Long', entryPrice: 1.5, sl: 1.4, size: 1, status: 'Open', timeframe: '1h',
      openDate: '2026-01-02T09:00:00.000Z', closeDate: '2026-01-03',
      accountId: ACC, instrumentId: INS, mistakes: ['FOMO'], partialCloses: partials,
    })
    expect(p).toMatchObject({
      Direction: 'Long', EntryPrice: 1.5, SL: 1.4, Status: 'Open',
      'date:OpenDate:start': '2026-01-02T09:00:00.000Z', 'date:OpenDate:is_datetime': 1,
      'date:CloseDate:start': '2026-01-03', 'date:CloseDate:is_datetime': 0,
      JournalId: [url(ACC)], InstrumentId: [url(INS)],
      Mistakes: '["FOMO"]', PartialCloses: JSON.stringify(partials),
    })
    expect(p).not.toHaveProperty('TP')
  })

  it('clears nullable fields and omits undefined', () => {
    expect(toTradeProperties({ exitPrice: null, closeDate: null })).toEqual({
      ExitPrice: null, 'date:CloseDate:start': null,
    })
    expect(toTradeProperties({})).toEqual({})
  })
})

describe('parseTradePage with markdown-escaped text (verified live in T8)', () => {
  const special = 'a [ ] { } * _ \\ " < > & $\nnext'
  const esc = (t: string) => t.replace(/([\\[\]{}*_<$])/g, '\\$1').replace(/\n/g, '<br />')
  const closes = '[{"date":"2026-01-01","size":1,"exitPrice":2,"pnl":3}]'
  it('de-escapes notes and PartialCloses so the JSON parses', () => {
    const props = { Name: 'X', Notes: esc(special), PartialCloses: esc(closes), Mistakes: ['FOMO'], Status: 'Partial' }
    const t = parseTradePage(`<page url="https://app.notion.com/p/${'a'.repeat(32)}"><properties>${JSON.stringify(props)}</properties></page>`)
    expect(t.notes).toBe(special)
    expect(t.partialCloses).toEqual(JSON.parse(closes))
    expect(t.mistakes).toEqual(['FOMO'])
  })
})

