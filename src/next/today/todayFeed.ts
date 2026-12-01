/**
 * The Today hub's feed (#287, ADR 0040): the "what changed" list on home, built from the sources
 * the old ticker and the console voice lines read, as a short ranked list. Pure: plain data and a
 * clock in, items out, so every rule here is checked in a unit test and in any time zone.
 *
 * What an item is: a lead figure, a line of words, and the place it flies to. `key` is a scene key
 * (`Earth`, `Sun`, `sb:524522`, `sat:25544`, `naif:301`) and `tab` a tab id of that place's stop
 * (null is the stop's first tab), the words the address already uses (`#place=…&tab=…`). Picking
 * an item writes that address through `viewRoute`, and the destination address flies there.
 *
 * Order, on purpose: most important first, then newest. A hazard (a quake of M6 or more, an X
 * flare, a strong storm) outranks what is coming up (an asteroid's pass, a re-entry), which outranks the
 * ambient lines (events, risk, fireballs, the voice sentences). The ticker was newest-first, which
 * put a fireball above a storm. At most `MAX_ITEMS` are kept, and no source fills the list alone.
 *
 * Feed text is untrusted (an event title, a place name): it is cleaned of control characters and
 * clipped here, and the hub renders it as text only. Times are epoch milliseconds; CNEOS's
 * zone-less stamps are read as the UTC they are, never as the browser's zone.
 *
 * Imports are type-only or from modules the first load already holds, so the hub adds no chunk.
 */
import { formatKt, formatPalermo } from '@/lib/format'
import { flareStatus, kpStatus, quakeStatus } from '@/lib/severity'
import { reentriesWithin, reentryWhen } from '@/lib/spaceTrackText'
import { type Feed, voiceFor, type VoiceInput } from '@/lib/voice'
import type { Reentry } from '@/schemas/spaceTrack'

import { L1_KEY, MOON_KEY } from '../destination/placeKeys'
import { approachUtc, lunarDistance } from '../near/approachRows'
import { ISS_PLACE } from '../orbit/orbitPlace'

export type FeedKind =
  | 'quake'
  | 'approach'
  | 'reentry'
  | 'weather'
  | 'flare'
  | 'cme'
  | 'event'
  | 'risk'
  | 'fireball'
  | 'voice'

export interface FeedItem {
  /** Unique in a feed, and stable between polls (a React key). */
  id: string
  kind: FeedKind
  /** A short uppercase label, shown where there is no lead figure. */
  tag: string
  /** The big figure, with its unit; null for a row of words only. */
  lead: { value: string; unit: string | null } | null
  title: string
  detail: string
  /** When it happened, or will, in epoch milliseconds; null when the source gives no time. */
  timeMs: number | null
  /** The scene key it flies to. */
  key: string
  /** A tab id of the place's stop, or null for the stop's first. */
  tab: string | null
  /** Hazard only: the one place the hub uses the hazard colour. */
  hazard: boolean
  /** The object has news worth a pulse in the scene. */
  pulse: boolean
  /** The place is one the visitor follows: it outranks every non-hazard item (`FOLLOWED_FLOOR`). */
  followed: boolean
  /** Higher sorts first. */
  rank: number
}

/** What the model reads, each part null while its feed has not answered or has failed. */
export interface FeedInput {
  nowMs: number
  /** Scene keys the visitor follows (`followStore`), in the order followed. */
  followed: readonly string[]
  quakes: readonly QuakeIn[] | null
  approaches: readonly ApproachIn[] | null
  reentries: { list: readonly Reentry[]; names: Readonly<Record<string, string>> } | null
  wind: { kp: number | null; speedKmS: number | null } | null
  donki: { flares: readonly FlareIn[]; cmes: readonly CmeIn[] } | null
  events: readonly EventIn[] | null
  sentry: readonly SentryIn[] | null
  fireballs: readonly FireballIn[] | null
  /** The voice lines' own feeds (`lib/voice.ts`); only those the hub's sentences use are read. */
  voice: Partial<Pick<VoiceInput, 'people' | 'launch' | 'moon' | 'neo'>>
}

