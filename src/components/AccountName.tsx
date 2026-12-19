import { useSyncExternalStore } from 'react'
import { useAccounts } from '@/hooks/useDashboard'
import { useUIStore } from '@/stores/uiStore'
import { getConnectorStatus, subscribeConnectorStatus } from '@/lib/repository/mcp-client'

/**
 * Active account name for the sidebar (same cached query as the Dashboard). In the artifact, once
 * access to Notion is lost the name is not shown: `queryClient.clear()` does not update the
 * observers already mounted here, so it would otherwise stay on screen.
 */
export default function AccountName() {
  const { data: accounts } = useAccounts()
  const activeAccountId = useUIStore((s) => s.activeAccountId)
  const status = useSyncExternalStore(subscribeConnectorStatus, getConnectorStatus)
  const lost = import.meta.env.VITE_RUNTIME === 'artifact' && status.state === 'access_lost'
  const name = lost ? undefined : accounts?.find((a) => a.id === activeAccountId)?.name
  return <>{name ?? 'Account'}</>
}
