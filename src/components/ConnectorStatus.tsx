import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  getConnectorStatus, onAuthLost, retryConnector, subscribeConnectorStatus,
} from '@/lib/repository/mcp-client'

/**
 * Artifact runtime only. Wraps the routes:
 *  - access to Notion lost on a READ: cached data is dropped and the routes are NOT rendered
 *    (so nothing stays on screen) until the user presses "Riprova";
 *  - connector missing: banner;
 *  - otherwise: data freshness.
 * A refused WRITE never gets here, so a form keeps what the user typed.
 * In the local build it renders the children untouched.
 */
export default function ConnectorStatus({ children }: { children: ReactNode }) {
  const status = useSyncExternalStore(subscribeConnectorStatus, getConnectorStatus)
  const queryClient = useQueryClient()
  const isArtifact = import.meta.env.VITE_RUNTIME === 'artifact'

  useEffect(() => {
    if (!isArtifact) return
    return onAuthLost(() => queryClient.clear())
  }, [isArtifact, queryClient])

  if (!isArtifact) return <>{children}</>

  if (status.state === 'access_lost') {
    return (
      <div role="alert" className="m-6 max-w-xl space-y-3 rounded-md border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-400">
        <p>L&apos;accesso a Notion non è più disponibile: ho tolto i dati dallo schermo.</p>
        {status.detail && <p>{status.detail}</p>}
        <button
          type="button"
          onClick={() => {
            queryClient.clear()
            retryConnector()
          }}
          className="rounded-md border border-amber-400/50 px-3 py-1.5 font-medium hover:bg-amber-400/10"
        >
          Riprova
        </button>
      </div>
    )
  }

  return (
    <>
      {status.state === 'unavailable' ? (
        <div role="alert" className="border-b border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm text-amber-400">
          Connettore Notion non disponibile.
        </div>
      ) : status.lastFetchedAt != null ? (
        <div className="border-b px-4 py-1 text-xs text-muted-foreground">
          Dati aggiornati alle{' '}
          <span className="font-mono tabular-nums">{new Date(status.lastFetchedAt).toLocaleTimeString()}</span>
        </div>
      ) : null}
      {children}
    </>
  )
}