export interface QuakeIn {
  id: string
  mag: number | null
  place: string
  depthKm: number | null
  time: number
}
export interface ApproachIn {
  /** `sb:524522`. */
  id: string
  des: string
  name: string
  /** Horizons' samples; null means the orrery has no position, so a pick cannot fly there. */
  fine: unknown
  closeApproach: { jd: number; date: string; distAu: number }
}
export interface FlareIn {
  flrID: string
  beginTime: string
  classType?: string | null | undefined
  activeRegionNum?: number | null | undefined
}
export interface CmeIn {
  activityID: string
  startTime: string
  speed?: number | null | undefined
  type?: string | null | undefined
}
export interface EventIn {
  id: string
  title: string
  closed?: string | null | undefined
  categories: readonly { title: string }[]
  geometry: readonly { date: string }[]
}
export interface SentryIn {
  des: string
  name?: string | undefined
  fullname?: string | undefined
  ps_cum?: string | undefined
  ip?: string | undefined
}
export interface FireballIn {
  date: string
  impactE: string | null
  alt: string | null
}

export const MAX_ITEMS = 8
/**
 * A followed item outranks every non-hazard item and never a hazard. Non-hazard ranks top out at 70
 * and hazards start at 85, so a followed one sits in that gap: `FOLLOWED_FLOOR` plus a tenth of its
 * own rank (75 to 82), which keeps followed items in their own order. A followed hazard keeps its
 * own rank.
 */
export const FOLLOWED_FLOOR = 75

/** An item before the follow boost; `buildFeed` adds `followed` and the boost. */
type Base = Omit<FeedItem, 'followed'>
const HOUR = 3_600_000
const DAY = 24 * HOUR
const JD_UNIX_EPOCH = 2_440_587.5

/** How far back each kind stays "news", and how far ahead an upcoming one is listed. */
export const AGE_LIMIT_MS = {
  quake: DAY,
  flare: 2 * DAY,
  cme: 2 * DAY,
  event: 3 * DAY,
  fireball: 7 * DAY,
} as const
export const AHEAD_LIMIT_MS = 7 * DAY
/** A pass that has just happened is still worth the line. */
const APPROACH_GRACE_MS = 12 * HOUR
/** Below the furthest upcoming pass (70 - 7 d * 4 = 42) and the quieter news kinds that are still ahead. */
const PASSED_APPROACH_RANK = 25
/** Kp 4 is "active" (the console voice's own cut for the aurora). */
const AURORA_KP = 4
/** A fresh hazard pulses for this long. */
const FRESH_MS = 6 * HOUR

const MAX_TEXT = 140
// Control characters, bidi overrides and marks, zero-width characters and line separators have no
// place in a row of words: Unicode categories Cc, Cf, Zl and Zp.
const UNSAFE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu

/** Untrusted text as one clipped line. React renders it as text; this only keeps it tidy. */
export function cleanText(raw: string | null | undefined, max = MAX_TEXT): string {
  const one = (raw ?? '').replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim()
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one
}

/** A time that may name no zone ("2026-11-29 08:00:00", CNEOS's), read as UTC. */
export function utcMs(raw: string): number {
  const iso = raw.trim().replace(' ', 'T')
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso) ? iso : `${iso}Z`)
}

/** "5 h ago", "20 min ago", "in 3 h": how far `ms` is from `nowMs`. */
export function ago(nowMs: number, ms: number): string {
  const diff = nowMs - ms
  const abs = Math.abs(diff)
  const text =
    abs >= DAY
      ? `${String(Math.floor(abs / DAY))} d`
      : abs >= HOUR
        ? `${String(Math.floor(abs / HOUR))} h`
        : `${String(Math.max(1, Math.floor(abs / 60_000)))} min`
  return diff >= 0 ? `${text} ago` : `in ${text}`
}

const jdToMs = (jd: number): number => (jd - JD_UNIX_EPOCH) * DAY

