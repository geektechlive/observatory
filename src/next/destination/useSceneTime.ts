import { useEffect } from 'react'

import { clockIsLive, isoSeconds } from '@/components/orrery/orreryLink'
import { readLocation, replaceHash, subscribeLocation } from '@/lib/viewRoute'
import { simTimeAt, useOrreryClock } from '@/store/orreryClock'

import { parseSceneTime, withSceneTime } from './address'

/** A scrub is many clock changes in a row; the address is written once it settles. */
const CLOCK_SETTLE_MS = 400
/** How often the address follows a playing clock (#246). */
const PLAYING_WRITE_MS = 5000
/** A history traversal's popstate and the hashchange it brings arrive within this. */
const TRAVERSAL_MS = 1000

/**
 * The `t` last applied from the address or written to it, as the address spells it. Module-level,
 * not per mount: a remount of the address component must not re-apply a stale `t` and pause a
 * running clock.
 */
let seen: string | null = null

/** For tests: a fresh page has seen no `t`. */
export function forgetSceneTime(): void {
  seen = null
}

/**
 * The scene time in the home's address (#382): `/#t=2012-08-25T00:00:00Z&place=mars`.
 *
 * - On load, and when the address is edited by hand (a hash change that adds a history entry,
 *   which a traversal does not: `popstate` and `hashchange` alone cannot tell them apart), a
 *   `t` sets the clock, paused, as an old `/orrery/` link did, and the address is rewritten with
 *   the value as applied (clamped, to the second). A `t` this hook wrote or applied itself is not
 *   applied again: a pick (`navigate`) keeps the address's `t` and must not pause a clock that
 *   has moved on.
 * - Back and Forward move between places only. Every pick copies the current `t` into its history
 *   entry, so an older entry's `t` is stale; applying it would pull a visitor who pressed Live out
 *   of live time. A traversal keeps the clock and rewrites the address to say what it is.
 * - A `t` deleted by hand is ignored: the clock stays, and the next write puts it back.
 * - While the clock is not live the address carries its time, written with `replaceState` (never a
 *   new history entry, never per frame): after a change settles, and every few seconds while it
 *   plays. Live (real time, running) drops `t`.
 * - The renderer reads the clock through `ClockReader`. This hook writes the store only when the
 *   address brings a `t` (the time bar, `GoToDate.tsx` and the guide's apply path in
 *   `useOrreryLink.ts` write it too, for the visitor); it is the only code that reads or writes
 *   the address's `t`, and only through `viewRoute` (ADR 0036).
 */
export function useSceneTime(): void {
  useEffect(() => {
    let settle: ReturnType<typeof setTimeout> | undefined
    // The address at the last popstate: the hashchange that follows a traversal shows the same one.
    let traversed: string | null = null
    let traversedTimer: ReturnType<typeof setTimeout> | undefined
    // How many history entries there were when the address was last read: a push adds one.
    let entries = window.history.length

    const write = () => {
      const { params } = readLocation()
      const wall = Date.now()
      const clock = useOrreryClock.getState()
      const t = clockIsLive(clock, wall) ? null : simTimeAt(clock, wall)
      const next = withSceneTime(params, t)
      seen = t === null ? null : isoSeconds(t)
      if (next !== params) replaceHash(next === '' ? '' : `#${next}`)
    }

    const read = () => {
      if (traversed !== null && traversed === window.location.href) {
        write() // a traversal: the clock stays and the address follows it
        return
      }
      traversed = null
      entries = window.history.length
      const { params } = readLocation()
      const want = parseSceneTime(params)
      if (want === null || isoSeconds(want) === seen) return
      seen = isoSeconds(want)
      const clock = useOrreryClock.getState()
      // Pause first, then set: the clock must not run on between the two (#121).
      clock.pause()
      clock.setSimTime(want)
      // Say what was applied: a year 9999 is the clock's last day, a bare date a whole moment.
      const next = withSceneTime(params, want)
      if (next !== params) replaceHash(`#${next}`)
    }

    const onPopState = () => {
      // A hand-typed hash raises popstate too (Chromium, checked), but adds an entry; a traversal
      // moves along the entries there are. At the browser's cap (50) a typed edit adds none and
      // reads as a traversal: ignored, and the address is rewritten to the clock (the safe side).
      if (window.history.length !== entries) return
      traversed = window.location.href
      clearTimeout(traversedTimer)
      traversedTimer = setTimeout(() => {
        traversed = null
      }, TRAVERSAL_MS)
    }

    // Registered before `subscribeLocation`'s own popstate handler, so the flag is up when it reads.
    window.addEventListener('popstate', onPopState)
    // Apply before the writer exists: a live store would strip the `t` it has not yet read.
    read()
    const unsubscribeClock = useOrreryClock.subscribe(() => {
      clearTimeout(settle)
      settle = setTimeout(write, CLOCK_SETTLE_MS)
    })
    // The store does not change while it plays, so the address would keep the moment Play was
    // pressed: rewrite it every few seconds.
    const interval = setInterval(() => {
      if (useOrreryClock.getState().playing) write()
    }, PLAYING_WRITE_MS)
    const unsubscribeAddress = subscribeLocation(read)
    return () => {
      window.removeEventListener('popstate', onPopState)
      clearTimeout(settle)
      clearTimeout(traversedTimer)
      clearInterval(interval)
      unsubscribeClock()
      unsubscribeAddress()
    }
  }, [])
}
