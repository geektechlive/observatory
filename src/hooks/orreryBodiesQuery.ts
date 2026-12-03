import type { QueryClient } from '@tanstack/react-query'

import { fetchOrreryBodiesEnvelope } from '@/lib/api/orreryBodies'

const HALF_HOUR = 30 * 60 * 1000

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
  // A failure is not lost: the page's hook finds the query in error and asks again (with the
  // app's retry rules), so nothing is thrown here.
  client.query(orreryBodiesQuery).catch(() => undefined)
}