/** JPL's full name; a bare provisional designation loses its brackets: "(2026 UE2)" is "2026 UE2". */
const approachLabel = (name: string): string =>
  cleanText(/^\(([^()]*)\)$/.exec(name.trim())?.[1] ?? name, 60)

function quakeItem(quakes: readonly QuakeIn[], nowMs: number): Base[] {
  let best: QuakeIn | null = null
  for (const q of quakes) {
    if (q.mag === null || !Number.isFinite(q.time)) continue
    if (nowMs - q.time > AGE_LIMIT_MS.quake || q.time > nowMs + HOUR) continue
    if (best === null || q.mag > (best.mag ?? -Infinity)) best = q
  }
  if (best?.mag == null) return []
  // severity.ts is the one set of thresholds: M6 is a hazard, M4.5 is a watch.
  const status = quakeStatus(best.mag)
  const hazard = status === 'hazard'
  const depth = best.depthKm === null ? '' : `, ${String(Math.round(best.depthKm))} km down`
  return [
    {
      id: `quake-${best.id}`,
      kind: 'quake',
      tag: 'QUAKE',
      lead: { value: `M${best.mag.toFixed(1)}`, unit: null },
      title: 'Strongest quake, last 24 hours',
      detail: `${cleanText(best.place)}, ${ago(nowMs, best.time)}${depth}`,
      timeMs: best.time,
      key: 'Earth',
      tab: 'quakes',
      hazard,
      pulse: status !== 'nominal' && nowMs - best.time <= FRESH_MS,
      rank: hazard ? 90 : status === 'watch' ? 60 : 40,
    },
  ]
}

function approachItems(list: readonly ApproachIn[], nowMs: number): Base[] {
  return list
    .map((a) => ({ a, at: jdToMs(a.closeApproach.jd) }))
    .filter(
      ({ at }) =>
        Number.isFinite(at) && at >= nowMs - APPROACH_GRACE_MS && at <= nowMs + AHEAD_LIMIT_MS,
    )
    .sort((x, y) => x.a.closeApproach.distAu - y.a.closeApproach.distAu)
    .slice(0, 2)
    .map(({ a, at }): Base => {
      const flies = a.fine !== null
      const days = Math.max(0, (at - nowMs) / DAY)
      const passed = at < nowMs
      // Only an upcoming pass is news (#306): one that has gone by keeps its row, worded "passed",
      // below every upcoming item and without the ring.
      const soon = !passed && at - nowMs <= 1.5 * DAY
      return {
        id: `approach-${a.id}`,
        kind: 'approach',
        tag: 'APPROACH',
        lead: { value: lunarDistance(a.closeApproach.distAu), unit: 'LD' },
        title: `Asteroid ${approachLabel(a.name)} ${passed ? 'passed' : 'passes'}`,
        detail: `${approachUtc(a.closeApproach.date)}, ${ago(nowMs, at)}`,
        timeMs: at,
        // Without Horizons' samples the orrery has no place to fly to: the approaches list.
        key: flies ? a.id : L1_KEY,
        tab: flies ? null : 'approaches',
        hazard: false,
        pulse: flies && soon,
        rank: passed ? PASSED_APPROACH_RANK : Math.round(70 - days * 4),
      }
    })
}

function reentryItem(input: NonNullable<FeedInput['reentries']>, nowMs: number): Base[] {
  const week = reentriesWithin(input.list, nowMs, 7)
  const next = week[0]
  if (!next) return []
  const name = cleanText(input.names[next.noradId] ?? `NORAD ${next.noradId}`, 60)
  const at = Date.parse(next.decayEpoch)
  return [
    {
      id: 'reentry-week',
      kind: 'reentry',
      tag: 'RE-ENTRY',
      lead: { value: String(week.length), unit: null },
      title: week.length === 1 ? 'Re-entry due this week' : 'Re-entries due this week',
      detail: `Next: ${name}, ${reentryWhen(next)}`,
      timeMs: Number.isFinite(at) ? at : null,
      key: ISS_PLACE,
      tab: 'satellites',
      hazard: false,
      pulse: false,
      rank: Number.isFinite(at) && at - nowMs <= DAY ? 65 : 50,
    },
  ]
}

