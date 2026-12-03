/**
 * The Sun and Moon's rise, set and twilight times worked out in the browser (#381), for when
 * `/api/sun-moon` cannot reach USNO. It answers in the same shape as the endpoint, so a consumer
 * never branches on where the numbers came from; `computed: true` is the one difference.
 *
 * The Sun is Meeus (Astronomical Algorithms, 2nd ed.) chapter 25's low-accuracy position, the Moon
 * chapter 47's series cut to its larger terms (about 0.01 degree). Rise and set are altitude
 * crossings found by sampling the local day and bisecting; times are rounded to the minute like
 * USNO's. Measured against pinned USNO answers the times agree within two minutes
 * (tests/unit/sun-moon-compute.test.ts).
 *
 * Loaded by dynamic import from `fetchSunMoon` only, so it stays out of the first load.
 */
import { nextPhases } from '@/lib/moonPhases'
import type { SunMoon } from '@/schemas/sunMoon'

export interface ComputeQuery {
  lat: number
  lon: number
  /** Hours east of UTC, as sent to the endpoint. Never the browser's own zone. */
  tz: number
  /** YYYY-MM-DD, the local date at `tz`. */
  date: string
}

const RAD = Math.PI / 180
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const MINUTE_MS = 60_000
const UNIX_JD = 2440587.5
const J2000 = 2451545
/** TD minus UT for 2026, seconds (the same figure moonPhases.ts uses). */
const DELTA_T_S = 69
const SAMPLE_MS = 10 * MINUTE_MS
const AU_KM = 149_597_870.7
/** Altitude of the Sun's centre at rise and set: 34' of refraction and 16' of radius. */
const SUN_H0 = -0.8333
const CIVIL_H0 = -6
/** The Moon's rise and set altitude is 0.7275 of its horizontal parallax less 34' of refraction. */
const MOON_PARALLAX_FACTOR = 0.7275
const REFRACTION_DEG = 34 / 60
const EARTH_RADIUS_KM = 6378.14
/** Dates are YYYY-MM-DD; the endpoint takes a zone in [-12, 14]. */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const MIN_TZ = -12
const MAX_TZ = 14

const sin = (deg: number) => Math.sin(deg * RAD)
const cos = (deg: number) => Math.cos(deg * RAD)
const norm360 = (deg: number) => ((deg % 360) + 360) % 360
const norm180 = (deg: number) => norm360(deg + 180) - 180

interface Equatorial {
  ra: number
  dec: number
  /** Ecliptic longitude, degrees. */
  lambda: number
  /** Ecliptic latitude, degrees (0 for the Sun). */
  beta: number
  /** Distance, km. */
  distKm: number
}

function centuries(ms: number): number {
  return (ms / DAY_MS + UNIX_JD - J2000 + DELTA_T_S / 86400) / 36525
}

function meanObliquity(t: number, omega: number): number {
  return 23.439291 - 0.0130042 * t + 0.00256 * cos(omega)
}

function toEquatorial(lambda: number, beta: number, eps: number) {
  const ra = norm360(
    Math.atan2(sin(lambda) * cos(eps) - Math.tan(beta * RAD) * sin(eps), cos(lambda)) / RAD,
  )
  const dec = Math.asin(sin(beta) * cos(eps) + cos(beta) * sin(eps) * sin(lambda)) / RAD
  return { ra, dec }
}

export function sunPosition(ms: number): Equatorial {
  const t = centuries(ms)
  const l0 = 280.46646 + 36000.76983 * t
  const m = 357.52911 + 35999.05029 * t
  const c = (1.914602 - 0.004817 * t) * sin(m) + 0.019993 * sin(2 * m) + 0.000289 * sin(3 * m)
  const omega = 125.04 - 1934.136 * t
  const lambda = norm360(l0 + c - 0.00569 - 0.00478 * sin(omega))
  const eps = meanObliquity(t, omega)
  const e = 0.016708634 - 0.000042037 * t
  const nu = m + c
  const distKm = (AU_KM * 1.000001018 * (1 - e * e)) / (1 + e * cos(nu))
  return { ...toEquatorial(lambda, 0, eps), lambda, beta: 0, distKm }
}

/** Meeus table 47.A rows: D, M, M', F multipliers, then the sine (or cosine) coefficient. */
type Term = readonly [number, number, number, number, number]

