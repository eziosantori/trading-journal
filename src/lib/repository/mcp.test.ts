import { describe, it, expect, vi } from 'vitest'
import { createMcpRepository } from './mcp'
import { NotImplementedError, type McpClient } from './mcp-client'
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
const url = (id: string) => `https://app.notion.com/p/${id}`

const tradeRow = (n: number) => ({
  url: url(`${String(n).padStart(2, '0')}`.repeat(16)),
  Name: `T${n}`,
  'date:OpenDate:start': '2026-01-05',
})

function clientWith(handler: (tool: string, input: Q) => unknown) {
  const read = vi.fn(async (tool: string, input: unknown) => handler(tool, input as Q))
  return { client: { read } as McpClient, read }
}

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

  it('methods work unbound and writes throw NotImplemented', async () => {
    const { client } = clientWith(() => ({ results: [] }))
    const { createTrade, getAccounts } = createMcpRepository(client)
    await expect(createTrade({} as never)).rejects.toBeInstanceOf(NotImplementedError)
    await expect(getAccounts()).resolves.toEqual([])
  })
})
