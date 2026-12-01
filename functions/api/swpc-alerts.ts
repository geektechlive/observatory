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

/** The whole message is cut here: a safe size for the 10 ms Worker budget and a readable Expand. */
const MAX_TEXT = 1500
/** Read no further than this into one message before splitting it into lines. */
const MAX_RAW = 6000

// CANCEL also catches "CANCELLATION". A message with none of these falls back to its first line,
// "Space Weather Message Code: ...", which says nothing about its kind (#367).
const HEADLINE = /^(ALERT|WATCH|WARNING|SUMMARY|EXTENDED|CONTINUED|CANCEL)/i

// Pull the human-readable headline line out of the teletype message.
function summarize(lines: readonly string[]): string {
  const headline = lines.find((l) => HEADLINE.test(l))
  if (headline) return headline.replace(/\s+/g, ' ').slice(0, 120)
  return lines.find((l) => l.length > 0)?.slice(0, 120) ?? 'Space weather alert'
}

/**
 * The message from its headline on (the "Space Weather Message Code / Serial Number / Issue Time"
 * lines before it say nothing the row doesn't), line breaks kept, runs of blank lines collapsed,
 * cut to `MAX_TEXT` (#300). The console keeps the 120-character `summary`; Expand shows this.
 */
function fullText(lines: readonly string[]): string {
  const start = lines.findIndex((l) => HEADLINE.test(l))
  return lines
    .slice(Math.max(0, start))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_TEXT)
}

function parseLines(message: string): string[] {
  return message
    .slice(0, MAX_RAW)
    .split(/\r?\n/)
    .map((l) => l.trim())
}

export const onRequest: PagesFunction = (ctx) =>
  cachedJson(ctx, 'noaa:swpc-alerts:v3', CACHE_TTL_SECONDS, async () => {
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
      .map((a) => {
        const lines = a.message ? parseLines(a.message) : []
        return {
          productId: a.product_id ?? '',
          issued: a.issue_datetime ?? '',
          summary: a.message ? summarize(lines) : 'Space weather alert',
          text: fullText(lines),
        }
      })

    return { body: JSON.stringify({ alerts, updatedAt: new Date().toISOString() }) }
  })
