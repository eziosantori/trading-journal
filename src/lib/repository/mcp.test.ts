import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createMcpRepository, resetRoutineState } from './mcp'
import { NotImplementedError, McpError, createMcpClient, type McpClient } from './mcp-client'
import { SOURCES, TOOLS } from '@/config/notion-sources'

const ID_A = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
const ID_T = '11111111111111111111111111111111'
interface Q {
  data: {
    start_cursor?: string
    data_source_url?: string
    mode?: string
    filter?: { filters: { property: string; operator: string; value: { value: unknown } }[] }
  }
}
interface W {
  page_id?: string
  command?: string
  allow_async?: boolean
  parent?: unknown
  pages: { properties: Record<string, unknown> }[]
  properties: Record<string, unknown>
}
const url = (id: string) => `https://app.notion.com/p/${id}`

const tradeRow = (n: number) => ({
  url: url(`${String(n).padStart(2, '0')}`.repeat(16)),
  Name: `T${n}`,
  'date:OpenDate:start': '2026-01-05',
})

function clientWith(
  handler: (tool: string, input: Q) => unknown,
  writeHandler: (tool: string, input: unknown) => unknown = () => ({}),
) {
  const read = vi.fn(async (tool: string, input: unknown) => handler(tool, input as Q))
  const write = vi.fn(async (tool: string, input: unknown) => writeHandler(tool, input))
  return { client: { read, write } as McpClient, read, write }
}

beforeEach(() => resetRoutineState())

