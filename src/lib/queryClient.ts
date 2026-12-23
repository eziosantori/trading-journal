import { MutationCache, QueryClient } from '@tanstack/react-query'
import { pushErrorToast } from './toastStore'

/** Every failed mutation shows an error toast, so no write can fail silently. */
export function createQueryClient() {
  const client: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      onError: (error) => pushErrorToast(error),
      // Also after a failed or unknown-outcome write: the page may have changed anyway.
      onSettled: () => {
        for (const key of ['trades', 'dashboard', 'routine']) {
          void client.invalidateQueries({ queryKey: [key] })
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
      },
    },
  })
  return client
}
