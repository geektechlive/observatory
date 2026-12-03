/**
 * The Moon's principal phases, from Meeus, Astronomical Algorithms (2nd ed.), chapter 49, with the
 * periodic terms for the Moon's and Sun's anomalies, the argument of latitude and the node. The
 * fourteen planetary terms (each under 30 seconds) are left out, so a time is good to about a minute.
 * Pure arithmetic: the redesign's Moon stop lists the next phases from it because USNO's one-day
 * service names only the closest one (#286).
 */
export type PhaseName = 'New Moon' | 'First Quarter' | 'Full Moon' | 'Last Quarter'

export interface MoonPhase {
  phase: PhaseName
  /** UT, milliseconds since the epoch. */
  ms: number
}

const NAMES: readonly PhaseName[] = ['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter']
const SYNODIC_DAYS = 29.530588861
const UNIX_JD = 2440587.5
const DAY_MS = 86_400_000
/** TD minus UT, seconds, for 2026 (IERS, rounded): a phase's TD time is 69 s past its UT. */
const DELTA_T_S = 69
const RAD = Math.PI / 180

const sin = (deg: number) => Math.sin(deg * RAD)
const cos = (deg: number) => Math.cos(deg * RAD)

/**
 * The Julian Ephemeris Day of the phase numbered `k`: whole k is a new moon, k + 0.25 the first
 * quarter, k + 0.5 the full moon, k + 0.75 the last quarter, counted from the new moon of 2000 Jan 6.
 */
export function phaseJde(k: number): number {
  const t = k / 1236.85
  const t2 = t * t
  const t3 = t2 * t
  const t4 = t3 * t
  const jde =
    2451550.09766 + SYNODIC_DAYS * k + 0.00015437 * t2 - 0.00000015 * t3 + 0.00000000073 * t4
  const e = 1 - 0.002516 * t - 0.0000074 * t2
  const m = 2.5534 + 29.1053567 * k - 0.0000014 * t2 - 0.00000011 * t3
  const mp = 201.5643 + 385.81693528 * k + 0.0107582 * t2 + 0.00001238 * t3 - 0.000000058 * t4
  const f = 160.7108 + 390.67050284 * k - 0.0016118 * t2 - 0.00000227 * t3 + 0.000000011 * t4
  const om = 124.7746 - 1.56375588 * k + 0.0020672 * t2 + 0.00000215 * t3
  const e2 = e * e
  const quarter = Math.round((k % 1) * 4 + (k % 1 < 0 ? 4 : 0)) % 4

  if (quarter === 0 || quarter === 2) {
    const full = quarter === 2
    const c =
      (full ? -0.40614 : -0.4072) * sin(mp) +
      (full ? 0.17302 : 0.17241) * e * sin(m) +
      (full ? 0.01614 : 0.01608) * sin(2 * mp) +
      (full ? 0.01043 : 0.01039) * sin(2 * f) +
      (full ? 0.00734 : 0.00739) * e * sin(mp - m) +
      (full ? -0.00515 : -0.00514) * e * sin(mp + m) +
      (full ? 0.00209 : 0.00208) * e2 * sin(2 * m) +
      -0.00111 * sin(mp - 2 * f) +
      -0.00057 * sin(mp + 2 * f) +
      0.00056 * e * sin(2 * mp + m) +
      -0.00042 * sin(3 * mp) +
      0.00042 * e * sin(m + 2 * f) +
      0.00038 * e * sin(m - 2 * f) +
      -0.00024 * e * sin(2 * mp - m) +
      -0.00017 * sin(om)
    return jde + c
  }

  const c =
    -0.62801 * sin(mp) +
    0.17172 * e * sin(m) +
    -0.01183 * e * sin(mp + m) +
    0.00862 * sin(2 * mp) +
    0.00804 * sin(2 * f) +
    0.00454 * e * sin(mp - m) +
    0.00204 * e2 * sin(2 * m) +
    -0.0018 * sin(mp - 2 * f) +
    -0.0007 * sin(mp + 2 * f) +
    -0.0004 * sin(3 * mp) +
    -0.00034 * e * sin(2 * mp - m) +
    0.00032 * e * sin(m + 2 * f) +
    0.00032 * e * sin(m - 2 * f) +
    -0.00028 * e2 * sin(mp + 2 * m) +
    0.00027 * e * sin(2 * mp + m) +
    -0.00017 * sin(om)
  const w =
    0.00306 -
    0.00038 * e * cos(m) +
    0.00026 * cos(mp) -
    0.00002 * cos(mp - m) +
    0.00002 * cos(mp + m) +
    0.00002 * cos(2 * f)
  return jde + c + (quarter === 1 ? w : -w)
}

const toMs = (jde: number) => (jde - UNIX_JD) * DAY_MS - DELTA_T_S * 1000

/** The next `count` principal phases strictly after `afterMs`, soonest first, in UT. */
export function nextPhases(afterMs: number, count: number): MoonPhase[] {
  // Start a lunation early (k advances 1 per lunation) and walk forward past the date, in quarters.
  const kNow = (afterMs / DAY_MS + UNIX_JD - 2451550.09766) / SYNODIC_DAYS
  let step = Math.floor((kNow - 1) * 4)
  const out: MoonPhase[] = []
  // Bounded by count, not by the date: a NaN `afterMs` compares false for ever and once spun the
  // loop without end (#381). Every four steps pass a lunation, so count + 8 lunations is ample.
  const maxSteps = (count + 8) * 4
  for (let walked = 0; walked < maxSteps && out.length < count; walked += 1) {
    const ms = toMs(phaseJde(step / 4))
    if (ms > afterMs) {
      out.push({ phase: NAMES[((step % 4) + 4) % 4] ?? 'New Moon', ms })
    }
    step += 1
  }
  return out
}

/** "Tue 24 Nov, 08:53": the visitor's own day and time, in the zone their browser is in. */
export function formatPhaseTime(ms: number): string {
  // Built each call, not once: the zone is read when a formatter is made.
  const f = new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    f.formatToParts(ms).find((p) => p.type === type)?.value ?? ''
  return `${part('weekday')} ${part('day')} ${part('month')}, ${part('hour')}:${part('minute')}`
}
