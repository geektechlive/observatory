import type { OrreryApproach } from '@/schemas/orreryNeo'

/**
 * The Near Earth stop's list of the orrery's close approaches (#286): JPL's CAD list, placed by
 * Horizons, the same objects the orrery draws round Earth. Plain functions, so a test can check them
 * in any zone. The constants are the orrery's own (`src/lib/orrery/units.ts`, pinned by a test): that
 * file is the orrery's chunk, and an import of it here would split it into one the classic page loads.
 */
export const AU_KM = 149_597_870.7
export const LD_KM = 384_400

/** Rows beside the panel; Expand lists every approach. */
export const APPROACH_ROWS = 6

/** The miss distance in lunar distances: two decimals under 10, one above. */
export function lunarDistance(au: number): string {
  const ld = (au * AU_KM) / LD_KM
  return ld < 10 ? ld.toFixed(2) : ld.toFixed(1)
}

/** CAD's time of closest approach ("2026-11-30T04:12:00.000Z" or "2026-Nov-30 04:12") as written, in UTC. */
export function approachUtc(iso: string): string {
  return `${iso.slice(0, 16).replace('T', ' ')} UTC`
}

/** JPL's full name; a bare provisional designation loses its brackets: "(2026 UE2)" is "2026 UE2". */
export const approachName = (a: OrreryApproach): string =>
  /^\(([^()]*)\)$/.exec(a.name.trim())?.[1] ?? a.name.trim()

/** Closest first: how near each comes is what the list is for. */
export function byMissDistance(approaches: readonly OrreryApproach[]): OrreryApproach[] {
  return [...approaches].sort((a, b) => a.closeApproach.distAu - b.closeApproach.distAu)
}

/** Whether the orrery has a position for it (Horizons answered): only then can a pick fly to it. */
export const canFlyTo = (a: OrreryApproach): boolean => a.fine !== null
