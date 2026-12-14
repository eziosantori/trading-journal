import { Hono } from 'hono'
import { listAccounts, getAccount, createAccount, updateAccount } from '../notion/accounts'

const accounts = new Hono()

accounts.get('/', async (c) => {
  const data = await listAccounts()
  return c.json(data)
})

accounts.post('/', async (c) => {
  const body = await c.req.json()
  const account = await createAccount(body)
  return c.json(account, 201)
})

accounts.patch('/:id', async (c) => {
  const body = await c.req.json()
  const account = await updateAccount(c.req.param('id'), body)
  return c.json(account)
})

accounts.get('/:id', async (c) => {
  const account = await getAccount(c.req.param('id'))
  return c.json(account)
})

export default accounts
