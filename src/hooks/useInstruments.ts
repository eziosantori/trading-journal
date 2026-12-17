import { useQuery } from '@tanstack/react-query'
import { repository } from '@/lib/repository'

export function useInstruments(journalId?: string | null) {
  return useQuery({
    queryKey: ['instruments', journalId ?? null],
    queryFn: () => repository.getInstruments(journalId ?? undefined),
    staleTime: 10 * 60 * 1000,
  })
}