const LONGITUDE_TERMS: readonly Term[] = [
  [0, 0, 1, 0, 6288774],
  [2, 0, -1, 0, 1274027],
  [2, 0, 0, 0, 658314],
  [0, 0, 2, 0, 213618],
  [0, 1, 0, 0, -185116],
  [0, 0, 0, 2, -114332],
  [2, 0, -2, 0, 58793],
  [2, -1, -1, 0, 57066],
  [2, 0, 1, 0, 53322],
  [2, -1, 0, 0, 45758],
  [0, 1, -1, 0, -40923],
  [1, 0, 0, 0, -34720],
  [0, 1, 1, 0, -30383],
  [2, 0, 0, -2, 15327],
  [0, 0, 1, 2, -12528],
  [0, 0, 1, -2, 10980],
  [4, 0, -1, 0, 10675],
  [0, 0, 3, 0, 10034],
  [4, 0, -2, 0, 8548],
  [2, 1, -1, 0, -7888],
  [2, 1, 0, 0, -6766],
  [1, 0, -1, 0, -5163],
  [1, 1, 0, 0, 4987],
  [2, -1, 1, 0, 4036],
  [2, 0, 2, 0, 3994],
  [4, 0, 0, 0, 3861],
  [2, 0, -3, 0, 3665],
  [0, 1, -2, 0, -2689],
  [2, 0, -1, 2, -2602],
  [2, -1, -2, 0, 2390],
  [1, 0, 1, 0, -2348],
  [2, -2, 0, 0, 2236],
  [0, 1, 2, 0, -2120],
  [0, 2, 0, 0, -2069],
  [2, -2, -1, 0, 2048],
]

const LATITUDE_TERMS: readonly Term[] = [
  [0, 0, 0, 1, 5128122],
  [0, 0, 1, 1, 280602],
  [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573],
  [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216],
  [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200],
  [2, 1, 0, -1, -3359],
]

const DISTANCE_TERMS: readonly Term[] = [
  [0, 0, 1, 0, -20905355],
  [2, 0, -1, 0, -3699111],
  [2, 0, 0, 0, -2955968],
  [0, 0, 2, 0, -569925],
  [0, 1, 0, 0, 48888],
  [0, 0, 0, 2, -3149],
  [2, 0, -2, 0, 246158],
  [2, -1, -1, 0, -152138],
  [2, 0, 1, 0, -170733],
  [2, -1, 0, 0, -204586],
  [0, 1, -1, 0, -129620],
  [1, 0, 0, 0, 108743],
  [0, 1, 1, 0, 104755],
  [2, 0, 0, -2, 10321],
  [0, 0, 1, -2, 79661],
  [4, 0, -1, 0, -34782],
  [0, 0, 3, 0, -23210],
  [4, 0, -2, 0, -21636],
  [2, 1, -1, 0, 24208],
  [2, 1, 0, 0, 30824],
  [1, 0, -1, 0, -8379],
  [1, 1, 0, 0, -16675],
  [2, -1, 1, 0, -12831],
  [2, 0, 2, 0, -10445],
  [4, 0, 0, 0, -11650],
  [2, 0, -3, 0, 14403],
]

export function moonPosition(ms: number): Equatorial {
  const t = centuries(ms)
  const lp = 218.3164477 + 481267.88123421 * t - 0.0015786 * t * t
  const d = 297.8501921 + 445267.1114034 * t - 0.0018819 * t * t
  const m = 357.5291092 + 35999.0502909 * t
  const mp = 134.9633964 + 477198.8675055 * t + 0.0087414 * t * t
  const f = 93.272095 + 483202.0175233 * t - 0.0036539 * t * t
  const a1 = 119.75 + 131.849 * t
  const a2 = 53.09 + 479264.29 * t
  const a3 = 313.45 + 481266.484 * t
  const e = 1 - 0.002516 * t - 0.0000074 * t * t

  const sum = (terms: readonly Term[], fn: (deg: number) => number): number =>
    terms.reduce((acc, [td, tm, tmp, tf, coeff]) => {
      const eFactor = Math.abs(tm) === 1 ? e : Math.abs(tm) === 2 ? e * e : 1
      return acc + coeff * eFactor * fn(td * d + tm * m + tmp * mp + tf * f)
    }, 0)

  const sigmaL = sum(LONGITUDE_TERMS, sin) + 3958 * sin(a1) + 1962 * sin(lp - f) + 318 * sin(a2)
  const sigmaB =
    sum(LATITUDE_TERMS, sin) -
    2235 * sin(lp) +
    382 * sin(a3) +
    175 * sin(a1 - f) +
    175 * sin(a1 + f) +
    127 * sin(lp - mp) -
    115 * sin(lp + mp)
  const sigmaR = sum(DISTANCE_TERMS, cos)

  const omega = 125.04 - 1934.136 * t
  const lambda = norm360(lp + sigmaL / 1e6)
  const beta = sigmaB / 1e6
  const distKm = 385000.56 + sigmaR / 1000
  return { ...toEquatorial(lambda, beta, meanObliquity(t, omega)), lambda, beta, distKm }
}

/** Greenwich mean sidereal time, degrees. Nutation (under a second of time) is left out. */
function gmst(ms: number): number {
  const d = ms / DAY_MS + UNIX_JD - J2000
  return norm360(280.46061837 + 360.98564736629 * d)
}

