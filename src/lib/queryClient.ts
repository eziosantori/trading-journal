import { MutationCache, QueryClient } from '@tanstack/react-query'
import { pushErrorToast } from './toastStore'

/** Every failed mutation shows an error toast, so no write can fail silently. */
export function createQueryClient() {
  return new QueryClient({
    mutationCache: new MutationCache({
      onError: (error) => pushErrorToast(error),
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
      },
    },
  })
}
