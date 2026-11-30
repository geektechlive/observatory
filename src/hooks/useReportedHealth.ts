import { useEffect } from 'react'

import { evaluateSource, type SourceName, type SourceState } from '@/lib/health'
import { useUiStore } from '@/store/ui'

/**
 * The health of a feed fetched by a plain `useQuery` (no envelope): error when the query failed,
 * unknown until an answer arrives, otherwise its content contract and, when `ageOf` can tell how
 * old the answer is in seconds, the source's age limit (ADR 0004). A feed whose own `updatedAt` is
 * the fetch time passes an `ageOf` that reads the date the data is about, or it reads fresh for ever.
 */
export function sourceStateOf<T>(
  name: SourceName,
  data: T | undefined,
  error: unknown,
  ageOf?: (data: T) => number | null,
): SourceState {
  if (error != null) return 'error'
  if (data === undefined) return 'unknown'
  const dataAgeSeconds = ageOf ? ageOf(data) : null
  return evaluateSource(name, data, { degraded: false, dataAgeSeconds })
}

/**
 * Reports a plain `useQuery` feed to `sourceHealth`, as `useSourceQuery` does for the rest (#308).
 * Without it the feed stays `unknown`, and a light that judges it reads SYNCING for ever.
 * `ageOf` must be a stable function (module level), or the report reruns every render.
 */
export function useReportedHealth<T>(
  name: SourceName,
  data: T | undefined,
  error: unknown,
  ageOf?: (data: T) => number | null,
): void {
  useEffect(() => {
    const { setSourceHealth, sourceHealth } = useUiStore.getState()
    const state = sourceStateOf(name, data, error, ageOf)
    if (state === 'unknown' && sourceHealth[name] !== undefined) return
    setSourceHealth(name, state)
  }, [name, data, error, ageOf])
}
