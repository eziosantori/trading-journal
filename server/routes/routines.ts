import { Hono } from 'hono'
import { getRoutine, listRecentRoutines, upsertRoutine } from '../notion/routines'
import { listTrades } from '../notion/trades'
import { computeStreak, DAILY_TRADE_LIMIT } from '../../src/lib/routine'
import { UpdateRoutineSchema } from '../../src/lib/schema'

const routines = new Hono()

/** Today's routine + streak + today's trade count for the active account. */
routines.get('/today', async (c) => {
  const date = c.req.query('date') ?? new Date().toISOString().split('T')[0]
  const accountId = c.req.query('accountId')

  const [routine, recent, trades] = await Promise.all([
    getRoutine(date),
    listRecentRoutines(),
    accountId ? listTrades({ accountId, from: date, to: date }) : Promise.resolve([]),
  ])

  return c.json({
    date,
    routine,
    streak: computeStreak(recent, date),
    tradesToday: trades.length,
    dailyTradeLimit: DAILY_TRADE_LIMIT,
  })
})

routines.patch('/today', async (c) => {
  const body = await c.req.json()
  const parsed = UpdateRoutineSchema.parse(body)
  const routine = await upsertRoutine(parsed)
  return c.json(routine)
})

routines.get('/recent', async (c) => {
  const limit = Math.min(Number(c.req.query('limit') ?? '7'), 30)
  const items = await listRecentRoutines(limit)
  return c.json(items)
})

export default routines
