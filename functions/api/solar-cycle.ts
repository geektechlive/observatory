import type { PagesFunction } from '@cloudflare/workers-types'
import { z } from 'zod'

import { cachedJson, fetchUpstream } from './_cache'

// Solar Cycle 25 sunspot trend + 3-day Kp forecast. Public NOAA, no key.
const CYCLE_FEED =
  'https://services.swpc.noaa.gov/json/solar-cycle/observed-solar-cycle-indices.json'
const KP_FORECAST_FEED =
  'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json'
const CACHE_TTL_SECONDS = 3 * 3600 // 3h — Kp forecast refreshes ~every 3h
const CYCLE_START = '2019-01' // Solar Cycle 25 onset

const CycleRawSchema = z.array(
  z.object({
    'time-tag': z.string(),
    ssn: z.number().nullable(),
    'f10.7': z.number().nullable(),
  }),
)
const KpForecastRawSchema = z.array(
  z.object({
    time_tag: z.string(),
    kp: z.number(),
    observed: z.string(),
    noaa_scale: z.string().nullable(),
  }),
)

async function fetchCycle(): Promise<{
  cycle: { month: string; ssn: number }[]
  latestSsn: number | null
  latestF107: number | null
  ok: boolean
}> {
  const empty = { cycle: [], latestSsn: null, latestF107: null, ok: false }
  try {
    const res = await fetchUpstream(CYCLE_FEED)
    if (!res.ok) return empty
    const parsed = CycleRawSchema.safeParse(await res.json())
    if (!parsed.success) return empty

    const recent = parsed.data.filter((r) => r['time-tag'] >= CYCLE_START)
    const cycle = recent
      .filter((r) => r.ssn !== null)
      .map((r) => ({ month: r['time-tag'], ssn: r.ssn as number }))
    const last = recent[recent.length - 1]
    return {
      cycle,
      latestSsn: last?.ssn ?? null,
      latestF107: last?.['f10.7'] ?? null,
      ok: true,
    }
  } catch {
    return empty
  }
}

async function fetchKpForecast(): Promise<{
  kpForecast: { time: string; kp: number; kind: string; scale: string | null }[]
  ok: boolean
}> {
  try {
    const res = await fetchUpstream(KP_FORECAST_FEED)
    if (!res.ok) return { kpForecast: [], ok: false }
    const parsed = KpForecastRawSchema.safeParse(await res.json())
    if (!parsed.success) return { kpForecast: [], ok: false }
    // Forward-looking window only (estimated + predicted).
    const kpForecast = parsed.data
      .filter((r) => r.observed !== 'observed')
      .map((r) => ({ time: r.time_tag, kp: r.kp, kind: r.observed, scale: r.noaa_scale }))
    return { kpForecast, ok: true }
  } catch {
    return { kpForecast: [], ok: false }
  }
}

export const onRequest: PagesFunction = (ctx) =>
  cachedJson(ctx, 'noaa:solar-cycle:latest', CACHE_TTL_SECONDS, async () => {
    const [cycleData, kpForecastData] = await Promise.all([fetchCycle(), fetchKpForecast()])
    const degraded = !cycleData.ok || !kpForecastData.ok
    const failed = [cycleData.ok ? null : 'cycle', kpForecastData.ok ? null : 'kp-forecast'].filter(
      (s) => s !== null,
    )
    return {
      body: JSON.stringify({
        cycle: cycleData.cycle,
        latestSsn: cycleData.latestSsn,
        latestF107: cycleData.latestF107,
        kpForecast: kpForecastData.kpForecast,
        updatedAt: new Date().toISOString(),
      }),
      degraded,
      ...(degraded
        ? { extraHeaders: { 'X-Error-Kind': 'upstream', 'X-Data-Source': failed.join(',') } }
        : {}),
    }
  })
