/** NOAA's Kp times ("2026-11-29T18:00:00") name no zone but are UTC; `Date.parse` would read local. */
const HAS_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/i

/** "2026-11-29 18:00 UTC" for a NOAA time, in UTC whatever zone the browser is in. */
export function kpTimeUtc(iso: string): string {
  const t = Date.parse(HAS_ZONE.test(iso) ? iso : `${iso}Z`)
  return Number.isFinite(t)
    ? `${new Date(t).toISOString().slice(0, 16).replace('T', ' ')} UTC`
    : iso
}
