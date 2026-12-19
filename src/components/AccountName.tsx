import { useSyncExternalStore } from 'react'
import { useAccounts } from '@/hooks/useDashboard'
import { useUIStore } from '@/stores/uiStore'
import { getConnectorStatus, subscribeConnectorStatus } from '@/lib/repository/mcp-client'

function Name() {
  const { data: accounts } = useAccounts()
  const activeAccountId = useUIStore((s) => s.activeAccountId)
  return <>{accounts?.find((a) => a.id === activeAccountId)?.name ?? 'Account'}</>
}

/**
 * Active account name for the sidebar (same cached query as the Dashboard). In the artifact, once
 * access to Notion is lost the query is NOT mounted at all (an observer outside ConnectorStatus
 * would refetch after every `clear()`, hammering the connector) and the neutral label shows.
 */
export default function AccountName() {
  const status = useSyncExternalStore(subscribeConnectorStatus, getConnectorStatus)
  if (import.meta.env.VITE_RUNTIME === 'artifact' && status.state === 'access_lost') return <>Account</>
  return <Name />
}
