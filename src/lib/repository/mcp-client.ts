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

export type McpErrorKind =
  | 'unavailable' // connector missing in this view: nothing was sent
  | 'access_lost' // access to the connector lost or denied (certain refusal)
  | 'refused' // other certain refusal (bad request, rate limit, ...)
  | 'usage_limit'
  | 'write_unconfirmed'
  | 'write_unknown'
  | 'duplicate'
  | 'tool_error'

export class McpError extends Error {
  constructor(
    message: string,
    readonly kind: McpErrorKind,
    readonly retryable = false,
    readonly code?: string,
    readonly retryAfterMs?: number,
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

/**
 * Codes from the runtime contract (0.2.111). The call was refused before the tool ran, so a
 * write saved nothing. ACCESS_LOST ones also mean the viewer lost access to Notion: on a READ
 * the shown data is removed.
 */
const ACCESS_LOST_CODES = new Set([
  'needs_reauth', 'server_not_connected', 'selection_required', 'blocked_by_policy',
  'approval_required', 'consent_required', 'user_changed', 'not_in_manifest', 'held_export',
])
const REFUSED_CODES = new Set([
  'server_not_found', 'self_only', 'bad_request', 'rate_limited', 'not_granted',
  'capability_disabled', 'capability_removed', 'transform_error',
])

const CHECK_NOTION = 'Controlla su Notion se il salvataggio è andato a buon fine prima di salvare di nuovo.'

/** What happened and what to do, per code (Italian). `runtime` is the runtime's own message. */
function refusalText(code: string, runtime: string): string {
  switch (code) {
    case 'needs_reauth':
      return 'Notion non è più autorizzato: riconnettilo in claude.ai (Impostazioni → Connettori).'
    case 'server_not_connected':
      return 'Notion non è connesso: controlla in claude.ai (Impostazioni → Connettori).'
    case 'selection_required':
      return 'Hai più connettori Notion: scegli quale usare nella richiesta di claude.ai.'
    case 'server_not_found':
      return 'Il connettore Notion non esiste più: ricontrollalo in claude.ai (Impostazioni → Connettori).'
    case 'not_in_manifest':
      return 'Questa pagina non ha il permesso di usare Notion (rifiutato o disattivato): riaprila e consenti l\'accesso.'
    case 'blocked_by_policy':
      return 'Questa operazione su Notion non è disponibile per questa pagina (disattivata per te o dalla tua organizzazione).'
    case 'approval_required':
      return 'L\'operazione non è stata approvata: riprova e consenti la richiesta di claude.ai.'
    case 'consent_required':
      return 'Non hai consentito l\'accesso a Notion per questa pagina: riprova e consenti la richiesta.'
    case 'user_changed':
      return 'L\'account è cambiato: ricarica la pagina.'
    case 'held_export':
      return runtime || 'Notion non è utilizzabile da questa pagina in questo momento.'
    case 'rate_limited':
      return 'Troppe richieste a Notion: attendi qualche secondo e riprova.'
    case 'not_granted':
    case 'capability_disabled':
    case 'capability_removed':
      return 'Questa vista non può usare i connettori di claude.ai: aprila su claude.ai.'
    default: // self_only, bad_request, transform_error: a bug in the page
      return 'Richiesta a Notion non valida: è un errore dell\'app, riferiscilo a chi la mantiene.'
  }
}

interface RuntimeError {
  code?: unknown
  message?: unknown
  retryable?: unknown
  retryAfterMs?: unknown
  result?: unknown
}

interface NotionToolError {
  /** Notion's own message, readable (never the raw JSON). */
  message: string | null
  /** Notion refused the input before writing anything. */
  validation: boolean
}

/** Reads the JSON Notion puts in a `tool_error` (in `message`, or in `result`). Never throws. */
function parseNotionToolError(o: RuntimeError): NotionToolError {
  const candidates: unknown[] = [o.message, o.result]
  for (const c of candidates) {
    let v: unknown = c
    if (typeof v === 'string') {
      const t = v.trim()
      if (!t.startsWith('{')) continue
      try { v = JSON.parse(t) } catch { continue }
    }
    if (!v || typeof v !== 'object') continue
    const j = v as { code?: unknown; message?: unknown; additional_data?: unknown }
    const extra = j.additional_data && typeof j.additional_data === 'object' ? (j.additional_data as { tool_error_class?: unknown }) : null
    const validation = j.code === 'validation_error' || extra?.tool_error_class === 'validation'
    const message = typeof j.message === 'string' && j.message.trim() ? j.message.trim() : null
    if (validation || message) return { message, validation }
  }
  return { message: null, validation: false }
}

function mentionsUsageLimit(o: RuntimeError): boolean {
  let text = typeof o.message === 'string' ? o.message : ''
  try { text += JSON.stringify(o.result ?? '') } catch { /* ignore */ }
  return text.includes('usage_limit_reached')
}

/**
 * Maps a rejection from the runtime to an McpError. For writes (`write: true`) an error that
 * may have been applied becomes `write_unknown` and asks the user to check Notion.
 */
export function mapError(e: unknown, opts: { write?: boolean } = {}): McpError {
  if (e instanceof McpError) return e
  const o = (e && typeof e === 'object' ? e : {}) as RuntimeError
  const code = typeof o.code === 'string' ? o.code : undefined
  const runtime = typeof o.message === 'string' ? o.message : ''
  const retryable = o.retryable === true
  const retryAfterMs = typeof o.retryAfterMs === 'number' ? o.retryAfterMs : undefined
  const write = opts.write === true

  // Workspace-wide quota of notion-query-data-sources (resets after ~25 min): never retry.
  if (code === 'usage_limit_reached' || (code === 'tool_error' && mentionsUsageLimit(o))) {
    return new McpError(
      'Limite di letture di Notion raggiunto per il workspace: riprova tra circa 25 minuti.',
      'usage_limit', false, code,
    )
  }
  const notion = code === 'tool_error' ? parseNotionToolError(o) : { message: null, validation: false }
  const readable = notion.message ?? runtime
  const nothingSaved = write ? ' Non è stato salvato nulla.' : ''
  if (code && ACCESS_LOST_CODES.has(code)) {
    return new McpError(refusalText(code, runtime) + nothingSaved, 'access_lost', false, code)
  }
  if (code && REFUSED_CODES.has(code)) {
    return new McpError(refusalText(code, runtime) + nothingSaved, 'refused', false, code)
  }
  if (write && notion.validation) {
    // Validation happens before Notion writes anything: a certain refusal.
    return new McpError(
      `Notion ha rifiutato il salvataggio: ${readable || 'dati non validi'}${/[.!?]$/.test(readable) ? '' : '.'} Non è stato salvato nulla.`,
      'refused', false, code,
    )
  }
  if (write) {
    // tool_error, server_unavailable, upstream_error, cancelled, response_too_large, unknown codes:
    // the tool may have run.
    const what = code === 'tool_error' ? (readable || 'Errore di Notion.') : `Notion non ha dato una risposta definitiva (${code ?? 'errore'}).`
    return new McpError(`${what} ${CHECK_NOTION}`, 'write_unknown', false, code)
  }
  return new McpError(readable || 'Errore del connettore', 'tool_error', retryable, code, retryAfterMs)
}

// --- connector status (for the UI banner) ---

export interface ConnectorStatus {
  state: 'connecting' | 'ready' | 'unavailable' | 'access_lost'
  /** Epoch ms of the last successful call. */
  lastFetchedAt: number | null
  /** Why access was lost (Italian, from `mapError`); set with `access_lost`. */
  detail?: string | null
}

let status: ConnectorStatus = { state: 'connecting', lastFetchedAt: null, detail: null }
const statusListeners = new Set<() => void>()
const authLostListeners = new Set<() => void>()

/** Bumped when access is lost and on "Riprova": a read started in an older epoch is stale. */
let epoch = 0

function setStatus(next: Partial<ConnectorStatus>): void {
  if (next.state === 'access_lost' && status.state === 'access_lost') return // already lost: no new notification
  if (next.state === 'access_lost') epoch++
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

/** "Riprova" after access was lost: back to the initial state so the UI renders and reads again. */
export function retryConnector(): void {
  epoch++
  setStatus({ state: 'connecting', detail: null })
}

/** Test helper. */
export function resetConnectorStatus(): void {
  epoch++
  status = { state: 'connecting', lastFetchedAt: null, detail: null }
  statusListeners.forEach((l) => l())
}

const LOST_MESSAGE = 'L\'accesso a Notion non è disponibile: premi Riprova.'

// --- client ---

export interface McpClientOptions {
  /** Resolves the `mcp` namespace or null. Default: `claude.use("mcp")`. */
  resolve?: () => Promise<McpLike | null>
  /**
   * Delay before the single retry of a retryable read (ms). Default: `retryAfterMs` from the
   * runtime, else a random 0.5-1 s.
   */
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
  /**
   * Write call: NEVER retried (not even when `retryable`). Throws `write_unknown` when the
   * outcome may be unknown (timeout, generic failure) and `write_unconfirmed` when the
   * connector answered with an async task or warnings.
   */
  write(tool: string, input: unknown): Promise<unknown>
}

/** Throws when a write result is not a plain success (async task or warnings). */
export function assertWriteConfirmed(payload: unknown): void {
  const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
  const warnings = p.warnings
  const isAsync = p.async_task !== undefined || p.type === 'async_task' || p.status === 'async_task'
  if (isAsync || (Array.isArray(warnings) ? warnings.length > 0 : warnings != null && warnings !== '')) {
    throw new McpError(
      `Notion non ha confermato il salvataggio (${isAsync ? 'operazione asincrona' : 'avvisi'}). ${CHECK_NOTION}`,
      'write_unconfirmed',
    )
  }
}

export function createMcpClient(opts: McpClientOptions = {}): McpClient {
  const resolve = opts.resolve ?? defaultResolve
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
    /**
     * Writes: no local timer (the runtime has its own ~130 s limit and waits for consent up to
     * ~10 min) and never retried, even when `retryable`. A refused write does not touch the
     * connector status: it must not remove data or the user's form.
     */
    async write(tool, input) {
      const mcp = await getMcp() // unavailable → nothing was sent
      try {
        const result = await mcp.callTool(NOTION_SERVER, tool, input)
        const payload = resultPayload(result)
        assertWriteConfirmed(payload)
        if (status.state !== 'access_lost') setStatus({ state: 'ready', lastFetchedAt: Date.now() })
        return payload
      } catch (e) {
        throw mapError(e, { write: true })
      }
    },

    /** Reads: at most one retry, only when the runtime stamped `retryable`. */
    async read(tool, input) {
      let retried = false
      const startedIn = epoch
      for (;;) {
        // Access lost: fail at once, without calling the connector, until the user presses "Riprova".
        if (status.state === 'access_lost') throw new McpError(status.detail ?? LOST_MESSAGE, 'access_lost')
        try {
          const mcp = await getMcp()
          const result = await mcp.callTool(NOTION_SERVER, tool, input)
          // Started before access was lost (or before a retry) and ended after: stale, never cached.
          if (epoch !== startedIn) throw new McpError(status.detail ?? LOST_MESSAGE, 'access_lost')
          setStatus({ state: 'ready', lastFetchedAt: Date.now() })
          return resultPayload(result)
        } catch (e) {
          const err = mapError(e)
          if (err.kind === 'access_lost' && epoch === startedIn) {
            setStatus({ state: 'access_lost', detail: err.message })
            authLostListeners.forEach((l) => l())
          }
          if (err.retryable && !retried) {
            retried = true
            const wait = opts.retryDelayMs ?? Math.min(err.retryAfterMs ?? 500 + Math.random() * 500, 60_000)
            await new Promise((r) => setTimeout(r, wait))
            continue
          }
          throw err
        }
      }
    },
  }
}
