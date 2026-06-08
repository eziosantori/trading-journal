import { useQuery } from '@tanstack/react-query'
import { getInstruments } from '@/lib/api'

export function useInstruments(journalId?: string | null) {
  return useQuery({
    queryKey: ['instruments', journalId ?? null],
    queryFn: () => getInstruments(journalId ?? undefined),
    staleTime: 10 * 60 * 1000,
  })
}
