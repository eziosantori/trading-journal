import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createMcpClient, McpError, mapError, resultPayload, getConnectorStatus,
  resetConnectorStatus, onAuthLost, type McpLike,
} from './mcp-client'

const fake = (callTool: McpLike['callTool']) => ({ resolve: async () => ({ callTool }), retryDelayMs: 0 })

beforeEach(() => resetConnectorStatus())

describe('mcp-client', () => {
  it('returns payload and marks ready with freshness', async () => {
    const c = createMcpClient(fake(async () => ({ payload: { ok: 1 } })))
    expect(await c.read('t', {})).toEqual({ ok: 1 })
    expect(getConnectorStatus().state).toBe('ready')
    expect(getConnectorStatus().lastFetchedAt).not.toBeNull()
  })

  it('null connector → unavailable error and status', async () => {
    const c = createMcpClient({ resolve: async () => null })
    await expect(c.read('t', {})).rejects.toMatchObject({ kind: 'unavailable' })
    expect(getConnectorStatus().state).toBe('unavailable')
  })

  it('retries retryable errors then succeeds', async () => {
    const call = vi.fn()
      .mockRejectedValueOnce({ code: 'rate_limited', retryable: true, message: 'x' })
      .mockResolvedValueOnce({ payload: 1 })
    const c = createMcpClient(fake(call))
    expect(await c.read('t', {})).toBe(1)
    expect(call).toHaveBeenCalledTimes(2)
  })

  it('does not retry non-retryable errors', async () => {
    const call = vi.fn().mockRejectedValue({ code: 'tool_error', retryable: false, message: 'x' })
    const c = createMcpClient(fake(call))
    await expect(c.read('t', {})).rejects.toBeInstanceOf(McpError)
    expect(call).toHaveBeenCalledTimes(1)
  })

  it('gives up after maxRetries', async () => {
    const call = vi.fn().mockRejectedValue({ retryable: true, message: 'x' })
    const c = createMcpClient({ ...fake(call), maxRetries: 2 })
    await expect(c.read('t', {})).rejects.toBeInstanceOf(McpError)
    expect(call).toHaveBeenCalledTimes(3)
  })

  it('authorization error notifies listeners and is not retried', async () => {
    const call = vi.fn().mockRejectedValue({ code: 'permission_denied', retryable: true, message: 'x' })
    const lost = vi.fn()
    const off = onAuthLost(lost)
    const c = createMcpClient(fake(call))
    await expect(c.read('t', {})).rejects.toMatchObject({ kind: 'unauthorized' })
    expect(call).toHaveBeenCalledTimes(1)
    expect(lost).toHaveBeenCalledTimes(1)
    expect(getConnectorStatus().state).toBe('unauthorized')
    off()
  })

  it('mapError and resultPayload', () => {
    expect(mapError({ code: 'server_not_connected' }).kind).toBe('not_connected')
    expect(mapError('boom').kind).toBe('tool_error')
    expect(resultPayload({ content: [{ text: '{"a":1}' }, { text: '[2]' }] })).toEqual([{ a: 1 }, [2]])
    expect(resultPayload({ content: [{ text: '{"a":1}' }] })).toEqual({ a: 1 })
  })

  describe('write', () => {
    it('never retries, even a retryable error, and tells the user to check Notion', async () => {
      const call = vi.fn().mockRejectedValue({ code: 'rate_limited', retryable: true, message: 'x' })
      const c = createMcpClient(fake(call))
      await expect(c.write('t', {})).rejects.toMatchObject({ kind: 'write_unknown', message: expect.stringContaining('Controlla su Notion') })
      expect(call).toHaveBeenCalledTimes(1)
    })

    it('unknown outcome on timeout', async () => {
      const c = createMcpClient({ resolve: async () => ({ callTool: () => new Promise(() => {}) }), writeTimeoutMs: 5 })
      await expect(c.write('t', {})).rejects.toMatchObject({ kind: 'write_unknown' })
    })

    it('async_task or warnings are not plain success', async () => {
      const a = createMcpClient(fake(async () => ({ payload: { async_task: { id: '1' } } })))
      await expect(a.write('t', {})).rejects.toMatchObject({ kind: 'write_unconfirmed' })
      const w = createMcpClient(fake(async () => ({ payload: { warnings: ['careful'] } })))
      await expect(w.write('t', {})).rejects.toMatchObject({ kind: 'write_unconfirmed' })
      const ok = createMcpClient(fake(async () => ({ payload: { warnings: [] , pages: [] } })))
      await expect(ok.write('t', {})).resolves.toBeDefined()
    })

    it('connector unavailable: nothing was sent', async () => {
      const c = createMcpClient({ resolve: async () => null })
      await expect(c.write('t', {})).rejects.toMatchObject({ kind: 'unavailable' })
    })
  })

  it('usage_limit_reached: Italian message, never retried', async () => {
    const call = vi.fn().mockRejectedValue({ code: 'usage_limit_reached', retryable: true, message: 'x' })
    const c = createMcpClient(fake(call))
    await expect(c.read('t', {})).rejects.toMatchObject({ kind: 'usage_limit', message: expect.stringContaining('25 minuti') })
    expect(call).toHaveBeenCalledTimes(1)
  })
})
