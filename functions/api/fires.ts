import type { PagesFunction } from '@cloudflare/workers-types'

import { cachedJson, fetchUpstream, upstreamError } from './_cache'

// NASA FIRMS active fire detections (VIIRS, last 24h). Needs a free MAP_KEY,
// kept server-side (env), never shipped to the client. Cached so we hit FIRMS
// at most once per TTL regardless of traffic (well under the 5000/10min limit).
// Tried in order; the first with rows wins. FIRMS has returned a header-only CSV for one
// satellite while another had hundreds of kB (#389), so one source is not enough.
const SOURCES = ['VIIRS_NOAA20_NRT', 'VIIRS_NOAA21_NRT', 'VIIRS_SNPP_NRT'] as const
const CACHE_TTL_SECONDS = 4 * 3600 // 4h — matches satellite overpass cadence
const DEGRADED_TTL_SECONDS = 60 // an empty answer from every source is retried soon
const MAX_FIRES = 500 // top by FRP, to keep the globe/map light

interface Env {
  FIRMS_MAP_KEY?: string
}

/** A FIRMS area CSV starts with a header naming latitude and longitude. */
function isFiresCsv(text: string): boolean {
  const header = text.slice(0, text.indexOf('\n') < 0 ? text.length : text.indexOf('\n')).split(',')
  return header.includes('latitude') && header.includes('longitude')
}

function parseCsv(text: string): {
  fires: {
    lat: number
    lon: number
    frp: number
    confidence: string
    acqDate: string
    daynight: string
  }[]
  total: number
} {
  const lines = text.trim().split('\n')
  const header = lines[0]?.split(',') ?? []
  const idx = (name: string) => header.indexOf(name)
  const iLat = idx('latitude')
  const iLon = idx('longitude')
  const iFrp = idx('frp')
  const iConf = idx('confidence')
  const iDate = idx('acq_date')
  const iDn = idx('daynight')
  if (iLat < 0 || iLon < 0) return { fires: [], total: 0 }

  const all: {
    lat: number
    lon: number
    frp: number
    confidence: string
    acqDate: string
    daynight: string
  }[] = []
  for (let i = 1; i < lines.length; i++) {
    const c = lines[i]?.split(',')
    if (!c) continue
    const lat = parseFloat(c[iLat] ?? '')
    const lon = parseFloat(c[iLon] ?? '')
    if (!isFinite(lat) || !isFinite(lon)) continue
    all.push({
      lat,
      lon,
      frp: parseFloat(c[iFrp] ?? '') || 0,
      confidence: c[iConf] ?? '',
      acqDate: c[iDate] ?? '',
      daynight: c[iDn] ?? '',
    })
  }

  const total = all.length
  const fires = all.sort((a, b) => b.frp - a.frp).slice(0, MAX_FIRES)
  return { fires, total }
}

export const onRequest: PagesFunction<Env> = (ctx) => {
  const mapKey = ctx.env.FIRMS_MAP_KEY
  if (!mapKey) {
    // No key configured yet — degrade gracefully instead of erroring.
    return Promise.resolve(
      new Response(JSON.stringify({ fires: [], total: 0, updatedAt: new Date().toISOString() }), {
        headers: {
          'Content-Type': 'application/json',
          'X-Cache': 'MISS',
          'X-Cache-TTL': '0',
          'X-Data-Degraded': '1',
        },
      }),
    )
  }

  return cachedJson(ctx, 'firms:fires:viirs:v2', CACHE_TTL_SECONDS, async () => {
    let sawEmpty = false
    let lastStatus = 0
    for (const source of SOURCES) {
      const url = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${mapKey}/${source}/world/1`
      let upstream: Response
      try {
        upstream = await fetchUpstream(url)
      } catch {
        // A timeout or network error. Never log the error: its text could carry the URL (the key).
        continue
      }
      lastStatus = upstream.status
      if (!upstream.ok) continue

      const text = await upstream.text()
      // FIRMS answers an error ("Invalid MAP_KEY.", a quota message) as a 200 text body.
      if (!isFiresCsv(text)) continue

      const { fires, total } = parseCsv(text)
      if (total === 0) {
        sawEmpty = true
        continue
      }
      return {
        body: JSON.stringify({ fires, total, source, updatedAt: new Date().toISOString() }),
      }
    }

    if (!sawEmpty) return upstreamError(lastStatus, 'FIRMS upstream error')
    // Every satellite answered with no detections: not believable for the whole world in 24 h,
    // so say so, and hold the empty list for a minute rather than the full 4 h (#389).
    console.warn('[fires] every FIRMS source returned no detections; answering degraded')
    return {
      body: JSON.stringify({ fires: [], total: 0, updatedAt: new Date().toISOString() }),
      ttl: DEGRADED_TTL_SECONDS,
      degraded: true,
      extraHeaders: { 'X-Error-Kind': 'upstream', 'X-Data-Source': 'firms' },
    }
  })
}
