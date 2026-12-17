/**
 * Thin wrapper over the claude.ai artifact `mcp` capability.
 *  - `claude.use("mcp")` may resolve `null` (unavailable / not authorized) and resolves
 *    only after the first script run: never read `window.claude.mcp`.
 *  - Failed calls REJECT; retry only `retryable` errors and only for reads;
 *    on authorization errors the shown data is dropped (see `onAuthLost`).
 *
 * TODO(T7): confirm the real `callTool` signature (assumed `callTool(server, tool, input)`
 * like `watchTool`), the exact error codes, and the rows payload shape against a live call.
 */
import { NOTION_SERVER } from '@/config/notion-sources'

export interface McpCallResult {
  payload?: unknown
  content?: unknown[]
}

/** Subset of the artifact `mcp` namespace used here (fakeable in tests). */
export interface McpLike {
  callTool(server: string, tool: string, input: unknown): Promise<McpCallResult>
}

export type McpErrorKind = 'unavailable' | 'unauthorized' | 'not_connected' | 'tool_error'

export class McpError extends Error {
  constructor(
    message: string,
    readonly kind: McpErrorKind,
    readonly retryable = false,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'McpError'
  }
}

export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} non è ancora disponibile nel runtime artifact (scritture: task T8).`)
    this.name = 'NotImplementedError'
  }
}

// TODO(T7): exact authorization error codes are unverified; these are the plausible ones.
const AUTH_CODES = new Set([
  'unauthorized', 'forbidden', 'permission_denied', 'consent_denied',
  'authorization_required', 'not_authorized', 'authz_denied',
])

/** Maps a rejection from the runtime to an McpError. */
export function mapError(e: unknown): McpError {
  if (e instanceof McpError) return e
  const o = (e ?? {}) as { code?: unknown; message?: unknown; retryable?: unknown }
  const code = typeof o.code === 'string' ? o.code : undefined
  const message = typeof o.message === 'string' ? o.message : 'Errore del connettore'
  const retryable = o.retryable === true
  if (code && AUTH_CODES.has(code)) return new McpError(message, 'unauthorized', false, code)
  if (code === 'server_not_connected') return new McpError(message, 'not_connected', false, code)
  return new McpError(message, 'tool_error', retryable, code)
}

// --- connector status (for the UI banner) ---

export interface ConnectorStatus {
  state: 'connecting' | 'ready' | 'unavailable' | 'unauthorized'
  /** Epoch ms of the last successful call. */
  lastFetchedAt: number | null
}

let status: ConnectorStatus = { state: 'connecting', lastFetchedAt: null }
const statusListeners = new Set<() => void>()
const authLostListeners = new Set<() => void>()

function setStatus(next: Partial<ConnectorStatus>): void {
  status = { ...status, ...next }
  statusListeners.forEach((l) => l())
}

export const getConnectorStatus = (): ConnectorStatus => status

export function subscribeConnectorStatus(l: () => void): () => void {
  statusListeners.add(l)
  return () => statusListeners.delete(l)
}

/** Called when authorization is lost: the UI must clear cached/shown data. */
export function onAuthLost(l: () => void): () => void {
  authLostListeners.add(l)
  return () => authLostListeners.delete(l)
}

/** Test helper. */
export function resetConnectorStatus(): void {
  status = { state: 'connecting', lastFetchedAt: null }
  statusListeners.forEach((l) => l())
}

// --- client ---

export interface McpClientOptions {
  /** Resolves the `mcp` namespace or null. Default: `claude.use("mcp")`. */
  resolve?: () => Promise<McpLike | null>
  /** Max retries for retryable read errors. */
  maxRetries?: number
  /** Delay before a retry (ms). */
  retryDelayMs?: number
}

async function defaultResolve(): Promise<McpLike | null> {
  const c = (globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }).claude
  if (!c || typeof c.use !== 'function') return null
  return ((await c.use('mcp')) as McpLike | null) ?? null
}

/** Payload of a result; when the tool answered in several text blocks, the parsed JSON blocks. */
export function resultPayload(r: McpCallResult): unknown {
  if (r.payload !== undefined) return r.payload
  if (Array.isArray(r.content)) {
    const blocks = r.content
      .map((b) => (b as { text?: unknown })?.text)
      .filter((t): t is string => typeof t === 'string')
    const parsed: unknown[] = []
    for (const t of blocks) {
      try { parsed.push(JSON.parse(t)) } catch { parsed.push(t) }
    }
    return parsed.length === 1 ? parsed[0] : parsed
  }
  return undefined
}

export interface McpClient {
  /** Read call: retried when `retryable`. */
  read(tool: string, input: unknown): Promise<unknown>
}

export function createMcpClient(opts: McpClientOptions = {}): McpClient {
  const resolve = opts.resolve ?? defaultResolve
  const maxRetries = opts.maxRetries ?? 2
  const retryDelayMs = opts.retryDelayMs ?? 500
  let mcpPromise: Promise<McpLike | null> | null = null

  const getMcp = async (): Promise<McpLike> => {
    mcpPromise ??= resolve()
    const mcp = await mcpPromise
    if (!mcp) {
      mcpPromise = null // allow a later attempt: `use()` can resolve late
      setStatus({ state: 'unavailable' })
      throw new McpError('Connettore Notion non disponibile', 'unavailable')
    }
    return mcp
  }

  return {
    async read(tool, input) {
      let attempt = 0
      for (;;) {
        try {
          const mcp = await getMcp()
          const result = await mcp.callTool(NOTION_SERVER, tool, input)
          setStatus({ state: 'ready', lastFetchedAt: Date.now() })
          return resultPayload(result)
        } catch (e) {
          const err = mapError(e)
          if (err.kind === 'unauthorized') {
            setStatus({ state: 'unauthorized' })
            authLostListeners.forEach((l) => l())
          } else if (err.kind === 'not_connected') {
            setStatus({ state: 'unavailable' })
          }
          if (err.retryable && attempt < maxRetries) {
            attempt++
            await new Promise((r) => setTimeout(r, retryDelayMs))
            continue
          }
          throw err
        }
      }
    },
  }
}
