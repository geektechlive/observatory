import { z } from 'zod'

import type { SolarScaleDay } from '../../src/schemas/solarActivity'

// NOAA's noaa-scales.json (#293). Keys are day offsets: 0 is observed now, 1 to 3 are the
// forecast, and 1 is the forecast for the SAME day as 0 (same DateStamp), not tomorrow.
// Observed days carry R/S/G `Scale`. Forecast days carry R `MinorProb`/`MajorProb` and S
// `Prob` (their `Scale` is null); forecast G is still a `Scale`. Every number is a string.
const Text = z.string().nullable().optional()
const RawDaySchema = z.object({
  DateStamp: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  R: z.object({ Scale: Text, MinorProb: Text, MajorProb: Text }).loose(),
  S: z.object({ Scale: Text, Prob: Text }).loose(),
  G: z.object({ Scale: Text }).loose(),
})
const RawScalesSchema = z.record(z.string(), z.unknown())

const OFFSETS = [0, 1, 2, 3]
const MAX_SCALE = 5
const MAX_PERCENT = 100
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** A NOAA numeric string within `[0, max]`, else null (absent, blank, garbled or out of range). */
function bounded(v: string | null | undefined, max: number): number | null {
  if (v === null || v === undefined || v.trim() === '') return null
  const n = Number(v)
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null
}

/** The weekday of a `YYYY-MM-DD` date. NOAA's days are UTC days, so it is read as UTC. */
function weekday(date: string): string {
  const t = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(t) ? date : (WEEKDAYS[new Date(t).getUTCDay()] ?? date)
}

/**
 * The column's own heading, so the client only shows it (#293): "Now" for the observed
 * day, "Today" for the forecast of that same day, otherwise the UTC weekday of its date.
 */
function columnLabel(offset: number, date: string, observedDate: string): string {
  if (offset === 0) return 'Now'
  return date === observedDate ? 'Today' : weekday(date)
}

/**
 * The scale days (offsets 0 to 3) from NOAA's feed, or null when offset 0 is missing or
 * malformed. A malformed later day is skipped, so one bad forecast day does not drop the
 * table. A scale or chance that is missing or out of range is null, never a calm 0.
 */
export function parseScales(raw: unknown): SolarScaleDay[] | null {
  const record = RawScalesSchema.safeParse(raw)
  if (!record.success) return null
  const now = RawDaySchema.safeParse(record.data['0'])
  if (!now.success) return null
  const observedDate = now.data.DateStamp

  const out: SolarScaleDay[] = []
  for (const offset of OFFSETS) {
    const day = offset === 0 ? now : RawDaySchema.safeParse(record.data[String(offset)])
    if (!day.success) continue
    const { DateStamp, R, S, G } = day.data
    out.push({
      offset,
      date: DateStamp,
      label: columnLabel(offset, DateStamp, observedDate),
      forecast: offset > 0,
      r: bounded(R.Scale, MAX_SCALE),
      s: bounded(S.Scale, MAX_SCALE),
      g: bounded(G.Scale, MAX_SCALE),
      rMinorProb: bounded(R.MinorProb, MAX_PERCENT),
      rMajorProb: bounded(R.MajorProb, MAX_PERCENT),
      sProb: bounded(S.Prob, MAX_PERCENT),
    })
  }
  return out
}
