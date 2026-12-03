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
 * here and nowhere else, so it stays out of the first load. If it cannot load either (the visitor
 * is offline), the original failure is the error to show.
 */
async function computeLocally(query: SunMoonQuery, failure: Error): Promise<SunMoon> {
  try {
    const { computeSunMoon } = await import('@/lib/sunMoonCompute')
    return computeSunMoon(query)
  } catch {
    throw failure
  }
}

/** A 5xx is USNO or our Function failing; a 4xx is our own bad request and no fallback fixes it. */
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
    if (res.status >= FIRST_SERVER_ERROR) return computeLocally(query, failure)
    throw failure
  }
  const json: unknown = await res.json()
  return SunMoonSchema.parse(json)
}
