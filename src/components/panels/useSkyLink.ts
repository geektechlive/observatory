import { useMemo, useSyncExternalStore } from 'react'

import { parseSkyLink, type SkyLinkState } from '@/lib/sky/skyLink'
import { readLocation, subscribeLocation } from '@/lib/viewRoute'

export type { SkyLinkState }

const OPENED_BY_ORRERY = '\u0000orrery'

function fromOrrery(): boolean {
  const state: unknown = window.history.state
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as { skyFrom?: unknown }).skyFrom === 'orrery'
  )
}

/** The address, and whether the orrery wrote it: one string, so the store snapshot is stable. */
const read = () =>
  (readLocation().view === 'sky' ? window.location.hash : '') +
  (fromOrrery() ? OPENED_BY_ORRERY : '')

/**
 * The sky view's link (`/sky/#target=…&t=…`, lib/sky/skyLink.ts), read from the address.
 * The address is the state: a Tonight row, the orrery's inspector and a pasted link all
 * open the view by writing it, and useHashView keeps these two params while on Sky.
 */
export function useSkyLink(): SkyLinkState {
  const raw = useSyncExternalStore(subscribeLocation, read, () => '')
  return useMemo(() => {
    const opened = raw.endsWith(OPENED_BY_ORRERY)
    const hash = opened ? raw.slice(0, -OPENED_BY_ORRERY.length) : raw
    return { ...parseSkyLink(hash), fromOrrery: opened }
  }, [raw])
}
