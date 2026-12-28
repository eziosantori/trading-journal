import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createMcpClient, McpError, mapError, resultPayload, getConnectorStatus,
  resetConnectorStatus, retryConnector, onAuthLost, type McpLike, type McpCallResult,
} from './mcp-client'

const fake = (callTool: McpLike['callTool']) => ({ resolve: async () => ({ callTool }), retryDelayMs: 0 })

beforeEach(() => resetConnectorStatus())

describe('mcp-client reads', () => {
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

  it('retries a retryable error once, then succeeds', async () => {
    const call = vi.fn()
      .mockRejectedValueOnce({ code: 'server_unavailable', retryable: true, message: 'x' })
      .mockResolvedValueOnce({ payload: 1 })
    expect(await createMcpClient(fake(call)).read('t', {})).toBe(1)
    expect(call).toHaveBeenCalledTimes(2)
  })

  it('retries at most once per read (contract: one retry per refresh)', async () => {
    const call = vi.fn().mockRejectedValue({ code: 'server_unavailable', retryable: true, message: 'x' })
    await expect(createMcpClient(fake(call)).read('t', {})).rejects.toBeInstanceOf(McpError)
    expect(call).toHaveBeenCalledTimes(2)
  })

  it('does not retry non-retryable errors', async () => {
    const call = vi.fn().mockRejectedValue({ code: 'tool_error', message: 'x' })
    await expect(createMcpClient(fake(call)).read('t', {})).rejects.toMatchObject({ kind: 'tool_error' })
    expect(call).toHaveBeenCalledTimes(1)
  })

  it.each([
    'needs_reauth', 'server_not_connected', 'blocked_by_policy', 'approval_required',
    'consent_required', 'user_changed', 'not_in_manifest', 'held_export', 'selection_required',
  ])('read refused with %s: access lost, listeners notified, never retried', async (code) => {
    const call = vi.fn().mockRejectedValue({ code, retryable: true, message: 'x' })
    const lost = vi.fn()
    const off = onAuthLost(lost)
    await expect(createMcpClient(fake(call)).read('t', {})).rejects.toMatchObject({ kind: 'access_lost', code })
    expect(call).toHaveBeenCalledTimes(1)
    expect(lost).toHaveBeenCalledTimes(1)
    expect(getConnectorStatus().state).toBe('access_lost')
    expect(getConnectorStatus().detail).toBeTruthy()
    off()
  })

  it('retryConnector leaves the access_lost state', () => {
    resetConnectorStatus()
    retryConnector()
    expect(getConnectorStatus().state).toBe('connecting')
  })

  it('usage_limit_reached: direct code or inside tool_error message/result, never retried', async () => {
    for (const rej of [
      { code: 'usage_limit_reached', retryable: true, message: 'x' },
      { code: 'tool_error', message: 'boom usage_limit_reached boom' },
      { code: 'tool_error', message: '{}', result: { structuredContent: { error: { code: 'usage_limit_reached' } } } },
    ]) {
      const call = vi.fn().mockRejectedValue(rej)
      await expect(createMcpClient(fake(call)).read('t', {})).rejects.toMatchObject({
        kind: 'usage_limit', message: expect.stringContaining('25 minuti'),
      })
      expect(call).toHaveBeenCalledTimes(1)
    }
  })

  it('mapError and resultPayload', () => {
    expect(mapError({ code: 'server_not_connected' }).kind).toBe('access_lost')
    expect(mapError('boom').kind).toBe('tool_error')
    expect(resultPayload({ content: [{ text: '{"a":1}' }, { text: '[2]' }] })).toEqual([{ a: 1 }, [2]])
    expect(resultPayload({ content: [{ text: '{"a":1}' }] })).toEqual({ a: 1 })
  })
})

