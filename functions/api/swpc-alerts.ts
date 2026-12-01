import type { PagesFunction } from '@cloudflare/workers-types'
import { z } from 'zod'

import { cachedJson, contractError, fetchUpstream, upstreamError } from './_cache'

// NOAA SWPC space-weather alerts/watches/warnings feed. Public, no key.
const SOURCE = 'https://services.swpc.noaa.gov/products/alerts.json'
const CACHE_TTL_SECONDS = 600 // 10 min
const MAX_ALERTS = 10

const RawSchema = z.array(
  z.object({
    product_id: z.string().optional(),
    issue_datetime: z.string().optional(),
    message: z.string().optional(),
  }),
)

// Pull the human-readable headline line out of the teletype message.
function summarize(message: string): string {
  const lines = message.split('\n').map((l) => l.trim())
  // CANCEL also catches "CANCELLATION". A message with none of these falls back to its first line,
  // "Space Weather Message Code: ...", which says nothing about its kind (#367).
  const headline = lines.find((l) =>
    /^(ALERT|WATCH|WARNING|SUMMARY|EXTENDED|CONTINUED|CANCEL)/i.test(l),
  )
  if (headline) return headline.replace(/\s+/g, ' ').slice(0, 120)
  return lines.find((l) => l.length > 0)?.slice(0, 120) ?? 'Space weather alert'
}

export const onRequest: PagesFunction = (ctx) =>
  cachedJson(ctx, 'noaa:swpc-alerts:v2', CACHE_TTL_SECONDS, async () => {
    const upstream = await fetchUpstream(SOURCE)
    if (!upstream.ok) return upstreamError(upstream.status, 'SWPC alerts upstream error')

    const parsed = RawSchema.safeParse(await upstream.json())
    if (!parsed.success) {
      console.warn('[swpc-alerts] invalid upstream response', parsed.error.issues)
      return contractError('Invalid SWPC alerts response')
    }

    const alerts = parsed.data
      .slice(-MAX_ALERTS)
      .reverse()
      .map((a) => ({
        productId: a.product_id ?? '',
        issued: a.issue_datetime ?? '',
        summary: a.message ? summarize(a.message) : 'Space weather alert',
      }))

    return { body: JSON.stringify({ alerts, updatedAt: new Date().toISOString() }) }
  })
