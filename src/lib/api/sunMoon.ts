import { apiFetch } from '@/lib/api/client'
import type { SunMoon } from '@/schemas/sunMoon'
import { SunMoonSchema } from '@/schemas/sunMoon'

export interface SunMoonQuery {
  lat: number
  lon: number
  tz: number
  date: string
}

/**
 * The browser's own answer for when the endpoint cannot give one (#381). The compute code loads
 * here and nowhere else, so it stays out of the first load. Whatever goes wrong, the visitor sees
 * the endpoint's failure, which is the real news: a chunk that will not load (offline) is quiet,
 * and a throw inside the compute is a bug, so its real error goes to the console first.
 */
async function computeLocally(query: SunMoonQuery, failure: Error): Promise<SunMoon> {
  let compute: (q: SunMoonQuery) => SunMoon
  try {
    compute = (await import('@/lib/sunMoonCompute')).computeSunMoon
  } catch {
    throw failure
  }
  try {
    return compute(query)
  } catch (err) {
    console.warn('[sun-moon] the browser fallback failed', err)
    throw failure
  }
}

/**
 * Our own bad request (a 4xx) is not papered over. 429 is a rate limiter answering on `/api/`,
 * and a 5xx is USNO or our Function failing: both are the endpoint being unavailable.
 */
const RATE_LIMITED = 429
const FIRST_SERVER_ERROR = 500

export async function fetchSunMoon(query: SunMoonQuery): Promise<SunMoon> {
  const { lat, lon, tz, date } = query
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    tz: String(tz),
    date,
  })
  let res: Response
  try {
    res = await apiFetch(`/api/sun-moon?${params.toString()}`)
  } catch (err) {
    return computeLocally(query, err instanceof Error ? err : new Error('Sun/Moon fetch failed'))
  }
  if (!res.ok) {
    const failure = new Error(`Sun/Moon fetch failed: ${String(res.status)}`)
    if (res.status === RATE_LIMITED || res.status >= FIRST_SERVER_ERROR) {
      return computeLocally(query, failure)
    }
    throw failure
  }
  const json: unknown = await res.json()
  return SunMoonSchema.parse(json)
}
