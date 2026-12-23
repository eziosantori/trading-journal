import { describe, it, expect } from 'vitest'
import { prepareClose, remainingSize, tradeChanged } from './closeTrade'
import type { Trade } from './schema'

const base = {
  id: 'a'.repeat(32), name: 'T', direction: 'Long', entryPrice: 1, size: 1, status: 'Open', partialCloses: [],
} as unknown as Trade
const part = { date: '2026-01-05T10:00:00.000Z', size: 0.4, exitPrice: 1.1, pnl: 40 }
const pnl = (size: number, exit: number) => (exit - 1) * size * 100

describe('prepareClose', () => {
  it('builds the request from the re-read trade when nothing changed', () => {
    const fresh = { ...base, status: 'Partial', partialCloses: [part] } as Trade
    const r = prepareClose(fresh, fresh, { exitPrice: 1.2, size: 0.6 }, pnl, new Date('2026-01-06T00:00:00Z'))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.request.isFinalClose).toBe(true)
      expect(r.request.partialCloses).toHaveLength(2)
      expect(r.request.pnl).toBeCloseTo(40 + 12, 6)
    }
  })

  it('refuses when the re-read history differs from what the user saw', () => {
    const seen = base
    const fresh = { ...base, status: 'Partial', partialCloses: [part] } as Trade // someone closed 0.4 meanwhile
    const r = prepareClose(seen, fresh, { exitPrice: 1.2, size: 1 }, pnl)
    expect(r).toMatchObject({ ok: false, reason: 'changed' })
  })

  it('never builds on an unreadable history, nor on a closed trade', () => {
    expect(prepareClose(base, { ...base, partialClosesInvalid: true } as Trade, { exitPrice: 1, size: 1 }, pnl)).toMatchObject({ ok: false, reason: 'invalid_history' })
    expect(prepareClose(base, { ...base, status: 'Closed' } as Trade, { exitPrice: 1, size: 1 }, pnl)).toMatchObject({ ok: false, reason: 'already_closed' })
  })

  it('refuses a size above the remaining one', () => {
    expect(prepareClose(base, base, { exitPrice: 1.1, size: 2 }, pnl)).toMatchObject({ ok: false, reason: 'too_large' })
  })

  it('helpers', () => {
    expect(remainingSize({ size: 1, partialCloses: [part] })).toBe(0.6)
    expect(tradeChanged(base, { ...base })).toBe(false)
    expect(tradeChanged(base, { ...base, size: 2 })).toBe(true)
  })
})
