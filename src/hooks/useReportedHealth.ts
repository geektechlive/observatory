import { useEffect } from 'react'

import { evaluateSource, type SourceName, type SourceState } from '@/lib/health'
import { useUiStore } from '@/store/ui'

/**
 * The health of a feed fetched by a plain `useQuery` (no envelope): error when the query failed,
 * unknown until an answer arrives, otherwise its content contract (ADR 0004). No answer age is
 * passed: the one feed that needed it (Mars weather, whose `updatedAt` was the fetch time) is
 * retired (#267); a feed whose stamp is not its data's date would need the parameter back.
 */
export function sourceStateOf(
  name: SourceName,
  data: unknown,
  error: unknown,
  degraded = false,
): SourceState {
  if (error != null) return 'error'
  if (data === undefined) return 'unknown'
  return evaluateSource(name, data, { degraded, dataAgeSeconds: null })
}

/**
 * Reports a plain `useQuery` feed to `sourceHealth`, as `useSourceQuery` does for the rest (#308).
 * Without it the feed stays `unknown`, and a light that judges it reads SYNCING for ever.
 */
export function useReportedHealth(
  name: SourceName,
  data: unknown,
  error: unknown,
  degraded = false,
): void {
  useEffect(() => {
    const { setSourceHealth, sourceHealth } = useUiStore.getState()
    const state = sourceStateOf(name, data, error, degraded)
    if (state === 'unknown' && sourceHealth[name] !== undefined) return
    setSourceHealth(name, state)
  }, [name, data, error, degraded])
}