describe('mcp-client writes', () => {
  it('has no local timer: a slow write (waiting for approval) is not turned into "unknown outcome"', async () => {
    vi.useFakeTimers()
    try {
      let done!: (v: { payload: unknown }) => void
      const c = createMcpClient(fake(() => new Promise((r) => { done = r })))
      const p = c.write('t', {})
      let settled = false
      p.then(() => (settled = true), () => (settled = true))
      await vi.advanceTimersByTimeAsync(10 * 60_000)
      expect(settled).toBe(false)
      done({ payload: { pages: [] } })
      await expect(p).resolves.toEqual({ pages: [] })
    } finally {
      vi.useRealTimers()
    }
  })

  it('never retries, even a retryable error, and tells the user to check Notion', async () => {
    const call = vi.fn().mockRejectedValue({ code: 'server_unavailable', retryable: true, message: 'x' })
    await expect(createMcpClient(fake(call)).write('t', {})).rejects.toMatchObject({
      kind: 'write_unknown', message: expect.stringContaining('Controlla su Notion'),
    })
    expect(call).toHaveBeenCalledTimes(1)
  })

  it.each(['server_unavailable', 'upstream_error', 'cancelled', 'response_too_large', 'something_new'])(
    'outcome unknown for %s',
    async (code) => {
      const call = vi.fn().mockRejectedValue({ code, message: 'x' })
      await expect(createMcpClient(fake(call)).write('t', {})).rejects.toMatchObject({ kind: 'write_unknown' })
    },
  )

  it('tool_error: shows the message and asks to check', async () => {
    const call = vi.fn().mockRejectedValue({ code: 'tool_error', message: 'Notion says no' })
    await expect(createMcpClient(fake(call)).write('t', {})).rejects.toMatchObject({
      kind: 'write_unknown', message: expect.stringMatching(/Notion says no.*Controlla su Notion/),
    })
  })

  it.each([
    'needs_reauth', 'server_not_connected', 'selection_required', 'server_not_found', 'not_in_manifest',
    'blocked_by_policy', 'self_only', 'approval_required', 'bad_request', 'rate_limited', 'not_granted',
    'capability_disabled', 'capability_removed', 'transform_error', 'consent_required', 'user_changed',
    'held_export',
  ])('certain refusal %s: nothing saved, status and data untouched', async (code) => {
    const call = vi.fn().mockRejectedValue({ code, retryable: true, message: '' })
    const lost = vi.fn()
    const off = onAuthLost(lost)
    const err = await createMcpClient(fake(call)).write('t', {}).catch((e) => e as McpError)
    expect(err).toBeInstanceOf(McpError)
    expect(['access_lost', 'refused']).toContain((err as McpError).kind)
    expect((err as McpError).message).toContain('Non è stato salvato nulla')
    expect(call).toHaveBeenCalledTimes(1)
    expect(lost).not.toHaveBeenCalled()
    expect(getConnectorStatus().state).not.toBe('access_lost')
    off()
  })

  it('distinct messages where the user action differs', () => {
    const msg = (code: string) => mapError({ code }, { write: true }).message
    expect(new Set(['needs_reauth', 'approval_required', 'rate_limited', 'selection_required', 'not_in_manifest'].map(msg)).size).toBe(5)
  })

  it('async_task or warnings are not plain success', async () => {
    const a = createMcpClient(fake(async () => ({ payload: { async_task: { id: '1' } } })))
    await expect(a.write('t', {})).rejects.toMatchObject({ kind: 'write_unconfirmed' })
    const w = createMcpClient(fake(async () => ({ payload: { warnings: ['careful'] } })))
    await expect(w.write('t', {})).rejects.toMatchObject({ kind: 'write_unconfirmed' })
    const ok = createMcpClient(fake(async () => ({ payload: { warnings: [], pages: [] } })))
    await expect(ok.write('t', {})).resolves.toBeDefined()
  })

  it('connector unavailable: nothing was sent', async () => {
    const c = createMcpClient({ resolve: async () => null })
    await expect(c.write('t', {})).rejects.toMatchObject({ kind: 'unavailable' })
  })
})

