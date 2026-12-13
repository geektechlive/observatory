import { z } from 'zod'

import { cachedJson, contractError, fetchUpstream, upstreamError } from './_cache'

// Live aircraft from adsb.lol (open ADS-B aggregator). Radius queries cap at 250nm, so we sample
// several busy regions and merge. Without a key it allows 500 requests a day per IP, and
// Cloudflare's egress IPs are shared, so the budget is small and not only ours (#390): ask every
// 15 minutes, and stop at the first 429.
const CENTERS: [number, number][] = [
  [40, -74], // New York
  [34, -118], // Los Angeles
  [41, -87], // Chicago
  [29, -95], // Houston
  [51, 0], // London
  [48, 2], // Paris
  [50, 8], // Frankfurt
  [25, 55], // Dubai
]
const RADIUS_NM = 250
const CACHE_TTL_SECONDS = 15 * 60
// Planes move: past an hour the last good list is wrong, not just old (owner, 2026-12-13).
// The client drops them at the same age (src/lib/aircraftAge.ts).
const MAX_STALE_SECONDS = 60 * 60
const MAX_BACKOFF_SECONDS = 60 * 60
const OVER_QUOTA = 429
const MAX_AIRCRAFT = 700
const FAN_OUT_TIMEOUT_MS = 12000
const MAX_CONNECTIONS = 6 // Workers: connections waiting for response headers, per invocation

