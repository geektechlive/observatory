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
/** Lines read from the headline on. The scan for the headline itself covers the whole message. */
const MAX_RAW = 6000

/**
 * A headline line, matched on the whole message (one linear scan, so a long preamble cannot hide
 * it). Two things hang on it: `summary` is this line, and `text` starts here, dropping the
 * "Space Weather Message Code / Serial Number / Issue Time" lines before it. CANCEL also catches
 * "CANCELLATION". A message with none of these falls back to its first non-empty line, "Space
 * Weather Message Code: ...", which says nothing about its kind (#367).
 */
const HEADLINE = /^[ \t]*(ALERT|WATCH|WARNING|SUMMARY|EXTENDED|CONTINUED|CANCEL)/im

interface Parsed {
  summary: string
  text: string
}

/** Cut to `MAX_TEXT` at the last line break past the half way mark, else mid-line; no trailing space. */
function cut(text: string): string {
  if (text.length <= MAX_TEXT) return text
  const head = text.slice(0, MAX_TEXT)
  const lastBreak = head.lastIndexOf('\n')
  return (lastBreak >= MAX_TEXT / 2 ? head.slice(0, lastBreak) : head).trimEnd()
}

/**
 * The 120-character `summary` the console shows, and the `text` Expand shows (#300): the message
 * from its headline on, line breaks kept, runs of blank lines collapsed.
 */
function parse(message: string): Parsed {
  const at = message.search(HEADLINE)
  const start = Math.max(0, at)
  const lines = message
    .slice(start, start + MAX_RAW)
    .split(/\r?\n/)
    .map((l) => l.trim())
  const first = lines.find((l) => l.length > 0)
  return {
    summary: (first ?? 'Space weather alert').replace(/\s+/g, ' ').slice(0, 120),
    text: cut(
      lines
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
    ),
  }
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
        const { summary, text } = parse(a.message ?? '')
        return { productId: a.product_id ?? '', issued: a.issue_datetime ?? '', summary, text }
      })

    return { body: JSON.stringify({ alerts, updatedAt: new Date().toISOString() }) }
  })
