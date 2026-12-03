import { useEffect } from 'react'

import { clockIsLive, isoSeconds } from '@/components/orrery/orreryLink'
import { readLocation, replaceHash, subscribeLocation } from '@/lib/viewRoute'
import { simTimeAt, useOrreryClock } from '@/store/orreryClock'

import { parseSceneTime, withSceneTime } from './address'

/** A scrub is many clock changes in a row; the address is written once it settles. */
const CLOCK_SETTLE_MS = 400
/** How often the address follows a playing clock (#246). */
const PLAYING_WRITE_MS = 5000

/**
 * The scene time in the home's address (#382): `/#t=2012-08-25T00:00:00Z&place=mars`.
 *
 * - On load, and when the address is edited by hand, a `t` sets the clock, paused, as an old
 *   `/orrery/` link did. A `t` this hook wrote or applied itself is not applied again: a pick
 *   (`navigate`) keeps the address's `t` and must not pause a clock that has moved on.
 * - While the clock is not live the address carries its time, written with `replaceState` (never a
 *   new history entry, never per frame): after a change settles, and every few seconds while it
 *   plays. Live (real time, running) drops `t`.
 * - The renderer reads the clock through `ClockReader`; this hook is the only other reader and
 *   writer of the store for the address, through `viewRoute` only (ADR 0036).
 */
export function useSceneTime(): void {
  useEffect(() => {
    // The `t` last applied from the address or written to it, as the address spells it.
    let seen: string | null = null

    const read = () => {
      const want = parseSceneTime(readLocation().params)
      if (want === null || isoSeconds(want) === seen) return
      seen = isoSeconds(want)
      const clock = useOrreryClock.getState()
      // Pause first, then set: the clock must not run on between the two (#121).
      clock.pause()
      clock.setSimTime(want)
    }

    const write = () => {
      const { params } = readLocation()
      const wall = Date.now()
      const clock = useOrreryClock.getState()
      const t = clockIsLive(clock, wall) ? null : simTimeAt(clock, wall)
      const next = withSceneTime(params, t)
      seen = t === null ? null : isoSeconds(t)
      if (next !== params) replaceHash(next === '' ? '' : `#${next}`)
    }

    // Apply before the writer exists: a live store would strip the `t` it has not yet read.
    read()
    let settle: ReturnType<typeof setTimeout> | undefined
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
      clearTimeout(settle)
      clearInterval(interval)
      unsubscribeClock()
      unsubscribeAddress()
    }
  }, [])
}
