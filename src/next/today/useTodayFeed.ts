import { useState } from 'react'

import { useDonki } from '@/hooks/useDonki'
import { useEvents } from '@/hooks/useEvents'
import { useFireball } from '@/hooks/useFireball'
import { useLaunches } from '@/hooks/useLaunches'
import { useNeo } from '@/hooks/useNeo'
import { useNow } from '@/hooks/useNow'
import { usePeopleInSpace } from '@/hooks/usePeopleInSpace'
import { useQuakes } from '@/hooks/useQuakes'
import { useSentry } from '@/hooks/useSentry'
import { useSolarWind } from '@/hooks/useSolarWind'
import { useSpaceTrack } from '@/hooks/useSpaceTrack'
import { useSunMoon } from '@/hooks/useSunMoon'
import { toFeed } from '@/lib/voice'
import type { OrreryApproach } from '@/schemas/orreryNeo'

import { useFollow } from '../destination/followStore'
import { buildFeed, type FeedInput, type FeedItem, MAX_ITEMS } from './todayFeed'

const HOUR_MS = 3_600_000
/** The feed's own clock: ages and "in 3 h" move by the minute, and re-ranking is cheap. */
const TICK_MS = 60_000

export interface TodayFeed {
  /** The top `MAX_ITEMS` of `all`: what the hub, the handle's count and the scene layer use. */
  items: readonly FeedItem[]
  /** Every ranked item, for the hub's Expand (#309). */
  all: readonly FeedItem[]
  /** At least one source has answered, so an empty list means a quiet day, not a slow load. */
  ready: boolean
}

/**
 * The same list as before, when nothing in it changed: the pulse and the DSN layer depend on the
 * feed, and rebuilding it on every render (each query object is new each time) must not make them
 * start over. Items are small plain data, so comparing their text is cheap.
 */
function useStableItems(items: readonly FeedItem[]): readonly FeedItem[] {
  const text = JSON.stringify(items)
  const [kept, setKept] = useState({ text, items })
  // Derived state, set while rendering (as the ticker's arrival order is): React renders again at
  // once with the new list, and every render after it returns that same array.
  if (kept.text !== text) {
    setKept({ text, items })
    return items
  }
  return kept.items
}

/**
 * The ranked list as the hub reads it (#309): `all` for Expand and its first `MAX_ITEMS` as `items`
 * for the hub, the handle's count and the scene layer. Both are kept stable on their own, so a
 * change below the top eight (a tail item's age ticking, a low-rank item arriving) hands the pulse
 * and the DSN layer the same `items` array and they do not start over.
 */
export function useFeedLists(built: readonly FeedItem[]): Pick<TodayFeed, 'items' | 'all'> {
  const all = useStableItems(built)
  const items = useStableItems(all.slice(0, MAX_ITEMS))
  return { items, all }
}

/**
 * The Today hub's feed from the live sources (#287). It reads the hooks the ticker and the console
 * voice lines read (the same query keys, so no source is fetched twice), and the page's own
 * close approaches, handed over so the preview does not fetch `orrery-neo` itself. All the rules
 * are in `todayFeed.ts`; this only hands it the data.
 */
export function useTodayFeed(approaches: readonly OrreryApproach[]): TodayFeed {
  const quakes = useQuakes()
  const wind = useSolarWind()
  const donki = useDonki()
  const events = useEvents()
  const sentry = useSentry()
  const fireball = useFireball()
  const spacetrack = useSpaceTrack()
  const people = usePeopleInSpace()
  const launches = useLaunches()
  const sunMoon = useSunMoon()
  const neo = useNeo()
  const nowMs = useNow(TICK_MS).getTime()
  const followed = useFollow((s) => s.keys)

  const input: FeedInput = {
    nowMs,
    followed,
    quakes: quakes.data?.quakes ?? null,
    approaches: approaches.length > 0 ? approaches : null,
    reentries: spacetrack.data?.tip
      ? { list: spacetrack.data.tip.reentries, names: spacetrack.data.names }
      : null,
    wind: wind.data ? { kp: wind.data.currentKp, speedKmS: wind.data.windSpeed } : null,
    donki: donki.data ? { flares: donki.data.flares, cmes: donki.data.cmes } : null,
    events: events.data?.events ?? null,
    sentry: sentry.data?.data ?? null,
    fireballs: fireball.data?.data ?? null,
    voice: {
      people: toFeed(people, (d) => ({ count: d.number })),
      launch: toFeed(launches, (d) => {
        const next = d.result[0]
        const at = Date.parse(next?.t0 ?? next?.win_open ?? '')
        return {
          name: next?.name ?? null,
          hoursUntil: Number.isFinite(at) ? (at - nowMs) / HOUR_MS : null,
        }
      }),
      moon: toFeed(sunMoon, (d) => ({ phase: d.curPhase, illuminationPct: d.fracIllum })),
      neo: toFeed(neo, (d) => ({ countThisWeek: d.element_count })),
    },
  }
  const ready = [
    input.quakes,
    input.approaches,
    input.reentries,
    input.wind,
    input.donki,
    input.events,
    input.sentry,
    input.fireballs,
  ].some((part) => part !== null)
  return { ...useFeedLists(buildFeed(input, Infinity)), ready }
}
