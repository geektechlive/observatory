import type { Aircraft, AircraftResponse } from '@/schemas/aircraft'

/**
 * Past this, aircraft positions are wrong, not just old, so the map drops them (#390). The server
 * stops serving them at the same age (`MAX_STALE_SECONDS`, functions/api/aircraft.ts); this covers
 * a tab left open through an outage, which keeps its last answer.
 */
const MAX_AGE_MS = 60 * 60_000

const NONE: Aircraft[] = []

/** The positions' age in ms, or null when there are none to show. */
export function aircraftAge(data: AircraftResponse | undefined, now: number): number | null {
  const age = now - Date.parse(data?.updatedAt ?? '')
  return age <= MAX_AGE_MS ? Math.max(0, age) : null
}

/** The aircraft to draw: none once they are too old. */
export function currentAircraft(data: AircraftResponse | undefined, now: number): Aircraft[] {
  return data && aircraftAge(data, now) !== null ? data.aircraft : NONE
}
