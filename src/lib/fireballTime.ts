/**
 * CNEOS writes a fireball's time as "2026-10-04 03:14:45": UTC, with no zone named. `new Date()` on
 * that string reads it as the browser's local time, so the same fireball showed hours off for anyone
 * west or east of Greenwich. These read it as UTC. In `format.ts` the console's list still does not
 * (it is unchanged on purpose, #286).
 */
const HAS_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/i
const HOUR = 3_600_000
const DAY = 24 * HOUR

/** Milliseconds since the epoch for a CNEOS time, read as UTC; NaN for text that is not a time. */
export function fireballMs(date: string): number {
  const iso = date.trim().replace(' ', 'T')
  return Date.parse(HAS_ZONE.test(iso) ? iso : `${iso}Z`)
}

/** "2026-10-04 03:14 UTC", the same minute whatever zone the browser is in. */
export function fireballDateUtc(date: string): string {
  const t = fireballMs(date)
  return Number.isFinite(t)
    ? `${new Date(t).toISOString().slice(0, 16).replace('T', ' ')} UTC`
    : date
}

/** "6h ago", "2d ago" or "just now": how long since the fireball, in whole days or hours. */
export function fireballRelative(date: string, now = Date.now()): string {
  const t = fireballMs(date)
  if (!Number.isFinite(t)) return date
  const diff = Math.max(0, now - t)
  if (diff >= DAY) return `${String(Math.floor(diff / DAY))}d ago`
  if (diff >= HOUR) return `${String(Math.floor(diff / HOUR))}h ago`
  return 'just now'
}
