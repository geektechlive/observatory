import type { PagesFunction } from '@cloudflare/workers-types'
import { z } from 'zod'

import { fluxToClass, type SolarScaleDay } from '../../src/schemas/solarActivity'
import { cachedJson, type ErrorKind, fetchUpstream } from './_cache'
import { parseScales } from './_noaaScales'

// GOES X-ray flux (flare detector) + NOAA space-weather scales. Public, no key.
const XRAY_FEED = 'https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json'
const SCALES_FEED = 'https://services.swpc.noaa.gov/products/noaa-scales.json'
const CACHE_TTL_SECONDS = 120 // 2 min — GOES updates every minute
const SERIES_POINTS = 60
// v2 (#293): scales carry `forecast` and probabilities, and R/S are null on forecast days.
const CACHE_KEY = 'noaa:solar-activity:v2'

const XrayRawSchema = z.array(
  z.object({ time_tag: z.string(), flux: z.number().nullable(), energy: z.string() }),
)

type Half<T> = { ok: true; value: T } | { ok: false; kind: ErrorKind }

function downsample(values: number[], target: number): number[] {
  if (values.length <= target) return values
  const out: number[] = []
  for (let i = 0; i < target; i++) {
    const idx = Math.floor((i * (values.length - 1)) / (target - 1))
    out.push(values[idx] as number)
  }
  return out
}

interface Xray {
  series: number[]
  currentFlux: number | null
  currentClass: string | null
}

async function fetchXray(): Promise<Half<Xray>> {
  try {
    const res = await fetchUpstream(XRAY_FEED)
    if (!res.ok) return { ok: false, kind: 'upstream' }
    const parsed = XrayRawSchema.safeParse(await res.json())
    if (!parsed.success) return { ok: false, kind: 'contract' }

    const long = parsed.data
      .filter((p) => p.energy === '0.1-0.8nm' && p.flux !== null)
      .map((p) => p.flux as number)
    if (long.length === 0) return { ok: false, kind: 'contract' }

    const currentFlux = long[long.length - 1] ?? null
    return {
      ok: true,
      value: {
        series: downsample(long, SERIES_POINTS),
        currentFlux,
        currentClass: fluxToClass(currentFlux),
      },
    }
  } catch (err) {
    // An HTML or truncated 200 fails JSON.parse: the shape changed, not an outage.
    return { ok: false, kind: err instanceof SyntaxError ? 'contract' : 'upstream' }
  }
}

async function fetchScales(): Promise<Half<SolarScaleDay[]>> {
  try {
    const res = await fetchUpstream(SCALES_FEED)
    if (!res.ok) return { ok: false, kind: 'upstream' }
    const days = parseScales(await res.json())
    return days === null ? { ok: false, kind: 'contract' } : { ok: true, value: days }
  } catch (err) {
    return { ok: false, kind: err instanceof SyntaxError ? 'contract' : 'upstream' }
  }
}

export const onRequest: PagesFunction = (ctx) =>
  cachedJson(ctx, CACHE_KEY, CACHE_TTL_SECONDS, async () => {
    const [xray, scales] = await Promise.all([fetchXray(), fetchScales()])
    const kinds: ErrorKind[] = []
    if (!xray.ok) kinds.push(xray.kind)
    if (!scales.ok) kinds.push(scales.kind)
    const kind: ErrorKind = kinds.includes('contract') ? 'contract' : 'upstream'
    return {
      body: JSON.stringify({
        xray: xray.ok ? xray.value : { series: [], currentFlux: null, currentClass: null },
        scales: scales.ok ? scales.value : [],
        updatedAt: new Date().toISOString(),
      }),
      degraded: kinds.length > 0,
      // A half answer says why and from where, or its outage pages at once.
      ...(kinds.length > 0
        ? { extraHeaders: { 'X-Error-Kind': kind, 'X-Data-Source': 'swpc' } }
        : {}),
    }
  })
