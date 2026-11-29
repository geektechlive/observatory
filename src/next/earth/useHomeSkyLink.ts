import { useMemo, useSyncExternalStore } from 'react'

import type { SkyLink, SkyLinkState } from '@/lib/sky/skyLink'
import { subscribeLocation } from '@/lib/viewRoute'

const OPENED_BY_ORRERY = '\u0000orrery'

function openedByOrrery(): boolean {
  const state: unknown = window.history.state
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as { skyFrom?: unknown }).skyFrom === 'orrery'
  )
}

/** The hash plus the orrery's mark on the history entry: one string, so a snapshot is stable. */
export const withOrreryMark = (hash: string): string =>
  hash + (openedByOrrery() ? OPENED_BY_ORRERY : '')

/**
 * The sky link followed in the home address (preview only, #283): `snapshot` returns the hash with
 * the orrery's mark and `parse` turns it into the link; both module-level, so the store is stable.
 * The Sky console has its own copy of this in `useSkyLink.ts`, kept out of here so the classic
 * pages load none of the preview.
 */
export function useSkyLinkFrom(
  snapshot: () => string,
  parse: (hash: string) => SkyLink,
): SkyLinkState {
  const raw = useSyncExternalStore(subscribeLocation, snapshot, () => '')
  return useMemo(() => {
    const opened = raw.endsWith(OPENED_BY_ORRERY)
    const hash = opened ? raw.slice(0, -OPENED_BY_ORRERY.length) : raw
    return { ...parse(hash), fromOrrery: opened }
  }, [raw, parse])
}