function weatherItem(wind: NonNullable<FeedInput['wind']>): Base[] {
  const { kp, speedKmS } = wind
  if (kp === null && speedKmS === null) return []
  const status = kp === null ? 'nominal' : kpStatus(kp)
  // Kp 5 is NOAA's G1, a minor storm; Kp 7 is G3, a strong one (severity.ts). Kp 4 is "active".
  const title =
    status === 'hazard'
      ? 'Strong geomagnetic storm under way'
      : status === 'watch'
        ? 'Geomagnetic storm under way'
        : kp !== null && kp >= AURORA_KP
          ? 'Aurora may reach lower latitudes'
          : 'Space weather is quiet'
  return [
    {
      id: 'weather-now',
      kind: 'weather',
      tag: 'SPACE WEATHER',
      lead: kp === null ? null : { value: `Kp ${String(Math.round(kp * 10) / 10)}`, unit: null },
      title,
      detail: speedKmS === null ? '' : `Solar wind ${String(Math.round(speedKmS))} km/s`,
      timeMs: null,
      key: 'Sun',
      tab: 'wind',
      hazard: status === 'hazard',
      pulse: status !== 'nominal',
      rank:
        status === 'hazard'
          ? 95
          : status === 'watch'
            ? 55
            : title === 'Space weather is quiet'
              ? 25
              : 35,
    },
  ]
}

/** X outranks M outranks C: a class string as a number, or -1 for text that is not one. */
function flareScore(cls: string | null | undefined): number {
  const m = /^([ABCMX])(\d+(?:\.\d+)?)$/i.exec((cls ?? '').trim())
  if (!m) return -1
  return 'ABCMX'.indexOf((m[1] ?? '').toUpperCase()) * 1000 + Number(m[2])
}

function flareItem(flares: readonly FlareIn[], nowMs: number): Base[] {
  let best: { f: FlareIn; at: number } | null = null
  for (const f of flares) {
    const at = utcMs(f.beginTime)
    const status = flareStatus(f.classType ?? null)
    if (!Number.isFinite(at) || (status !== 'watch' && status !== 'hazard')) continue
    if (nowMs - at > AGE_LIMIT_MS.flare || at > nowMs + HOUR) continue
    if (best === null || flareScore(f.classType) > flareScore(best.f.classType)) best = { f, at }
  }
  if (best === null) return []
  const cls = cleanText(best.f.classType, 12)
  const region = best.f.activeRegionNum == null ? '' : `, region ${String(best.f.activeRegionNum)}`
  const hazard = flareStatus(best.f.classType ?? null) === 'hazard'
  return [
    {
      id: `flare-${best.f.flrID}`,
      kind: 'flare',
      tag: 'SOLAR FLARE',
      lead: { value: cls, unit: null },
      title: 'Solar flare',
      detail: `${ago(nowMs, best.at)}${region}`,
      timeMs: best.at,
      key: 'Sun',
      tab: 'forecast',
      hazard,
      pulse: nowMs - best.at <= FRESH_MS * 2,
      rank: hazard ? 85 : 65,
    },
  ]
}

function cmeItem(cmes: readonly CmeIn[], nowMs: number): Base[] {
  let best: { c: CmeIn; at: number } | null = null
  for (const c of cmes) {
    const at = utcMs(c.startTime)
    if (!Number.isFinite(at) || c.speed == null) continue
    if (nowMs - at > AGE_LIMIT_MS.cme || at > nowMs + HOUR) continue
    if (best === null || at > best.at) best = { c, at }
  }
  if (best?.c.speed == null) return []
  const speed = Math.round(best.c.speed)
  const type = cleanText(best.c.type, 8)
  return [
    {
      id: `cme-${best.c.activityID}`,
      kind: 'cme',
      tag: 'CME',
      lead: { value: speed.toLocaleString('en-US'), unit: 'km/s' },
      title: 'Coronal mass ejection',
      detail: `${ago(nowMs, best.at)}${type ? `, type ${type}` : ''}`,
      timeMs: best.at,
      key: 'Sun',
      tab: 'wind',
      hazard: false,
      pulse: false,
      rank: speed >= 1000 ? 60 : 45,
    },
  ]
}

