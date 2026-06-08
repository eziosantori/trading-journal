import { Hono } from 'hono'
import { listInstruments, getInstrument, createInstrument } from '../notion/instruments'

const instruments = new Hono()

instruments.get('/', async (c) => {
  const activeOnly = c.req.query('activeOnly') !== 'false'
  const journalId = c.req.query('journalId') ?? undefined
  const data = await listInstruments(activeOnly, journalId)
  return c.json(data)
})

instruments.post('/', async (c) => {
  const body = await c.req.json()
  const instrument = await createInstrument(body)
  return c.json(instrument, 201)
})

instruments.get('/:id', async (c) => {
  const instrument = await getInstrument(c.req.param('id'))
  return c.json(instrument)
})

export default instruments
