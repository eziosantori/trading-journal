import { useQuery } from '@tanstack/react-query'
import { repository } from '@/lib/repository'
import { useUIStore } from '@/stores/uiStore'

export function useAccounts() {
  return useQuery({
    queryKey: ['accounts'],
    queryFn: () => repository.getAccounts(),
    staleTime: 5 * 60 * 1000,
  })
}

export function useDashboardStats() {
  const accountId = useUIStore((s) => s.activeAccountId)
  return useQuery({
    queryKey: ['dashboard', accountId],
    queryFn: () => repository.getDashboard(accountId!),
    enabled: !!accountId,
    // The artifact runtime shares a workspace-wide read quota: no polling there.
    refetchInterval: import.meta.env.VITE_RUNTIME === 'artifact' ? false : 60 * 1000,
  })
}
