import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { repository } from '@/lib/repository'
import type { UpdateRoutine } from '@/lib/schema'
import { useUIStore } from '@/stores/uiStore'

/** Today's routine, streak and trade count for the active account. */
export function useTodayRoutine() {
  const accountId = useUIStore((s) => s.activeAccountId)
  return useQuery({
    queryKey: ['routine', 'today', accountId],
    queryFn: () => repository.getTodayRoutine(accountId ?? undefined),
    // The artifact runtime shares a workspace-wide read quota: no polling there.
    refetchInterval: import.meta.env.VITE_RUNTIME === 'artifact' ? false : 60 * 1000,
  })
}

export function useUpdateRoutine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateRoutine) => repository.updateRoutine(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['routine'] })
    },
  })
}

export function useRecentRoutines(limit = 7) {
  return useQuery({
    queryKey: ['routine', 'recent', limit],
    queryFn: () => repository.getRecentRoutines(limit),
  })
}
