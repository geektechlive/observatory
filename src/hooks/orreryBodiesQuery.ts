import type { QueryClient } from '@tanstack/react-query'

import { fetchOrreryBodiesEnvelope } from '@/lib/api/orreryBodies'

export const HALF_HOUR = 30 * 60 * 1000

/**
 * The orrery's craft, Earth and Moon (#93) as a query: one definition for the page's hook
 * (`useOrreryBodies`) and for the early request below, so both name the same cache entry and
 * the page reuses the answer instead of asking again.
 */
export const orreryBodiesQuery = {
  queryKey: ['orrery-bodies'],
  queryFn: fetchOrreryBodiesEnvelope,
  staleTime: HALF_HOUR,
} as const

/**
 * Start the craft request now (#334). The preview home waits for it before its first visible
 * frame, and it used to start only when `OrreryPage` ran, a network hop after the orrery's
 * chunks were first asked for. main.tsx calls this beside the chunk prefetch; `useOrreryBodies`
 * then joins the request in flight, or takes the settled answer. The fetcher calls `apiFetch`
 * before its first `await` (#335), so an old answer still re-asks this query.
 *
 * This file imports the fetcher and its schema only, no orrery code: it is in the first load
 * (check-bundle's `entry-has-no-orrery`).
 */
export function prefetchOrreryBodies(client: QueryClient): void {
  // `query` (like `fetchQuery`) forces `retry: false` only when `retry` is still undefined after
  // the client's defaults (query-core 5.108.4, queryClient.ts:619 and :669). main.tsx sets
  // `retry: defaultRetry`, so this early call retries by the app's rules: 1, 2, 4 s after a 5xx
  // or a dropped connection, 61 s after a 429 or the server's 60 s negative entry, and never for
  // a 400, a 500 or a contract error (useSourceQuery.ts). The page's hook joins the same fetch,
  // retries included, so a failure makes no second request chain. Only when every retry has
  // failed does the query rest in error; a hook that mounts after that asks once more
  // (`retryOnMount`). Nothing is thrown here.
  client.query(orreryBodiesQuery).catch(() => undefined)
}