function eventItems(events: readonly EventIn[], nowMs: number): Base[] {
  return events
    .filter((e) => !e.closed)
    .map((e) => {
      const last = e.geometry[e.geometry.length - 1]
      return { e, at: last ? utcMs(last.date) : Number.NaN }
    })
    .filter(
      ({ at }) => Number.isFinite(at) && nowMs - at <= AGE_LIMIT_MS.event && at <= nowMs + HOUR,
    )
    .sort((a, b) => b.at - a.at)
    .slice(0, 2)
    .map(({ e, at }): Base => {
      const category = cleanText(e.categories[0]?.title, 40)
      return {
        id: `event-${e.id}`,
        kind: 'event',
        tag: category ? category.toUpperCase() : 'EVENT',
        lead: null,
        title: cleanText(e.title, 90),
        detail: `${category ? `${category}, ` : ''}${ago(nowMs, at)}`,
        timeMs: at,
        key: 'Earth',
        tab: 'hazards',
        hazard: false,
        pulse: false,
        rank: 35,
      }
    })
}

/** Palermo as a number; missing or unparseable sorts last. 0 is a real (serious) value. */
const palermoOf = (raw: string | undefined): number => {
  const n = parseFloat(raw ?? '')
  return Number.isNaN(n) ? -Infinity : n
}

function riskItem(list: readonly SentryIn[]): Base[] {
  const top = [...list].sort((a, b) => palermoOf(b.ps_cum) - palermoOf(a.ps_cum))[0]
  if (!top || palermoOf(top.ps_cum) === -Infinity) return []
  return [
    {
      id: `risk-${top.des}`,
      kind: 'risk',
      tag: 'IMPACT RISK',
      lead: { value: formatPalermo(top.ps_cum), unit: 'Palermo' },
      title: `Highest impact risk: ${cleanText(top.fullname ?? top.name ?? top.des, 60)}`,
      detail: 'JPL Sentry, a cumulative Palermo scale value',
      timeMs: null,
      key: L1_KEY,
      tab: 'risk',
      hazard: false,
      pulse: false,
      rank: 20,
      // The same object as a close approach is one story: the approach's line wins.
    },
  ]
}

function fireballItem(list: readonly FireballIn[], nowMs: number): Base[] {
  const newest = list
    .map((f) => ({ f, at: utcMs(f.date) }))
    .filter(
      ({ at }) => Number.isFinite(at) && nowMs - at <= AGE_LIMIT_MS.fireball && at <= nowMs + HOUR,
    )
    .sort((a, b) => b.at - a.at)[0]
  if (!newest) return []
  const alt = newest.f.alt ? `, ${cleanText(newest.f.alt, 8)} km up` : ''
  return [
    {
      id: `fireball-${newest.f.date}`,
      kind: 'fireball',
      tag: 'FIREBALL',
      // `formatKt` answers a dash for a missing energy; the row shows its tag instead of a dash.
      lead: Number.isFinite(parseFloat(newest.f.impactE ?? ''))
        ? { value: formatKt(newest.f.impactE), unit: null }
        : null,
      title: 'Fireball recorded by US government sensors',
      detail: `${ago(nowMs, newest.at)}${alt}`,
      timeMs: newest.at,
      key: L1_KEY,
      tab: 'fireballs',
      hazard: false,
      pulse: false,
      rank: nowMs - newest.at <= DAY ? 45 : 30,
    },
  ]
}

const LOADING: Feed<never> = { state: 'loading' }

