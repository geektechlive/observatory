/**
 * Facts about Curiosity's latest weather reading that the feed does not state (#286). Its
 * `updatedAt` is when the Function fetched the file, not when the rover measured, so a reading months
 * old still looks fresh: the age comes from the reading's own Earth date.
 */
const DAY_MS = 86_400_000
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** The reading's date as UTC midnight, or null when it is not `YYYY-MM-DD`. */
function dateMs(date: string): number | null {
  const m = ISO_DATE.exec(date)
  if (!m) return null
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isFinite(ms) ? ms : null
}

/** Whole days from the reading's date to `now`, counted on the UTC calendar; null if unreadable. */
export function readingAge(date: string, now: number): number | null {
  const ms = dateMs(date)
  if (ms === null) return null
  const today = Math.floor(now / DAY_MS) * DAY_MS
  return Math.max(0, Math.round((today - ms) / DAY_MS))
}

/** "25 Aug 2026": the calendar date the feed names, whatever zone the browser is in. */
export function readingDate(date: string): string {
  const ms = dateMs(date)
  if (ms === null) return date
  return new Date(ms).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/**
 * Sunrise and sunset at Gale Crater are Mars local mean solar time ("06:46"), a clock on Mars. They
 * are kept as text and never read as a `Date`. Missing or a placeholder is null.
 */
export function solarTime(value: string | null): string | null {
  if (value === null) return null
  const text = value.trim()
  return text === '' || text === '--' ? null : text
}