describe('mcp repository', () => {
  it('paginates trades through next_cursor and filters by full relation URL', async () => {
    const { client, read } = clientWith((_t, input) =>
      input.data.start_cursor
        ? { results: [tradeRow(12)], has_more: false }
        : { results: [tradeRow(11)], has_more: true, next_cursor: 'c1' })
    const repo = createMcpRepository(client)
    const trades = await repo.getTrades({ accountId: ID_A, from: '2026-01-01', to: '2026-01-31' })
    expect(trades).toHaveLength(2)
    expect(read).toHaveBeenCalledTimes(2)
    const first = read.mock.calls[0][1] as Q
    expect(read.mock.calls[0][0]).toBe(TOOLS.query)
    expect(first.data.data_source_url).toBe(SOURCES.trades)
    expect(first.data.mode).toBe('rows')
    expect(first.data.filter!.filters[0].value.value).toBe(url(ID_A))
    expect(first.data.filter!.filters.map((f) => f.operator)).toEqual([
      'relation_contains', 'date_is_on_or_after', 'date_is_on_or_before',
    ])
    expect((read.mock.calls[1][1] as Q).data.start_cursor).toBe('c1')
  })

  it('getTrade uses notion-fetch with the page URL', async () => {
    const { client, read } = clientWith(() => `<page url="${url(ID_T)}"><properties>{"Name":"X"}</properties></page>`)
    const t = await createMcpRepository(client).getTrade(ID_T)
    expect(t.id).toBe(ID_T)
    expect(read).toHaveBeenCalledWith(TOOLS.fetch, { id: url(ID_T) })
  })

  it('instruments: active filter plus relation URL', async () => {
    const { client, read } = clientWith(() => ({ results: [] }))
    await createMcpRepository(client).getInstruments(ID_A)
    const f = (read.mock.calls[0][1] as Q).data.filter!.filters
    expect(f[0]).toMatchObject({ property: 'Active', operator: 'checkbox_is', value: { value: true } })
    expect(f[1].value.value).toBe(url(ID_A))
  })

  it('getDashboard = account fetch + trades + computeDashboard', async () => {
    const { client } = clientWith((tool) =>
      tool === TOOLS.fetch
        ? `<page url="${url(ID_A)}"><properties>{"Name":"Acc","Balance":1000}</properties></page>`
        : { results: [tradeRow(11)] })
    const d = await createMcpRepository(client).getDashboard(ID_A)
    expect(d.equityCurve.length).toBeGreaterThan(0)
    expect(d.recentTrades).toHaveLength(1)
  })

  it('today routine: same-date bounds, trades count and null routine', async () => {
    const { client, read } = clientWith((_t, input) => {
      if (input.data.data_source_url === SOURCES.trades) return { results: [tradeRow(11), tradeRow(12)] }
      return { results: [] }
    })
    const r = await createMcpRepository(client).getTodayRoutine(ID_A, '2026-01-05')
    expect(r).toMatchObject({ date: '2026-01-05', routine: null, streak: 0, tradesToday: 2 })
    const routineCall = read.mock.calls.map((c) => c[1] as Q)
      .find((i) => i.data.data_source_url === SOURCES.dailyRoutines && i.data.filter)
    expect(routineCall!.data.filter!.filters.map((f) => [f.operator, f.value.value])).toEqual([
      ['date_is_on_or_after', '2026-01-05'], ['date_is_on_or_before', '2026-01-05'],
    ])
  })

  it('today routine counts only trades of the local day, from a wider query range', async () => {
    const row = (day: string) => ({ ...tradeRow(11), 'date:OpenDate:start': day })
    const { client, read } = clientWith((_t, input) =>
      input.data.data_source_url === SOURCES.trades
        ? { results: [row('2026-01-04'), row('2026-01-05'), row('2026-01-06')] }
        : { results: [] })
    const r = await createMcpRepository(client).getTodayRoutine(ID_A, '2026-01-05')
    expect(r.tradesToday).toBe(1)
    const tradesCall = read.mock.calls.map((c) => c[1] as Q).find((i) => i.data.data_source_url === SOURCES.trades)
    expect(tradesCall!.data.filter!.filters.map((f) => f.value.value)).toEqual([url(ID_A), '2026-01-04', '2026-01-06'])
  })

  it('methods work unbound; image upload is not implemented', async () => {
    const { client } = clientWith(() => ({ results: [] }))
    const { uploadTradeImage, getAccounts } = createMcpRepository(client)
    await expect(uploadTradeImage('x', {} as File)).rejects.toBeInstanceOf(NotImplementedError)
    await expect(getAccounts()).resolves.toEqual([])
  })

  describe('writes', () => {
    const page = (props: string) => `<page url="${url(ID_T)}"><properties>${props}</properties></page>`
    const create = {
      direction: 'Long', entryPrice: 100, sl: 90, size: 1, riskPercent: 0.5, riskAmount: 50,
      status: 'Open', setupType: 'Breakout', timeframe: '1h', mistakes: ['FOMO', 'Overtrading'],
      preTradeNote: 'a [b] {c} *d* _e_ \\ "f" <g> & $h\nnext', tags: [],
      openDate: '2026-01-01T09:05:00.000Z', accountId: ID_A, instrumentId: ID_T,
    } as const

    it('createTrade: name from symbol + UTC date, data source parent, allow_async false, re-read', async () => {
      const { client, write, read } = clientWith(
        (tool) => (tool === TOOLS.fetch ? page('{"Name":"IDX 260101-0905","Size":1}') : {}),
        () => ({ pages: [{ id: ID_T, url: url(ID_T) }] }),
      )
      const t = await createMcpRepository(client).createTrade(create as never)
      const [tool, input] = write.mock.calls[0] as [string, W]
      expect(tool).toBe(TOOLS.create)
      expect(input.allow_async).toBe(false)
      expect(input.parent).toEqual({ type: 'data_source_id', data_source_id: SOURCES.trades.replace('collection://', '') })
      const props = input.pages[0].properties
      expect(props.Mistakes).toBe('["FOMO","Overtrading"]')
      expect(props['date:OpenDate:is_datetime']).toBe(1)
      expect(props.JournalId).toEqual([url(ID_A)])
      expect(props.Tags).toBeUndefined()
      expect(props.Name).toMatch(/ 260101-0905$/)
      expect(t.id).toBe(ID_T)
      expect(read).toHaveBeenCalledWith(TOOLS.fetch, { id: url(ID_T) })
    })

    it('updateTrade sends only the rule-matching fields as update_properties', async () => {
      const { client, write } = clientWith(() => page('{"Name":"x"}'))
      await createMcpRepository(client).updateTrade(ID_T, { pnl: 0, notes: '', mistakes: [] })
      const [tool, input] = write.mock.calls[0] as [string, W]
      expect(tool).toBe(TOOLS.update)
      expect(input).toMatchObject({ page_id: ID_T, command: 'update_properties', allow_async: false })
      expect(input.properties).toEqual({ PnL: 0, Mistakes: '[]' })
    })

    it('closeTrade: partial keeps Status Partial; final sets Closed + CloseDate now', async () => {
      const { client, write } = clientWith(() => page('{"Name":"x"}'))
      const repo = createMcpRepository(client)
      const pc = [{ exitPrice: 1, size: 1, pnl: 2, date: '2026-01-01', note: 'q "x" \\ []' }]
      await repo.closeTrade(ID_T, { exitPrice: 1, size: 1, pnl: 2, isFinalClose: false, partialCloses: pc as never })
      const partial = (write.mock.calls[0][1] as W).properties
      expect(partial.Status).toBe('Partial')
      expect(JSON.parse(String(partial.PartialCloses))).toEqual(pc)
      expect(partial.PnL).toBeUndefined()
      await repo.closeTrade(ID_T, { exitPrice: 1, size: 1, pnl: 2, isFinalClose: true, partialCloses: pc as never })
      const final = (write.mock.calls[1][1] as W).properties
      expect(final).toMatchObject({ Status: 'Closed', PnL: 2, ExitPrice: 1, 'date:CloseDate:is_datetime': 1 })
    })

    it('a failed re-read after a successful write is not a failed save', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const { client } = clientWith(() => { throw new Error('read failed') })
      const t = await createMcpRepository(client).updateTrade(ID_T, { pnl: 5 })
      expect(t).toMatchObject({ id: ID_T, pnl: 5 })
      warn.mockRestore()
    })

    it('a second identical create is refused while the first is in flight, even from a new repository', async () => {
      let release!: (v: unknown) => void
      const slow = clientWith(
        (tool) => (tool === TOOLS.fetch ? page('{"Name":"x"}') : {}),
        () => new Promise((r) => { release = r }),
      )
      const first = createMcpRepository(slow.client).createTrade(create as never)
      await vi.waitFor(() => expect(slow.write).toHaveBeenCalledTimes(1))
      // simulates the page being unmounted and mounted again
      const second = createMcpRepository(clientWith(() => ({})).client).createTrade(create as never)
      await expect(second).rejects.toMatchObject({ kind: 'duplicate' })
      release({ pages: [{ id: ID_T, url: url(ID_T) }] })
      await first
      // released afterwards: a new identical save is allowed again
      const again = clientWith(() => page('{"Name":"x"}'), () => ({ pages: [{ id: ID_T }] }))
      await expect(createMcpRepository(again.client).createTrade(create as never)).resolves.toBeDefined()
    })

    describe('routine saves of the same day are queued', () => {
      const day = '2026-01-05'
      const rd = (tool: string) => (tool === TOOLS.fetch ? page('{"Name":"2026-01-05"}') : { results: [] })

      it('a second save waits for the first and both land (different fields)', async () => {
        const gates: ((v: unknown) => void)[] = []
        const slow = clientWith(rd, () => new Promise((r) => { gates.push(r) }))
        const repo = createMcpRepository(slow.client)
        const first = repo.updateRoutine({ date: day, marketBias: 'Bullish' as never })
        const second = createMcpRepository(clientWith(rd).client).updateRoutine({ date: day, emotionAvg: 'Calm' as never })
        await vi.waitFor(() => expect(slow.write).toHaveBeenCalledTimes(1))
        gates[0]({ pages: [{ id: ID_T }] })
        await first
        await expect(second).resolves.toBeDefined()
      })

      it('queued saves run in order, each after the previous one ended', async () => {
        const order: string[] = []
        let release!: (v: unknown) => void
        const c = clientWith(rd, (_t, input) => {
          order.push(/"([12])"/.exec(JSON.stringify(input))?.[1] ?? 'x')
          return order.length === 1 ? new Promise((r) => { release = r }) : { pages: [{ id: ID_T }] }
        })
        const repo = createMcpRepository(c.client)
        const p1 = repo.updateRoutine({ date: day, dailyNote: '1' })
        const p2 = repo.updateRoutine({ date: day, dailyNote: '2' })
        await vi.waitFor(() => expect(order).toEqual(['1']))
        await new Promise((r) => setTimeout(r, 20))
        expect(order).toEqual(['1']) // the second has not even started
        release({ pages: [{ id: ID_T }] })
        await Promise.all([p1, p2])
        expect(order).toEqual(['1', '2'])
      })

      it('after an unknown outcome the queued saves do NOT start; a new click afterwards can', async () => {
        let n = 0
        const c = clientWith(rd, () => {
          n++
          if (n === 1) return new Promise((_r, rej) => setTimeout(() => rej(new McpError('?', 'write_unknown')), 10))
          return { pages: [{ id: ID_T }] }
        })
        const repo = createMcpRepository(c.client)
        const p1 = repo.updateRoutine({ date: day, marketBias: 'Bullish' as never })
        const p2 = repo.updateRoutine({ date: day, emotionAvg: 'Calm' as never })
        await expect(p1).rejects.toMatchObject({ kind: 'write_unknown' })
        await expect(p2).rejects.toMatchObject({ kind: 'write_unknown', message: expect.stringContaining('NON è stata salvata') })
        expect(c.write).toHaveBeenCalledTimes(1)
        await expect(repo.updateRoutine({ date: day, emotionAvg: 'Calm' as never })).resolves.toBeDefined()
        expect(c.write).toHaveBeenCalledTimes(2)
      })

      it('after a certain refusal the queue goes on', async () => {
        let n = 0
        const c = clientWith(rd, () => {
          n++
          if (n === 1) throw new McpError('no', 'refused')
          return { pages: [{ id: ID_T }] }
        })
        const repo = createMcpRepository(c.client)
        const p1 = repo.updateRoutine({ date: day, marketBias: 'Bullish' as never })
        const p2 = repo.updateRoutine({ date: day, emotionAvg: 'Calm' as never })
        await expect(p1).rejects.toMatchObject({ kind: 'refused' })
        await expect(p2).resolves.toBeDefined()
      })

      it('after a Notion validation refusal (real client mapping) the queue goes on', async () => {
        const validation = JSON.stringify({ code: 'validation_error', message: 'Invalid select value', additional_data: { tool_error_class: 'validation' } })
        let writes = 0
        const real = createMcpClient({
          retryDelayMs: 0,
          resolve: async () => ({
            callTool: async (_s: string, tool: string) => {
              if (tool === TOOLS.query) return { payload: { results: [] } }
              if (tool === TOOLS.fetch) return { payload: page('{"Name":"2026-01-05"}') }
              if (++writes === 1) throw { code: 'tool_error', message: validation }
              return { payload: { pages: [{ id: ID_T }] } }
            },
          }),
        })
        const repo = createMcpRepository(real)
        const p1 = repo.updateRoutine({ date: day, marketBias: 'Bullish' as never })
        const p2 = repo.updateRoutine({ date: day, emotionAvg: 'Calm' as never })
        await expect(p1).rejects.toMatchObject({ kind: 'refused' })
        await expect(p2).resolves.toBeDefined()
      })

      it('a page just created but not yet visible to the rows query is updated, not created twice', async () => {
        const c = clientWith(rd, () => ({ pages: [{ id: ID_T }] }))
        const repo = createMcpRepository(c.client)
        await repo.updateRoutine({ date: day, marketBias: 'Bullish' as never })
        await repo.updateRoutine({ date: day, emotionAvg: 'Calm' as never }) // query still returns no rows
        expect((c.write.mock.calls[0][0])).toBe(TOOLS.create)
        expect(c.write.mock.calls[1][0]).toBe(TOOLS.update)
        expect((c.write.mock.calls[1][1] as W).page_id).toBe(ID_T)
      })
    })

    it('a failed write propagates (no re-read)', async () => {
      const { client, read } = clientWith(() => ({}), () => { throw new Error('nope') })
      await expect(createMcpRepository(client).updateTrade(ID_T, { pnl: 5 })).rejects.toThrow('nope')
      expect(read).not.toHaveBeenCalled()
    })

    const routineRow = (done: boolean) => ({
      url: url(ID_T), Name: '2026-01-05', 'date:Date:start': '2026-01-05', MorningReviewDone: done ? '__YES__' : '__NO__',
    })

    it('routine create: Name+Date and MorningReviewTime on first morning check', async () => {
      const { client, write } = clientWith(
        (tool) => (tool === TOOLS.fetch ? page('{"Name":"2026-01-05"}') : { results: [] }),
        () => ({ pages: [{ url: url(ID_T) }] }),
      )
      await createMcpRepository(client).updateRoutine({ date: '2026-01-05', morningReviewDone: true })
      const props = (write.mock.calls[0][1] as W).pages[0].properties
      expect(props).toMatchObject({ Name: '2026-01-05', 'date:Date:start': '2026-01-05', MorningReviewDone: '__YES__' })
      expect(String(props.MorningReviewTime)).toMatch(/^\d\d:\d\d$/)
    })

    it('routine update: no Name/Date, time only on false→true', async () => {
      const mk = (done: boolean) => clientWith(
        (tool) => (tool === TOOLS.fetch ? page('{"Name":"2026-01-05"}') : { results: [routineRow(done)] }),
      )
      const a = mk(false)
      await createMcpRepository(a.client).updateRoutine({ date: '2026-01-05', morningReviewDone: true, dailyNote: 'n' })
      const pa = (a.write.mock.calls[0][1] as W)
      expect(pa.page_id).toBe(ID_T)
      expect(pa.properties.Name).toBeUndefined()
      expect(pa.properties['date:Date:start']).toBeUndefined()
      expect(pa.properties.MorningReviewTime).toBeDefined()
      const b = mk(true)
      await createMcpRepository(b.client).updateRoutine({ date: '2026-01-05', morningReviewDone: true })
      expect((b.write.mock.calls[0][1] as W).properties.MorningReviewTime).toBeUndefined()
    })
  })
})
