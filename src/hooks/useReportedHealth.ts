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
 *
 * Several callers can share one feed (the Earth layers call `useAurora(false)` beside the Aurora
 * tab's `useAurora(true)`). They share one query key, so they see the same answer and report the
 * same state. A caller with no answer (switched off, or not yet answered) reports `unknown`, which
 * is written only while the feed has no state, so it can never take a reported feed back to SYNCING.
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
