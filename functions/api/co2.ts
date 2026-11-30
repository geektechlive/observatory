import type { PagesFunction } from '@cloudflare/workers-types'

import { cachedJson, contractError, fetchUpstream, upstreamError } from './_cache'

// NOAA GML global CO2 trend: the average of its four baseline observatories (Barrow, Mauna Loa,
// American Samoa, South Pole), per the file's own header. Public, no key.
// CSV columns: year, month, day, smoothed, trend
const SOURCE = 'https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_trend_gl.csv'
const CACHE_TTL_SECONDS = 24 * 3600 // 1 day

export const onRequest: PagesFunction = (ctx) =>
  cachedJson(ctx, 'noaa:co2:trend:v1', CACHE_TTL_SECONDS, async () => {
    const upstream = await fetchUpstream(SOURCE)
    if (!upstream.ok) return upstreamError(upstream.status, 'NOAA CO2 upstream error')

    const text = await upstream.text()
    const rows = text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => l.split(',').map((c) => c.trim()))
      .filter((c) => c.length >= 5 && /^\d{4}$/.test(c[0] ?? ''))

    const last = rows[rows.length - 1]
    if (!last) return contractError('No CO2 data parsed')

    const ppm = parseFloat(last[4] ?? '') // trend (deseasonalized)
    const date = `${last[0]}-${String(last[1]).padStart(2, '0')}-${String(last[2]).padStart(2, '0')}`
    const yaRow = rows[rows.length - 366]
    const yearAgo = yaRow ? parseFloat(yaRow[4] ?? '') : NaN

    return {
      body: JSON.stringify({
        ppm: isFinite(ppm) ? ppm : 0,
        date,
        yearAgo: isFinite(yearAgo) ? yearAgo : null,
        updatedAt: new Date().toISOString(),
      }),
    }
  })
