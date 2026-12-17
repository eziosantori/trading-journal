import { useEffect, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getConnectorStatus, onAuthLost, subscribeConnectorStatus } from '@/lib/repository/mcp-client'

/**
 * Artifact runtime only: shows "connettore non disponibile" and the data freshness.
 * Renders nothing in the local (HTTP backend) build. On authorization loss it drops
 * all cached data.
 */
export default function ConnectorStatus() {
  const status = useSyncExternalStore(subscribeConnectorStatus, getConnectorStatus)
  const queryClient = useQueryClient()
  const isArtifact = import.meta.env.VITE_RUNTIME === 'artifact'

  useEffect(() => {
    if (!isArtifact) return
    return onAuthLost(() => queryClient.clear())
  }, [isArtifact, queryClient])

  if (!isArtifact) return null
  if (status.state === 'unavailable' || status.state === 'unauthorized') {
    return (
      <div role="alert" className="border-b border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm text-amber-400">
        {status.state === 'unauthorized'
          ? 'Connettore Notion non autorizzato: dati nascosti.'
          : 'Connettore Notion non disponibile.'}
      </div>
    )
  }
  if (status.lastFetchedAt == null) return null
  return (
    <div className="border-b px-4 py-1 text-xs text-muted-foreground">
      Dati aggiornati alle{' '}
      <span className="font-mono tabular-nums">
        {new Date(status.lastFetchedAt).toLocaleTimeString()}
      </span>
    </div>
  )
}
