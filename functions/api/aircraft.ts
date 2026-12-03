import type { PagesFunction } from '@cloudflare/workers-types'
import { z } from 'zod'

import { cachedJson, fetchUpstream } from './_cache'

// Live aircraft from adsb.lol (open ADS-B aggregator, no key). Unlike OpenSky's
// anonymous API, this is reachable from datacenter IPs (Cloudflare egress).
// Radius queries cap at 250nm, so we sample several busy regions and merge.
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
const CACHE_TTL_SECONDS = 60 // 1 min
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
  | { reason: 'http'; status: number }
  | { reason: 'parse' }
  | { reason: 'timeout' }
  | { reason: 'network' }
type Region = { ok: true; ac: Aircraft[] } | ({ ok: false } & Failure)

/** Fetch one region; a failure says why (#390), never the upstream's text. */
async function fetchRegion(lat: number, lon: number): Promise<Region> {
  try {
    const res = await fetchUpstream(
      `https://api.adsb.lol/v2/lat/${lat}/lon/${lon}/dist/${RADIUS_NM}`,
      { headers: { Accept: 'application/json' } },
      { timeoutMs: FAN_OUT_TIMEOUT_MS },
    )
    if (!res.ok) return { ok: false, reason: 'http', status: res.status }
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

/**
 * A Worker invocation can have at most 6 connections waiting for response headers at once
 * (Cloudflare's Workers limits page); further fetches queue, and their timeout starts at call
 * time, so regions 7 and 8 could burn the 12 s waiting (#390). Run a pool of 6 workers.
 */
async function fetchAllRegions(): Promise<Region[]> {
  const results: Region[] = new Array<Region>(CENTERS.length)
  let next = 0
  const worker = async (): Promise<void> => {
    for (let i = next++; i < CENTERS.length; i = next++) {
      const center = CENTERS[i]
      if (center) results[i] = await fetchRegion(center[0], center[1])
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_CONNECTIONS, CENTERS.length) }, worker))
  return results
}

/** Headers for a degraded answer: why the regions failed, counted by reason. */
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

export const onRequest: PagesFunction = (ctx) =>
  cachedJson(ctx, 'adsb:aircraft:v2', CACHE_TTL_SECONDS, async () => {
    const results = await fetchAllRegions()
    const failures: Failure[] = results.flatMap((r) => (r.ok ? [] : [r]))
    const degraded = failures.length > 0
    const regions = results.flatMap((r) => (r.ok ? [r.ac] : []))
    if (degraded) {
      console.warn(
        `[aircraft] ${String(failures.length)} of ${String(results.length)} regions failed`,
      )
    }

    const seen = new Set<string>()
    const aircraft: {
      lat: number
      lon: number
      track: number
      altM: number | null
      callsign: string
    }[] = []
    for (const region of regions) {
      for (const a of region) {
        if (typeof a.lat !== 'number' || typeof a.lon !== 'number') continue
        const key = a.hex ?? `${a.lat},${a.lon}`
        if (seen.has(key)) continue
        seen.add(key)
        if (a.alt_baro === 'ground') continue
        const altFt = typeof a.alt_baro === 'number' ? a.alt_baro : null
        aircraft.push({
          lat: a.lat,
          lon: a.lon,
          track: a.track ?? a.dir ?? 0,
          altM: altFt !== null ? Math.round(altFt * 0.3048) : null,
          callsign: a.flight?.trim() ?? '',
        })
        if (aircraft.length >= MAX_AIRCRAFT) break
      }
      if (aircraft.length >= MAX_AIRCRAFT) break
    }

    return {
      body: JSON.stringify({ aircraft, updatedAt: new Date().toISOString() }),
      degraded,
      ...(degraded ? { extraHeaders: failureHeaders(failures, results.length) } : {}),
    }
  })
