import { quakeStatus } from '@/lib/severity'
import type { Quake } from '@/schemas/quakes'

const DAY_MS = 24 * 3_600_000

/** M4.5 is where `quakeStatus` starts to watch (lib/severity.ts); the lead counts from there. */
export const NOTABLE_MAG = 4.5

export interface QuakeLead {
  /** Quakes in the last 24 hours. */
  recent: number
  /** Those at or above M4.5. */
  notable: number
  /** The strongest of the last 24 hours, or null when there was none rated. */
  strongest: Quake | null
}

/** The Quakes tab's numbers from the feed, at `now`: pure, so the lead is easy to check. */
export function quakeLead(quakes: readonly Quake[], now: number): QuakeLead {
  const recent = quakes.filter((q) => now - q.time <= DAY_MS)
  let strongest: Quake | null = null
  for (const q of recent) {
    if (q.mag !== null && (strongest === null || q.mag > (strongest.mag ?? -Infinity)))
      strongest = q
  }
  return {
    recent: recent.length,
    notable: recent.filter((q) => q.mag !== null && q.mag >= NOTABLE_MAG).length,
    strongest,
  }
}

const HOUR_MS = 3_600_000
const HOURS = 24

export interface HourBin {
  /** Quakes in this hour. */
  count: number
  /** A quake the site calls a hazard (`quakeStatus`, lib/severity.ts) fell in this hour. */
  hazard: boolean
}

/**
 * The last 24 hours as 24 hourly bins, the oldest first and the hour ending now last: how many
 * quakes fell in each, and which hours had a hazard-strength quake (#350, the spec's Quakes chart).
 * The threshold is `quakeStatus`'s, the one the table's red uses, so red means the same in both
 * (the spec mock said "an M5 or bigger"; severity.ts alone owns thresholds). A quake older than a
 * day or stamped in the future is left out; one unrated still counts. Pure.
 */
export function quakesPerHour(quakes: readonly Quake[], now: number): HourBin[] {
  const counts = new Array<number>(HOURS).fill(0)
  const hazard = new Array<boolean>(HOURS).fill(false)
  for (const q of quakes) {
    const age = now - q.time
    if (age < 0 || age > HOURS * HOUR_MS) continue
    const at = Math.max(0, HOURS - 1 - Math.floor(age / HOUR_MS))
    counts[at] = (counts[at] ?? 0) + 1
    if (q.mag !== null && quakeStatus(q.mag) === 'hazard') hazard[at] = true
  }
  return counts.map((count, i) => ({ count, hazard: hazard[i] === true }))
}

export type SortKey = 'mag' | 'depth' | 'time'

export const SORTS: readonly { key: SortKey; label: string }[] = [
  { key: 'mag', label: 'Magnitude' },
  { key: 'depth', label: 'Depth' },
  { key: 'time', label: 'Newest' },
]

/** Unrated quakes go last, whichever way the table is sorted. */
const sorters: Record<SortKey, (a: Quake, b: Quake) => number> = {
  mag: (a, b) => (b.mag ?? -Infinity) - (a.mag ?? -Infinity),
  depth: (a, b) => (b.depthKm ?? -Infinity) - (a.depthKm ?? -Infinity),
  time: (a, b) => b.time - a.time,
}

/** The quakes of the last 24 hours, sorted. Pure, so the order is easy to check. */
export function recentQuakes(quakes: readonly Quake[], now: number, sort: SortKey): Quake[] {
  return quakes.filter((q) => now - q.time <= DAY_MS).sort(sorters[sort])
}

/** A probability as a whole percent; never "0%" for a chance that is not zero. */
export function percent(p: number): string {
  return p > 0 && p < 0.005 ? '<1%' : `${String(Math.round(p * 100))}%`
}