/** The two voice sentences the hub keeps (people and the next launch; the Moon and the week's asteroids). */
function voiceItems(voice: FeedInput['voice']): Base[] {
  const input: VoiceInput = {
    quakes: LOADING,
    kp: LOADING,
    xray: LOADING,
    wind: LOADING,
    moon: voice.moon ?? LOADING,
    neo: voice.neo ?? LOADING,
    people: voice.people ?? LOADING,
    launch: voice.launch ?? LOADING,
    nearest: LOADING,
  }
  const items: Base[] = []
  // A loading or failed feed makes no claim (voice.ts says "Reading the instruments…" or that
  // a feed is down): those are not news, so only an answered primary feed gives a line.
  if (input.people.state === 'ok') {
    items.push({
      id: 'voice-orbit',
      kind: 'voice',
      tag: 'IN ORBIT',
      lead: null,
      title: voiceFor('orbit', input),
      detail: '',
      timeMs: null,
      key: ISS_PLACE,
      tab: 'launches',
      hazard: false,
      pulse: false,
      rank: 15,
    })
  }
  if (input.moon.state === 'ok') {
    items.push({
      id: 'voice-sky',
      kind: 'voice',
      tag: 'TONIGHT',
      lead: null,
      title: voiceFor('sky', input),
      detail: '',
      timeMs: null,
      key: MOON_KEY,
      tab: null,
      hazard: false,
      pulse: false,
      rank: 10,
    })
  }
  return items
}

/** The subject an item is about, so one story is told once: an object in two feeds. */
function subjectOf(item: FeedItem, input: FeedInput): string {
  if (item.kind === 'risk') {
    const des = item.id.slice('risk-'.length)
    const approach = input.approaches?.find((a) => a.des === des)
    return approach ? `object:${approach.id}` : `object:${des}`
  }
  if (item.kind === 'approach') {
    const approach = input.approaches?.find((a) => `approach-${a.id}` === item.id)
    return approach ? `object:${approach.id}` : item.id
  }
  return item.id
}

/**
 * The feed, ranked and cut to `limit` (the eight the hub shows; Expand asks for `Infinity`, #309).
 * Items whose subject another item already covers are dropped.
 */
export function buildFeed(input: FeedInput, limit = MAX_ITEMS): FeedItem[] {
  const { nowMs } = input
  const all: Base[] = [
    ...(input.quakes ? quakeItem(input.quakes, nowMs) : []),
    ...(input.approaches ? approachItems(input.approaches, nowMs) : []),
    ...(input.reentries ? reentryItem(input.reentries, nowMs) : []),
    ...(input.wind ? weatherItem(input.wind) : []),
    ...(input.donki ? flareItem(input.donki.flares, nowMs) : []),
    ...(input.donki ? cmeItem(input.donki.cmes, nowMs) : []),
    ...(input.events ? eventItems(input.events, nowMs) : []),
    ...(input.sentry ? riskItem(input.sentry) : []),
    ...(input.fireballs ? fireballItem(input.fireballs, nowMs) : []),
    ...voiceItems(input.voice),
  ]
  const followed = new Set(input.followed)
  const boosted: FeedItem[] = all.map((item) => {
    const follows = followed.has(item.key)
    return {
      ...item,
      followed: follows,
      rank: follows && !item.hazard ? FOLLOWED_FLOOR + item.rank / 10 : item.rank,
    }
  })
  const ordered = [...boosted].sort(
    (a, b) =>
      b.rank - a.rank ||
      (b.timeMs ?? -Infinity) - (a.timeMs ?? -Infinity) ||
      a.id.localeCompare(b.id),
  )
  const seenIds = new Set<string>()
  const seenSubjects = new Set<string>()
  const out: FeedItem[] = []
  for (const item of ordered) {
    const subject = subjectOf(item, input)
    if (seenIds.has(item.id) || seenSubjects.has(subject)) continue
    seenIds.add(item.id)
    seenSubjects.add(subject)
    out.push(item)
  }
  return out.slice(0, limit)
}

/**
 * The scene keys that have news, for the pulse: a drawn object only (a satellite is not drawn at
 * home), each once, in the feed's order.
 */
export function pulseKeys(items: readonly FeedItem[]): string[] {
  const keys: string[] = []
  for (const item of items) {
    if (item.pulse && !item.key.startsWith('sat:') && !keys.includes(item.key)) keys.push(item.key)
  }
  return keys
}
