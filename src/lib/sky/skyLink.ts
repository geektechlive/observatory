/**
 * The sky view's shareable link (#99 item 5): `/sky/#target=sbc:<SPK-ID>&t=<ISO UTC>` (the view is
 * the path, ADR 0036; the old `#sky?target=…` form still reads and is rewritten).
 *
 * - `target` is the orrery's key for a small body (`sbc:<SPK-ID>`: comets, interstellar
 *   objects, bright asteroids and Ceres). The Tonight slice names the same objects
 *   `sb:<SPK-ID>`, and `sb:` in the orrery means a close approach, so the link follows the
 *   orrery. The view looks the target up in the Tonight slice only; a key the slice lacks
 *   is reported, not guessed at.
 * - `t` is a moment (ISO, UTC) to show the sky for, written to the second. Without it the
 *   view is live. A link from the orrery carries the orrery clock's time here.
 *
 * The console owns the hash while the sky view is open (useHashView keeps these two params
 * and drops the rest). Lazy: nothing in the first load imports this.
 */

import { createContext } from 'react'

import { paramsOf, viewPath } from '@/lib/viewRoute'

export interface SkyLink {
  target: string | null
  t: number | null
}

const TARGET = /^sbc:\d{1,12}$/
const TONIGHT_ID = /^sb:(\d{1,12})$/
const ISO = /^[+-]?\d{4,6}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z?$/

function decode(s: string): string | null {
  try {
    return decodeURIComponent(s)
  } catch {
    return null
  }
}

function parseTime(raw: string): number | null {
  if (!ISO.test(raw)) return null
  const ms = Date.parse(raw.endsWith('Z') ? raw : `${raw}Z`)
  return Number.isFinite(ms) ? ms : null
}

/**
 * The param names the link is written under. The sky view uses `target` and `t`; the home
 * address (#283) already spends `t` on the orrery's clock, so the Tonight tab there says
 * `sky` and `skyat`.
 */
export interface SkyKeys {
  target: string
  t: string
}

const SKY_VIEW_KEYS: SkyKeys = { target: 'target', t: 't' }

/** The link's values in raw params (no `#`); null for each one missing or not understood. */
export function parseSkyParams(params: string, keys: SkyKeys = SKY_VIEW_KEYS): SkyLink {
  const out: SkyLink = { target: null, t: null }
  for (const part of params.split('&')) {
    const eq = part.indexOf('=')
    if (eq < 0) continue
    const value = decode(part.slice(eq + 1))?.trim()
    if (!value) continue
    const key = part.slice(0, eq)
    if (key === keys.target && TARGET.test(value)) out.target = value
    else if (key === keys.t) out.t = parseTime(value)
  }
  return out
}

/** The link's values; null for each one that is missing or not understood. */
export function parseSkyLink(hash: string): SkyLink {
  return parseSkyParams(paramsOf(hash, 'sky'))
}

/** The colon stays readable (`sbc:20000004`). */
const encode = (s: string) => encodeURIComponent(s).replaceAll('%3A', ':')

/** The params for a link, under these names: `target=…&t=…`, or '' for no target. */
export function serialiseSkyParams(link: SkyLink, keys: SkyKeys = SKY_VIEW_KEYS): string {
  if (link.target === null) return ''
  const parts = [`${keys.target}=${encode(link.target)}`]
  if (link.t !== null) {
    const second = new Date(Math.floor(link.t / 1000) * 1000)
    parts.push(`${keys.t}=${second.toISOString().replace('.000Z', 'Z')}`)
  }
  return parts.join('&')
}

/** The hash for a link: `#target=…&t=…`, or '' for the view with no target. */
export function serialiseSkyLink(link: SkyLink): string {
  const params = serialiseSkyParams(link)
  return params === '' ? '' : `#${params}`
}

/** The address of the sky view for a link: its path and hash, for an `href` or `navigate`. */
export const skyUrl = (link: SkyLink): string => `${viewPath('sky')}${serialiseSkyLink(link)}`

/** A sky link read from the address, and whether the orrery's button wrote that entry. */
export interface SkyLinkState extends SkyLink {
  /** The orrery's button opened this history entry (orrery/skyViewLink.ts), not a pasted link. */
  fromOrrery: boolean
}

/**
 * Where the sky view's state lives (ADR 0033: the address is the state). The sky panels read it
 * through this context, so the Tonight's sky tab at the Earth stop (#283) can keep it in the home
 * address (`/#place=earth&tab=tonight&sky=sbc:…`) while the Sky console keeps `/sky/#target=…`.
 * Each part left out is the Sky console's own, so nothing outside the preview changes. Only the
 * context lives here, in the chunk both panels already share, so the console loads no extra file
 * for it; the preview's hook and address are in `src/next/earth/`.
 */
export interface SkyAddress {
  /** The link the address says now. A hook: it follows the address. */
  useLink?: () => SkyLinkState
  /** The address that holds a link, for an `href` and for `go`. */
  urlFor?: (link: SkyLink) => string
  /** Moves the address there: a new history entry. */
  go?: (url: string) => void
}

export const SkyAddressContext = createContext<SkyAddress>({})

/** The link key for an object of the Tonight slice (`sb:<SPK-ID>` there, `sbc:` here). */
export function targetOfTonightId(id: string): string | null {
  const match = TONIGHT_ID.exec(id)
  return match ? `sbc:${match[1] ?? ''}` : null
}
