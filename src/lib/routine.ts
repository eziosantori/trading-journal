/**
 * Routine & discipline logic — pure functions, unit tested.
 * These encode the anti-overtrading guardrails (mirroring checklist rules
 * G9/G10) and the daily-routine streak calculation.
 */
import type { DailyRoutine } from './schema'

/** Max trades per day before it counts as overtrading (checklist rule G9). */
export const DAILY_TRADE_LIMIT = 3

/** Stop trading after this many consecutive losses (checklist rule G10). */
export const MAX_CONSECUTIVE_LOSSES = 2

export type GuardStatus = 'ok' | 'warning' | 'exceeded'

/**
 * Status of today's trade count against the daily limit.
 * - 'exceeded' once the count reaches the limit (the *next* trade is a violation)
 * - 'warning' on the trade right before the limit
 * - 'ok' otherwise
 */
export function tradeGuardStatus(tradesToday: number, limit = DAILY_TRADE_LIMIT): GuardStatus {
  if (tradesToday >= limit) return 'exceeded'
  if (tradesToday >= limit - 1) return 'warning'
  return 'ok'
}

/**
 * Whether logging one more trade today would break the daily limit.
 * Used by the Log Trade guardrail to force an explicit confirmation.
 */
export function wouldExceedDailyLimit(tradesToday: number, limit = DAILY_TRADE_LIMIT): boolean {
  return tradesToday >= limit
}

/** A routine day is "complete" when both morning review and evening journal are done. */
export function isRoutineComplete(r: Pick<DailyRoutine, 'morningReviewDone' | 'eveningJournalDone'>): boolean {
  return r.morningReviewDone && r.eveningJournalDone
}

/**
 * Counts consecutive complete-routine days ending at `today` (or yesterday,
 * so the streak doesn't break before the day is over).
 *
 * @param routines - routine records (any order), keyed by ISO date "YYYY-MM-DD"
 * @param today - ISO date "YYYY-MM-DD"
 */
export function computeStreak(routines: DailyRoutine[], today: string): number {
  const completeByDate = new Map<string, boolean>()
  for (const r of routines) completeByDate.set(r.date, isRoutineComplete(r))

  let streak = 0
  const cursor = new Date(today + 'T00:00:00Z')

  // If today isn't complete yet, start counting from yesterday so an
  // in-progress today doesn't reset the streak.
  if (!completeByDate.get(today)) cursor.setUTCDate(cursor.getUTCDate() - 1)

  while (true) {
    const key = cursor.toISOString().split('T')[0]
    if (completeByDate.get(key)) {
      streak++
      cursor.setUTCDate(cursor.getUTCDate() - 1)
    } else {
      break
    }
  }
  return streak
}

/**
 * The page was read for `readDate` but the local day has changed since: writing would land
 * on yesterday's routine page.
 */
export function isRoutineDateStale(readDate: string | undefined, today: string): boolean {
  return readDate !== undefined && readDate !== today
}
