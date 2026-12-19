import { Hono } from 'hono'
import { listTrades } from '../notion/trades'
import { getAccount } from '../notion/accounts'
import { computeDashboard, localDateString } from '../../src/lib/stats'

const stats = new Hono()

stats.get('/dashboard', async (c) => {
  const accountId = c.req.query('accountId')
  if (!accountId) return c.json({ error: 'accountId is required' }, 400)

  const [account, allTrades] = await Promise.all([
    getAccount(accountId),
    listTrades({ accountId }),
  ])

  return c.json(computeDashboard(account, allTrades, localDateString()))
})

export default stats
