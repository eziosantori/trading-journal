import { useQuery } from '@tanstack/react-query'
import { repository } from '@/lib/repository'
import type { TradeFilters } from '@/lib/repository'

export function useTrades(filters?: TradeFilters) {
  return useQuery({
    queryKey: ['trades', filters],
    queryFn: () => repository.getTrades(filters),
    staleTime: 2 * 60 * 1000,
  })
}
