import type { QueryClient, QueryPersister } from '@tanstack/react-query'

import { onRevalidating, runAsQuery } from '@/lib/api/client'

/**
 * How long to wait after an old answer before asking again (#83). The server's background
 * refresh gives up by fetchUpstream's 8 s deadline, so by then the fresh copy, or the
 * STALE marking of a failed refresh, is in its cache.
 */
export const REVALIDATE_REFETCH_MS = 10_000

/**
 * Returns a notifier that runs `refetch` once, `delayMs` after the first notification, with
 * every query hash notified in that window. A notification with no hash arms nothing. A cold page load gets several old answers at
 * once; they share one timer and one refetch (#83).
 */
export function refetchOnceAfter(
  refetch: (queryHashes: ReadonlySet<string>) => void,
  delayMs = REVALIDATE_REFETCH_MS,
): (queryHash?: string | null) => void {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending = new Set<string>()
  return (queryHash) => {
    // An old answer with no query behind it has nothing to re-ask: arm no timer.
    if (queryHash == null) return
    pending.add(queryHash)
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      const hashes = pending
      pending = new Set()
      refetch(hashes)
    }, delayMs)
  }
}

/**
 * Ask the feeds that answered with an old copy again, once the server's fresh copy has
 * landed (#83). Only those: a feed that answered fresh would download again for nothing
 * (#335). Not the on-demand JPL lookups (`jpl-lookup*` keys): a span past its 24 h cache can
 * answer REVALIDATING, but its old answer is still valid data, and a re-ask can spend the
 * JPL queue's daily budget (#215: every revalidation re-asked a shown lookup's span and its
 * dense span).
 */
export function revalidateFeeds(
  client: QueryClient,
  queryHashes: ReadonlySet<string>,
): Promise<void> {
  return client.invalidateQueries({
    refetchType: 'active',
    predicate: (q) =>
      queryHashes.has(q.queryHash) && !String(q.queryKey[0]).startsWith('jpl-lookup'),
  })
}

/** Every query's `queryFn` runs as that query, so `apiFetch` can say who got an old answer. */
const attributeToQuery: QueryPersister = (queryFn, context, query) =>
  runAsQuery(query.queryHash, () => queryFn(context))

/** Ask again after an old answer (#83, #335): wired once, in main.tsx. */
export function installRevalidation(client: QueryClient): void {
  const defaults = client.getDefaultOptions()
  client.setDefaultOptions({
    ...defaults,
    queries: {
      ...defaults.queries,
      persister: attributeToQuery,
      // A persister with no networkMode makes every query offlineFirst (query-core's
      // defaultQueryOptions): offline visitors would get an error, not a paused query.
      networkMode: defaults.queries?.networkMode ?? 'online',
    },
  })
  onRevalidating(
    refetchOnceAfter((queryHashes) => {
      void revalidateFeeds(client, queryHashes)
    }),
  )
}
