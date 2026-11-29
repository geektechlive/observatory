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
