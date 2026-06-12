import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { getTodayRoutine, updateRoutine, getRecentRoutines } from '@/lib/api'
import { useUIStore } from '@/stores/uiStore'

/** Today's routine, streak and trade count for the active account. */
export function useTodayRoutine() {
  const accountId = useUIStore((s) => s.activeAccountId)
  return useQuery({
    queryKey: ['routine', 'today', accountId],
    queryFn: () => getTodayRoutine(accountId ?? undefined),
    refetchInterval: 60 * 1000,
  })
}

export function useUpdateRoutine() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: updateRoutine,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['routine'] })
    },
  })
}

export function useRecentRoutines(limit = 7) {
  return useQuery({
    queryKey: ['routine', 'recent', limit],
    queryFn: () => getRecentRoutines(limit),
  })
}