describe('after access is lost', () => {
  const lost = (): Promise<McpCallResult> => Promise.reject({ code: 'needs_reauth', message: 'x' })

  it('reads fail at once without calling the connector, listeners notified once, until retryConnector', async () => {
    const call = vi.fn<McpLike['callTool']>(lost)
    const listener = vi.fn()
    const off = onAuthLost(listener)
    const c = createMcpClient(fake(call))
    await expect(c.read('t', {})).rejects.toMatchObject({ kind: 'access_lost' })
    await expect(c.read('t', {})).rejects.toMatchObject({ kind: 'access_lost' })
    await expect(c.read('t', {})).rejects.toMatchObject({ kind: 'access_lost' })
    expect(call).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledTimes(1)
    call.mockResolvedValue({ payload: 7 })
    retryConnector()
    expect(await c.read('t', {})).toBe(7)
    expect(getConnectorStatus().state).toBe('ready')
    off()
  })

  it('a read started before the loss and finished after neither returns data nor restores "ready"', async () => {
    let finish!: (v: McpCallResult) => void
    const slow = createMcpClient(fake(() => new Promise((r) => { finish = r })))
    const lateRead = slow.read('t', {})
    await vi.waitFor(() => expect(finish).toBeDefined())
    await expect(createMcpClient(fake(lost)).read('t', {})).rejects.toMatchObject({ kind: 'access_lost' })
    finish({ payload: 'old data' })
    await expect(lateRead).rejects.toMatchObject({ kind: 'access_lost' })
    expect(getConnectorStatus().state).toBe('access_lost')
  })

  it('a read started after "Riprova" does succeed', async () => {
    await createMcpClient(fake(lost)).read('t', {}).catch(() => {})
    retryConnector()
    expect(await createMcpClient(fake(async () => ({ payload: 1 }))).read('t', {})).toBe(1)
    expect(getConnectorStatus().state).toBe('ready')
  })

  it('a successful write does not clear the access_lost state', async () => {
    await createMcpClient(fake(lost)).read('t', {}).catch(() => {})
    await createMcpClient(fake(async () => ({ payload: { ok: 1 } }))).write('t', {})
    expect(getConnectorStatus().state).toBe('access_lost')
  })
})

describe('Notion validation refusals', () => {
  const inner = 'Invalid select value for property "Mood": "Calm". Value must be one of the following: A, B'
  const json = JSON.stringify({
    code: 'validation_error', message: inner,
    additional_data: { tool_error_class: 'validation', tool_error_retryable: 'false' }, request_id: 'r1',
  })

  it('a validation error on a write is a certain refusal with Notion\'s readable message', () => {
    const e = mapError({ code: 'tool_error', message: json }, { write: true })
    expect(e.kind).toBe('refused')
    expect(e.message).toContain(inner)
    expect(e.message).toContain('Non è stato salvato nulla')
    expect(e.message).not.toContain('Controlla su Notion')
    expect(e.message).not.toContain('request_id')
  })

  it('also recognised by tool_error_class alone, and inside result', () => {
    const cls = JSON.stringify({ message: 'bad', additional_data: { tool_error_class: 'validation' } })
    expect(mapError({ code: 'tool_error', message: cls }, { write: true }).kind).toBe('refused')
    const e = mapError({ code: 'tool_error', message: 'failed', result: json }, { write: true })
    expect(e.kind).toBe('refused')
    expect(e.message).toContain(inner)
    const obj = mapError({ code: 'tool_error', message: '', result: JSON.parse(json) }, { write: true })
    expect(obj.kind).toBe('refused')
  })

  it('any other tool_error stays unknown, but shows the readable message, not the JSON', () => {
    const other = JSON.stringify({ code: 'internal_error', message: 'Something broke', request_id: 'r2' })
    const e = mapError({ code: 'tool_error', message: other }, { write: true })
    expect(e.kind).toBe('write_unknown')
    expect(e.message).toContain('Something broke')
    expect(e.message).toContain('Controlla su Notion')
    expect(e.message).not.toContain('request_id')
  })

  it('non-JSON or oddly shaped messages never break the mapping', () => {
    for (const message of ['plain text', '{broken', '{"x":1}', '[1,2]', '', 'null']) {
      const e = mapError({ code: 'tool_error', message }, { write: true })
      expect(e.kind).toBe('write_unknown')
    }
    expect(mapError({ code: 'tool_error', message: 'plain text' }, { write: true }).message).toContain('plain text')
    expect(() => mapError({ code: 'tool_error', message: 5, result: 7 }, { write: true })).not.toThrow()
  })

  it('reads: readable message extracted, behaviour otherwise unchanged', () => {
    const e = mapError({ code: 'tool_error', message: json, retryable: true })
    expect(e.kind).toBe('tool_error')
    expect(e.message).toBe(inner)
    expect(e.retryable).toBe(true)
  })

  it('through the client: a validation refusal does not touch the connector status', async () => {
    const c = createMcpClient(fake(async () => { throw { code: 'tool_error', message: json } }))
    await expect(c.write('t', {})).rejects.toMatchObject({ kind: 'refused' })
    expect(getConnectorStatus().state).not.toBe('access_lost')
  })
})
