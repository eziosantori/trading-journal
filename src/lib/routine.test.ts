import { describe, it, expect } from 'vitest'
import {
  tradeGuardStatus,
  wouldExceedDailyLimit,
  isRoutineComplete,
  computeStreak,
  isRoutineDateStale,
  DAILY_TRADE_LIMIT,
} from './routine'
import type { DailyRoutine } from './schema'

function routine(date: string, morning: boolean, evening: boolean): DailyRoutine {
  return {
    id: date,
    date,
    morningReviewDone: morning,
    morningReviewTime: null,
    eveningJournalDone: evening,
    checklistCompleted: null,
    checklistTotal: null,
    tradesCount: null,
    ruleViolations: null,
    dailyNote: null,
    eveningNote: null,
    emotionAvg: null,
    marketBias: null,
    marketScenarioA: null,
    marketScenarioB: null,
    marketScenarioC: null,
  }
}

describe('tradeGuardStatus', () => {
  it('is ok well below the limit', () => {
    expect(tradeGuardStatus(0)).toBe('ok')
    expect(tradeGuardStatus(1)).toBe('ok')
  })

  it('warns on the trade right before the limit', () => {
    expect(tradeGuardStatus(DAILY_TRADE_LIMIT - 1)).toBe('warning')
  })

  it('is exceeded at and above the limit', () => {
    expect(tradeGuardStatus(DAILY_TRADE_LIMIT)).toBe('exceeded')
    expect(tradeGuardStatus(DAILY_TRADE_LIMIT + 2)).toBe('exceeded')
  })

  it('respects a custom limit', () => {
    expect(tradeGuardStatus(1, 2)).toBe('warning')
    expect(tradeGuardStatus(2, 2)).toBe('exceeded')
  })
})

describe('wouldExceedDailyLimit', () => {
  it('is false below the limit', () => {
    expect(wouldExceedDailyLimit(DAILY_TRADE_LIMIT - 1)).toBe(false)
  })
  it('is true at the limit (next trade breaks it)', () => {
    expect(wouldExceedDailyLimit(DAILY_TRADE_LIMIT)).toBe(true)
  })
})

describe('isRoutineComplete', () => {
  it('requires both morning and evening', () => {
    expect(isRoutineComplete(routine('2026-06-08', true, true))).toBe(true)
    expect(isRoutineComplete(routine('2026-06-08', true, false))).toBe(false)
    expect(isRoutineComplete(routine('2026-06-08', false, true))).toBe(false)
  })
})

describe('computeStreak', () => {
  const today = '2026-06-08'

  it('returns 0 with no routines', () => {
    expect(computeStreak([], today)).toBe(0)
  })

  it('counts consecutive complete days ending today', () => {
    const routines = [
      routine('2026-06-06', true, true),
      routine('2026-06-07', true, true),
      routine('2026-06-08', true, true),
    ]
    expect(computeStreak(routines, today)).toBe(3)
  })

  it('does not reset when today is still in progress', () => {
    const routines = [
      routine('2026-06-06', true, true),
      routine('2026-06-07', true, true),
      routine('2026-06-08', true, false), // today not complete yet
    ]
    expect(computeStreak(routines, today)).toBe(2)
  })

  it('breaks the streak on a missed day', () => {
    const routines = [
      routine('2026-06-05', true, true),
      // 2026-06-06 missing
      routine('2026-06-07', true, true),
      routine('2026-06-08', true, true),
    ]
    expect(computeStreak(routines, today)).toBe(2)
  })

  it('is 0 when neither today nor yesterday is complete', () => {
    const routines = [routine('2026-06-05', true, true)]
    expect(computeStreak(routines, today)).toBe(0)
  })
})

describe('isRoutineDateStale', () => {
  it('is stale when the read date is not the current local day', () => {
    expect(isRoutineDateStale('2030-03-14', '2030-03-15')).toBe(true)
    expect(isRoutineDateStale('2030-03-15', '2030-03-15')).toBe(false)
    expect(isRoutineDateStale(undefined, '2030-03-15')).toBe(false)
  })
})
