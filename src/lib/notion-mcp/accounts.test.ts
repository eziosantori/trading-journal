import { describe, it, expect } from 'vitest'
import { parseAccountRow, parseAccountPage, toAccountProperties } from './accounts'

const ID = '0123456789abcdef0123456789abcdef'
const URL = `https://app.notion.com/p/${ID}`

describe('parseAccountRow', () => {
  it('maps a full row', () => {
    const acc = parseAccountRow({
      url: URL,
      Name: 'Demo \\[A\\] account',
      Broker: 'BrokerX',
      Balance: 1000.5,
      StartBalance: 1000,
      Currency: 'EUR',
      Status: 'Passed',
      Category: 'Funded',
      ChallengeType: 'Two-step',
      ProfitTargetPct: 10,
      MaxDailyLossPct: 5,
      MaxOverallLossPct: 10,
      MinTradingDays: 4,
      Description: 'a\\_b',
      'date:Date:start': '2026-01-02',
    })
    expect(acc).toEqual({
      id: ID, name: 'Demo [A] account', broker: 'BrokerX', balance: 1000.5, startBalance: 1000,
      currency: 'EUR', status: 'Passed', category: 'Funded', challengeType: 'Two-step',
      profitTargetPct: 10, maxDailyLossPct: 5, maxOverallLossPct: 10, minTradingDays: 4,
      description: 'a_b', date: '2026-01-02',
    })
  })

  it('applies defaults on a sparse row', () => {
    expect(parseAccountRow({ url: URL })).toEqual({
      id: ID, name: '', broker: null, balance: 0, startBalance: null, currency: 'USD',
      status: 'Active', category: null, challengeType: null, profitTargetPct: null,
      maxDailyLossPct: null, maxOverallLossPct: null, minTradingDays: null,
      description: null, date: null,
    })
  })

  it('keeps markup-like text as plain data', () => {
    expect(parseAccountRow({ url: URL, Name: '<img src=x onerror=1>' }).name).toBe('<img src=x onerror=1>')
  })
})

describe('parseAccountPage', () => {
  const props = {
    Name: 'Demo',
    Balance: 50,
    Status: 'Closed',
    Description: 'line1<br />line2',
    'date:Date:start': '2026-03-04',
  }
  const text = `<page url="${URL}">\n<properties>\n${JSON.stringify(props)}\n</properties>\n</page>`

  it('parses fetch format', () => {
    const acc = parseAccountPage({ text })
    expect(acc.id).toBe(ID)
    expect(acc.name).toBe('Demo')
    expect(acc.balance).toBe(50)
    expect(acc.status).toBe('Closed')
    expect(acc.currency).toBe('USD')
    expect(acc.description).toBe('line1\nline2')
    expect(acc.date).toBe('2026-03-04')
    expect(acc.startBalance).toBeNull()
  })

  it('accepts raw text and throws without properties', () => {
    expect(parseAccountPage(text).id).toBe(ID)
    expect(() => parseAccountPage('nothing')).toThrow()
  })
})

describe('toAccountProperties', () => {
  it('builds write format with expanded date', () => {
    expect(toAccountProperties({
      name: 'Demo', balance: 10, startBalance: 10, status: 'Active', currency: 'USD',
      profitTargetPct: null, minTradingDays: 4, date: '2026-01-02',
    })).toEqual({
      Name: 'Demo', Balance: 10, StartBalance: 10, Status: 'Active', Currency: 'USD',
      ProfitTargetPct: null, MinTradingDays: 4,
      'date:Date:start': '2026-01-02', 'date:Date:is_datetime': 0,
    })
  })

  it('omits undefined/empty fields', () => {
    expect(toAccountProperties({ name: '', description: '' })).toEqual({})
  })

  it('flags datetime dates', () => {
    expect(toAccountProperties({ date: '2026-01-02T10:00:00Z' })['date:Date:is_datetime']).toBe(1)
  })
})
