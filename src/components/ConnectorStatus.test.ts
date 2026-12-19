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