function altitude(body: Equatorial, ms: number, lat: number, lon: number): number {
  const h = gmst(ms) + lon - body.ra
  return Math.asin(sin(lat) * sin(body.dec) + cos(lat) * cos(body.dec) * cos(h)) / RAD
}

interface Crossings {
  rise: number | null
  set: number | null
}

/** First rising and first setting crossing of `h0` in [startMs, endMs). */
function crossings(
  altOf: (ms: number) => number,
  h0: number,
  startMs: number,
  endMs: number,
): Crossings {
  const out: Crossings = { rise: null, set: null }
  let prevMs = startMs
  let prev = altOf(prevMs) - h0
  // Counted, not compared against `endMs`: a time that is NaN must never keep a loop alive.
  const steps = Math.ceil((endMs - startMs) / SAMPLE_MS)
  for (let n = 1; n <= steps && (out.rise === null || out.set === null); n += 1) {
    const ms = startMs + n * SAMPLE_MS
    const cur = altOf(ms) - h0
    if (prev < 0 !== cur < 0) {
      const rising = cur >= 0
      let lo = prevMs
      let hi = ms
      for (let i = 0; i < 24; i += 1) {
        const mid = (lo + hi) / 2
        if (altOf(mid) - h0 < 0 === prev < 0) lo = mid
        else hi = mid
      }
      const found = (lo + hi) / 2
      if (found < endMs) {
        if (rising && out.rise === null) out.rise = found
        if (!rising && out.set === null) out.set = found
      }
    }
    prevMs = ms
    prev = cur
  }
  return out
}

/** The Sun's upper transit nearest `guessMs`: where its hour angle crosses zero. */
function sunTransit(guessMs: number, lon: number): number {
  let ms = guessMs
  for (let i = 0; i < 4; i += 1) {
    const h = norm180(gmst(ms) + lon - sunPosition(ms).ra)
    ms -= (h / 15) * HOUR_MS
  }
  return ms
}

/**
 * The Sun's upper transit for the local day that starts at `startMs`, in a zone `tz` hours ahead.
 * The Newton solve starts at that local date's mean solar noon: local noon, moved by how far the
 * longitude's own zone (lon / 15 hours) is from `tz`, taken the short way round the clock.
 * Starting from the UTC date's noon, or from an unwrapped difference, put Samoa (UTC+13 at
 * 171.76W) a whole day out.
 */
export function localSunTransit(startMs: number, tz: number, lon: number): number {
  // lon / 15 and tz are both hours from UTC but can sit a day apart (-11.45 and +13): wrap the
  // difference into [-12, 12) so it is the real offset from the zone's own meridian.
  const offsetHours = ((((lon / 15 - tz + 12) % 24) + 24) % 24) - 12
  return sunTransit(startMs + 12 * HOUR_MS - offsetHours * HOUR_MS, lon)
}

/**
 * "HH:MM" on the clock `tz` hours ahead of UTC, rounded to the nearest minute like USNO's, except
 * that a time within 30 s of the next local midnight is floored so it stays on its own day
 * (23:59:40 reads 23:59, never 00:00 of the day it was computed for).
 */
