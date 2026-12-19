// @vitest-environment jsdom
import { createElement as h } from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import ConnectorStatus from './ConnectorStatus'
import { createMcpClient, resetConnectorStatus, getConnectorStatus, retryConnector } from '@/lib/repository/mcp-client'

const client = (code: string) =>
  createMcpClient({ resolve: async () => ({ callTool: async () => { throw { code, message: 'x' } } }), retryDelayMs: 0 })

function mount(qc: QueryClient) {
  return render(h(QueryClientProvider, { client: qc }, h(ConnectorStatus, null, h('p', null, 'DATI TRADE'))))
}

beforeEach(() => { resetConnectorStatus(); vi.stubEnv('VITE_RUNTIME', 'artifact') })
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('ConnectorStatus', () => {
  it('a read that loses access removes the data from the screen and clears the cache; Riprova brings it back', async () => {
    const qc = new QueryClient()
    qc.setQueryData(['trades'], [{ id: 1 }])
    mount(qc)
    expect(screen.queryByText('DATI TRADE')).not.toBeNull()
    await act(async () => { await client('needs_reauth').read('t', {}).catch(() => {}) })
    expect(screen.queryByText('DATI TRADE')).toBeNull()
    expect(qc.getQueryData(['trades'])).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    expect(screen.queryByText('DATI TRADE')).not.toBeNull()
  })

  it('a refused WRITE leaves the data on screen', async () => {
    mount(new QueryClient())
    await act(async () => { await client('needs_reauth').write('t', {}).catch(() => {}) })
    expect(getConnectorStatus().state).not.toBe('access_lost')
    expect(screen.queryByText('DATI TRADE')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Riprova' })).toBeNull()
  })
})

describe('AccountName (sidebar)', () => {
  it('hides the account name once access is lost and shows it again after Riprova, without reload', async () => {
    const mem = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    })
    const { default: AccountName } = await import('./AccountName')
    const { useUIStore } = await import('@/stores/uiStore')
    useUIStore.setState({ activeAccountId: 'acc1' })
    const qc = new QueryClient()
    qc.setQueryData(['accounts'], [{ id: 'acc1', name: 'Conto Demo' }])
    render(h(QueryClientProvider, { client: qc }, h(AccountName)))
    expect(screen.queryByText('Conto Demo')).not.toBeNull()
    await act(async () => { await client('needs_reauth').read('t', {}).catch(() => {}) })
    expect(screen.queryByText('Conto Demo')).toBeNull()
    expect(screen.queryByText('Account')).not.toBeNull()
    act(() => { retryConnector() })
    expect(screen.queryByText('Conto Demo')).not.toBeNull()
  })
})

describe('access lost with real QueryClient, observers and a connector that always refuses', () => {
  it('stays bounded and stable, then recovers data and name after Riprova', async () => {
    const mem = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
    })
    const { default: AccountName } = await import('./AccountName')
    const { useUIStore } = await import('@/stores/uiStore')
    const { useQuery } = await import('@tanstack/react-query')
    useUIStore.setState({ activeAccountId: 'acc1' })
    let refuse = false
    const calls = vi.fn()
    const mcp = createMcpClient({
      resolve: async () => ({
        callTool: async () => {
          calls()
          if (refuse) throw { code: 'needs_reauth', message: 'x' }
          return { payload: [{ id: 'acc1', name: 'Conto Demo' }] }
        },
      }),
      retryDelayMs: 0,
    })
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const Data = () => {
      const q = useQuery({ queryKey: ['accounts'], queryFn: () => mcp.read('t', {}) as Promise<{ name: string }[]> })
      return h('p', null, q.data ? q.data[0].name + ' (dati)' : 'nessun dato')
    }
    // the same key is used by the sidebar's useAccounts(): it reads through the repository, so route it here
    const { repository } = await import('@/lib/repository')
    vi.spyOn(repository, 'getAccounts').mockImplementation(() => mcp.read('t', {}) as never)
    render(h(QueryClientProvider, { client: qc }, h('div', null, h(AccountName), h(ConnectorStatus, null, h(Data)))))
    await act(async () => { await new Promise((r) => setTimeout(r, 30)) })
    expect(screen.queryAllByText(/Conto Demo/).length).toBeGreaterThan(0)

    refuse = true
    calls.mockClear()
    await act(async () => { await qc.refetchQueries({ queryKey: ['accounts'] }).catch(() => {}); await new Promise((r) => setTimeout(r, 100)) })
    expect(screen.queryByText(/Conto Demo/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Riprova' })).not.toBeNull()
    const settled = calls.mock.calls.length
    expect(settled).toBeLessThanOrEqual(3)
    await act(async () => { await new Promise((r) => setTimeout(r, 200)) })
    expect(calls.mock.calls.length).toBe(settled) // no loop

    refuse = false
    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    await act(async () => { await new Promise((r) => setTimeout(r, 50)) })
    expect(screen.queryAllByText(/Conto Demo/).length).toBeGreaterThan(0)
  })
})