const AcSchema = z.object({
  hex: z.string().optional(),
  flight: z.string().optional(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  track: z.number().optional(),
  dir: z.number().optional(),
  alt_baro: z.union([z.number(), z.string()]).optional(),
})
const RawSchema = z.object({ ac: z.array(AcSchema).nullable().optional() })

type Aircraft = z.infer<typeof AcSchema>
type Failure =
  | { reason: 'http'; status: number; retryAfter: string | null }
  | { reason: 'parse' }
  | { reason: 'timeout' }
  | { reason: 'network' }
  | { reason: 'skipped' } // not asked: another region was refused first
type Region = { ok: true; ac: Aircraft[] } | ({ ok: false } & Failure)

/** Fetch one region; a failure says why (#390), never the upstream's text. */
async function fetchRegion(lat: number, lon: number): Promise<Region> {
  try {
    const res = await fetchUpstream(
      `https://api.adsb.lol/v2/lat/${lat}/lon/${lon}/dist/${RADIUS_NM}`,
      { headers: { Accept: 'application/json' } },
      { timeoutMs: FAN_OUT_TIMEOUT_MS },
    )
    if (!res.ok) {
      const retryAfter = res.headers.get('Retry-After')
      return { ok: false, reason: 'http', status: res.status, retryAfter }
    }
    let json: unknown
    try {
      json = await res.json()
    } catch {
      return { ok: false, reason: 'parse' }
    }
    const parsed = RawSchema.safeParse(json)
    return parsed.success ? { ok: true, ac: parsed.data.ac ?? [] } : { ok: false, reason: 'parse' }
  } catch (err) {
    const timedOut = err instanceof Error && /timeout|timed out|aborted/i.test(err.message)
    return { ok: false, reason: timedOut ? 'timeout' : 'network' }
  }
}

const isOverQuota = (r: Region): boolean => !r.ok && r.reason === 'http' && r.status === OVER_QUOTA

/**
 * The first region goes alone, so an exhausted quota costs one request, not six; then a pool of 6.
 * A Worker invocation can have at most 6 connections waiting for response headers at once
 * (Cloudflare's Workers limits page); further fetches queue, and their timeout starts at call
 * time, so they could burn the 12 s waiting (#390). After a 429 no further region is asked.
 */
async function fetchAllRegions(): Promise<Region[]> {
  const results = CENTERS.map((): Region => ({ ok: false, reason: 'skipped' }))
  let next = 0
  let refused = false
  const ask = async (): Promise<void> => {
    const i = next++
    const center = CENTERS[i]
    if (!center) return
    const region = await fetchRegion(center[0], center[1])
    results[i] = region
    if (isOverQuota(region)) refused = true
  }
  const worker = async (): Promise<void> => {
    while (!refused && next < CENTERS.length) await ask()
  }
  await ask()
  await Promise.all(Array.from({ length: MAX_CONNECTIONS }, worker))
  return results
}

/** Headers for an answer with failed regions: why they failed, counted by reason. */
function failureHeaders(failures: Failure[], regionCount: number): Record<string, string> {
  const counts = new Map<string, number>()
  const statuses = new Set<number>()
  for (const f of failures) {
    const label = f.reason === 'http' ? `http-${String(f.status)}` : f.reason
    counts.set(label, (counts.get(label) ?? 0) + 1)
    if (f.reason === 'http') statuses.add(f.status)
  }
  const headers: Record<string, string> = {
    // Drift (every region answered a payload we cannot read) must alert at once. One odd region
    // among good ones is an upstream blip, held for the health check's streak (#71).
    'X-Error-Kind':
      failures.length === regionCount && failures.every((f) => f.reason === 'parse')
        ? 'contract'
        : 'upstream',
    'X-Data-Source': 'adsb.lol',
    'X-Upstream-Detail': [...counts].map(([k, n]) => `${k}=${String(n)}`).join(','),
  }
  if (statuses.size > 0) headers['X-Upstream-Status'] = [...statuses].join(',')
  return headers
}

/**
 * Every region failed. An error, never an empty list as the answer: the cache then keeps serving
 * the last good aircraft as STALE, and holds off asking again for as long as adsb.lol says.
 */
function allFailed(failures: Failure[]): Response {
  const headers = failureHeaders(failures, CENTERS.length)
  const res =
    headers['X-Error-Kind'] === 'contract'
      ? contractError('adsb.lol: unreadable answer')
      : upstreamError(0, 'adsb.lol: no region answered')
  res.headers.delete('X-Upstream-Status')
  for (const [name, value] of Object.entries(headers)) res.headers.set(name, value)
  const overQuota = failures.find((f) => f.reason === 'http' && f.status === OVER_QUOTA)
  if (overQuota?.reason === 'http') {
    const asked = overQuota.retryAfter ?? ''
    res.headers.set('Retry-After', /^\d+$/.test(asked) ? asked : String(CACHE_TTL_SECONDS))
  }
  return res
}

interface Plane {
  lat: number
  lon: number
  track: number
  altM: number | null
  callsign: string
}

/**
 * One plane from each region in turn, up to the cap. Filling it region by region let the US ones
 * take all of it, so Europe and Dubai were never drawn (#396).
 */
function shareCap(regions: Aircraft[][]): Plane[] {
  const seen = new Set<string>()
  const planes: Plane[] = []
  const longest = Math.max(0, ...regions.map((r) => r.length))
  for (let i = 0; i < longest; i += 1) {
    for (const region of regions) {
      const a = region[i]
      if (!a || typeof a.lat !== 'number' || typeof a.lon !== 'number') continue
      const key = a.hex ?? `${a.lat},${a.lon}`
      if (seen.has(key)) continue
      seen.add(key)
      if (a.alt_baro === 'ground') continue
      const altFt = typeof a.alt_baro === 'number' ? a.alt_baro : null
      planes.push({
        lat: a.lat,
        lon: a.lon,
        track: a.track ?? a.dir ?? 0,
        altM: altFt !== null ? Math.round(altFt * 0.3048) : null,
        callsign: a.flight?.trim() ?? '',
      })
      if (planes.length >= MAX_AIRCRAFT) return planes
    }
  }
  return planes
}

export const onRequest: PagesFunction = (ctx) =>
  cachedJson(
    ctx,
    'adsb:aircraft:v3',
    CACHE_TTL_SECONDS,
    async () => {
      const results = await fetchAllRegions()
      const failures: Failure[] = results.flatMap((r) => (r.ok ? [] : [r]))
      const degraded = failures.length > 0
      if (degraded) {
        console.warn(
          `[aircraft] ${String(failures.length)} of ${String(results.length)} regions failed`,
        )
      }
      if (failures.length === results.length) return allFailed(failures)

      const aircraft = shareCap(results.flatMap((r) => (r.ok ? [r.ac] : [])))
      return {
        body: JSON.stringify({ aircraft, updatedAt: new Date().toISOString() }),
        degraded,
        ...(degraded ? { extraHeaders: failureHeaders(failures, results.length) } : {}),
      }
    },
    { maxStaleSeconds: MAX_STALE_SECONDS, maxNegativeSeconds: MAX_BACKOFF_SECONDS },
  )