export function formatLocal(ms: number | null, tz: number): string | null {
  if (ms === null) return null
  const local = ms + tz * HOUR_MS
  const rounded = Math.round(local / MINUTE_MS)
  const sameDay = Math.floor((rounded * MINUTE_MS) / DAY_MS) === Math.floor(local / DAY_MS)
  const minutes = sameDay ? rounded : Math.floor(local / MINUTE_MS)
  const d = new Date(minutes * MINUTE_MS)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

function formatLocalDate(ms: number, tz: number): string {
  const d = new Date(ms + tz * HOUR_MS)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${String(d.getUTCFullYear())}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

/**
 * USNO's `curphase` word from the whole-percent illumination at local noon. USNO does not publish
 * its rule; this one is fitted to the 15 pinned answers (tests/unit/fixtures/usno-*.json: New,
 * Full and Third Quarter days, a 49% boundary day and ordinary ones) and every one agrees. 0 is
 * New Moon, 100 Full Moon, 50 a quarter (First when waxing, and "Third" when waning, which is
 * USNO's `curphase` word where its `closestphase` says "Last Quarter"), else Crescent below 50,
 * Gibbous above. A disagreeing USNO answer becomes a new fixture before this changes.
 *
 * Its limit: the name flips on a one-point illumination error at 0, 50 or 100. Our Moon series is
 * good to a point or so, so on those three days the name can be the neighbouring one ("Waxing
 * Gibbous" for a Full Moon day, say) while the percentage is still right.
 */
function phaseName(fracIllum: number, waxing: boolean): string {
  if (fracIllum === 0) return 'New Moon'
  if (fracIllum === 100) return 'Full Moon'
  if (fracIllum === 50) return waxing ? 'First Quarter' : 'Third Quarter'
  return `${waxing ? 'Waxing' : 'Waning'} ${fracIllum < 50 ? 'Crescent' : 'Gibbous'}`
}

function phaseAt(ms: number, tz: number) {
  const sun = sunPosition(ms)
  const moon = moonPosition(ms)
  const elongation = norm360(moon.lambda - sun.lambda)
  const psi = Math.acos(cos(moon.beta) * cos(elongation)) / RAD
  const i = Math.atan2(sun.distKm * sin(psi), moon.distKm - sun.distKm * cos(psi)) / RAD
  const fracIllum = Math.round(((1 + cos(i)) / 2) * 100)
  const waxing = elongation < 180

  const near = nextPhases(ms - 8 * DAY_MS, 8).reduce((best, p) =>
    Math.abs(p.ms - ms) < Math.abs(best.ms - ms) ? p : best,
  )
  const curPhase = phaseName(fracIllum, waxing)
  return {
    curPhase,
    fracIllum,
    closestPhase: {
      phase: near.phase,
      date: formatLocalDate(near.ms, tz),
      time: formatLocal(near.ms, tz) ?? '',
    },
  }
}

/**
 * Throws RangeError for a query the endpoint (functions/api/sun-moon.ts) would reject, and for a
 * little more. The same: lat in [-90, 90], lon in [-180, 180], tz in [-12, 14], date shaped
 * YYYY-MM-DD. Stricter: the date must be a real calendar day (the endpoint only checks the shape,
 * so 2026-13-45 passes there). Looser: tz need not be a multiple of 0.25, which the endpoint
 * requires; the arithmetic here is fine with any zone in range.
 */
function assertValid({ lat, lon, tz, date }: ComputeQuery): [number, number, number] {
  const [y = 0, mo = 0, d = 0] = DATE_PATTERN.test(date) ? date.split('-').map(Number) : []
  const asDate = new Date(Date.UTC(y, mo - 1, d))
  const isRealDate =
    asDate.getUTCFullYear() === y && asDate.getUTCMonth() === mo - 1 && asDate.getUTCDate() === d
  if (!isRealDate) throw new RangeError(`date must be a real YYYY-MM-DD, got "${date}"`)
  if (!Number.isFinite(lat) || lat < -90 || lat > 90)
    throw new RangeError('lat must be in [-90, 90]')
  if (!Number.isFinite(lon) || lon < -180 || lon > 180)
    throw new RangeError('lon must be in [-180, 180]')
  if (!Number.isFinite(tz) || tz < MIN_TZ || tz > MAX_TZ)
    throw new RangeError(`tz must be in [${String(MIN_TZ)}, ${String(MAX_TZ)}]`)
  return [y, mo, d]
}

export function computeSunMoon(query: ComputeQuery): SunMoon {
  const { lat, lon, tz, date } = query
  const [y, mo, d] = assertValid(query)
  // The server rounds the place to 2 decimals so neighbours share an entry; match it.
  const latR = Number(lat.toFixed(2))
  const lonR = Number(lon.toFixed(2))
  const utcMidnight = Date.UTC(y, mo - 1, d)
  const startMs = utcMidnight - tz * HOUR_MS
  const endMs = startMs + DAY_MS
  const noonMs = startMs + DAY_MS / 2

  const sunAlt = (ms: number) => altitude(sunPosition(ms), ms, latR, lonR)
  const rs = crossings(sunAlt, SUN_H0, startMs, endMs)
  const civil = crossings(sunAlt, CIVIL_H0, startMs, endMs)
  const transit = localSunTransit(startMs, tz, lonR)

  const moonAlt = (ms: number) => {
    const moon = moonPosition(ms)
    const parallax = Math.asin(EARTH_RADIUS_KM / moon.distKm) / RAD
    return altitude(moon, ms, latR, lonR) - (MOON_PARALLAX_FACTOR * parallax - REFRACTION_DEG)
  }
  const moonRs = crossings(moonAlt, 0, startMs, endMs)

  const phase = phaseAt(noonMs, tz)
  return {
    date,
    tz,
    lat: latR,
    lon: lonR,
    curPhase: phase.curPhase,
    fracIllum: phase.fracIllum,
    closestPhase: phase.closestPhase,
    sun: {
      rise: formatLocal(rs.rise, tz),
      set: formatLocal(rs.set, tz),
      transit: formatLocal(transit, tz),
      civilBegin: formatLocal(civil.rise, tz),
      civilEnd: formatLocal(civil.set, tz),
    },
    moon: { rise: formatLocal(moonRs.rise, tz), set: formatLocal(moonRs.set, tz) },
    updatedAt: new Date().toISOString(),
    computed: true,
  }
}
