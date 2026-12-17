import { describe, it, expect } from 'vitest'
import { parseInstrumentRow, parseInstrumentPage, toInstrumentProperties } from './instruments'

const ID = 'aaaaaaaabbbbccccddddeeeeeeeeeeee'
const JID = '11111111222233334444555555555555'

describe('parseInstrumentRow', () => {
  it('maps a full row', () => {
    const i = parseInstrumentRow({
      url: `https://www.notion.so/Demo-${ID}`,
      Name: 'Demo \\[Index\\]',
      Symbol: 'DMO\\.X',
      Type: 'forex',
      Leverage: 20,
      MarketOpen: '09:00',
      MarketClose: '17:30',
      Currency: 'EUR',
      Active: '__YES__',
      PipValue: 10,
      ContractSize: 100,
      TickSize: 0.5,
      ATR14: 12.5,
      JournalId: JSON.stringify([`https://app.notion.com/p/${JID}`]),
    })
    expect(i).toEqual({
      id: ID,
      name: 'Demo [Index]',
      symbol: 'DMO.X',
      type: 'forex',
      leverage: 20,
      marketOpen: '09:00',
      marketClose: '17:30',
      currency: 'EUR',
      active: true,
      pipValue: 10,
      contractSize: 100,
      tickSize: 0.5,
      atr14: 12.5,
      atrUpdatedAt: null,
      journalId: JID,
    })
  })

  it('applies defaults for an empty row', () => {
    expect(parseInstrumentRow({ url: `https://app.notion.com/p/${ID}` })).toEqual({
      id: ID,
      name: '',
      symbol: '',
      type: 'index',
      leverage: 1,
      marketOpen: null,
      marketClose: null,
      currency: null,
      active: false,
      pipValue: 1,
      contractSize: 1,
      tickSize: 0.01,
      atr14: null,
      atrUpdatedAt: null,
      journalId: null,
    })
  })

  it('reads an expanded ATRUpdatedAt date if present', () => {
    const i = parseInstrumentRow({ url: ID, 'date:ATRUpdatedAt:start': '2026-01-02' })
    expect(i.atrUpdatedAt).toBe('2026-01-02')
  })
})

describe('parseInstrumentPage', () => {
  it('maps a fetch result', () => {
    const props = {
      Name: 'Demo',
      Symbol: 'DMO',
      Type: 'crypto',
      Leverage: 2,
      MarketOpen: 'a<br />b',
      Active: '__NO__',
      JournalId: [`https://app.notion.com/p/${JID}`],
    }
    const text = `<page url="https://app.notion.com/p/${ID}">\n<properties>\n${JSON.stringify(props)}\n</properties>\n</page>`
    const i = parseInstrumentPage({ text })
    expect(i.id).toBe(ID)
    expect(i.name).toBe('Demo')
    expect(i.type).toBe('crypto')
    expect(i.marketOpen).toBe('a\nb')
    expect(i.active).toBe(false)
    expect(i.journalId).toBe(JID)
    expect(i.tickSize).toBe(0.01)
  })

  it('throws without properties', () => {
    expect(() => parseInstrumentPage('nope')).toThrow()
  })
})

describe('toInstrumentProperties', () => {
  it('serializes provided fields only', () => {
    expect(toInstrumentProperties({ leverage: 5, active: false })).toEqual({
      Leverage: 5,
      Active: '__NO__',
    })
  })

  it('serializes a full create payload', () => {
    expect(
      toInstrumentProperties({
        name: 'Demo',
        symbol: 'DMO',
        type: 'index',
        currency: 'USD',
        pipValue: 1,
        contractSize: 2,
        tickSize: 0.1,
        marketOpen: '09:00',
        marketClose: '17:00',
        active: true,
        journalId: JID,
      }),
    ).toEqual({
      Name: 'Demo',
      Symbol: 'DMO',
      Type: 'index',
      Currency: 'USD',
      PipValue: 1,
      ContractSize: 2,
      TickSize: 0.1,
      MarketOpen: '09:00',
      MarketClose: '17:00',
      Active: '__YES__',
      JournalId: [`https://app.notion.com/p/${JID}`],
    })
  })
})
