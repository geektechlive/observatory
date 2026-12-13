// Shared response-cache helper backed by the Cloudflare Cache API (`caches.default`).
//
// Why not KV: the free-tier KV budget is 1,000 writes/day. Every endpoint's cache
// TTL equals its client refetch interval, so under continuous polling nearly every
// request was a cache miss → a KV write, which blew the daily budget. The Cache API
// is free and unmetered for HTTP response caching. Trade-offs vs KV:
//   - per-colo, not global → more upstream fetches (free, and well within source
//     rate limits at this traffic);
//   - entries are evictable at any time → not durable storage. Anything that needs a
//     durable fallback (e.g. the launches and TLE snapshots) must stay on KV.
//
// Underscore-prefixed filename so Pages does not route it as an endpoint.

const NEG_TTL_SECONDS = 60
const DEFAULT_TIMEOUT_MS = 8000
// A positive entry outlives its TTL by this much so it can be served, marked STALE,
// when the upstream fails. Freshness is decided in code from X-Cached-At, not by eviction.
const STALE_WINDOW_SECONDS = 86_400
// Browsers should come back soon for a STALE answer: the upstream may be back already.
const STALE_CLIENT_MAX_AGE_SECONDS = 60

/**
 * Why a producer failed. `contract` means the upstream answered but its payload broke our
 * schema (shape drift: retrying will not fix it, so monitors must fail fast). `upstream`
 * means it was unavailable (timeouts, 5xx: worth a retry). Sent as `X-Error-Kind`.
 */
export type ErrorKind = 'contract' | 'upstream'
const ERROR_KIND_HEADER = 'X-Error-Kind'

interface CacheCtx {
  // The Pages Function EventContext: we need the request (for an on-zone cache key)
  // and waitUntil (to store without blocking the response).
  request: { url: string }
  waitUntil(promise: Promise<unknown>): void
}

// A producer either yields a cacheable JSON body, or returns a raw Response.
// A 2xx Response is a producer-supplied pass-through returned uncached (no producer
// uses it today); a non-2xx Response is an error and gets negative-cached.
export type CacheableResult =
  | { body: string; ttl?: number; extraHeaders?: Record<string, string>; degraded?: boolean }
  | Response

/** Thrown by `fetchUpstream` on a timeout or network failure. Always maps to a 503. */
export class UpstreamError extends Error {
  readonly status = 503
  constructor(message: string) {
    super(message)
    this.name = 'UpstreamError'
  }
}

/**
 * `fetch` with a hard deadline. A hung upstream would otherwise pin the Function until
 * the platform kills it, so every upstream call gets an AbortSignal.timeout merged with
 * whatever signal the caller passed. Timeouts and network errors surface as UpstreamError.
 */
export async function fetchUpstream(
  url: string,
  init?: RequestInit,
  opts?: { timeoutMs?: number },
): Promise<Response> {
  const deadline = AbortSignal.timeout(opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const signal = init?.signal ? AbortSignal.any([init.signal, deadline]) : deadline
  try {
    return await fetch(url, { ...init, signal })
  } catch (err) {
    throw new UpstreamError(
      `Upstream fetch failed: ${err instanceof Error ? err.message : String(err)}`,
    )
  }
}

/**
 * Our error statuses. Never 502 or 504: on the custom domain Cloudflare replaces an
 * origin 502/504 with its own plain "error code: 502" page, dropping our JSON body and
 * X-Error-Kind, and only Enterprise zones can turn that off (#61). 503 and 500 pass
 * through untouched.
 */
const UPSTREAM_STATUS = 503
const CONTRACT_STATUS = 500

/**
 * The upstream was unavailable. Always a 503; the upstream's own status is never
 * proxied (a NASA 429 must not read as ours), but it is recorded in
 * `X-Upstream-Status` for debugging. `message` must be our own text, never upstream body text.
 */
export function upstreamError(upstreamStatus: number, message: string): Response {
  const res = errorResponse(UPSTREAM_STATUS, message, 'upstream')
  res.headers.set('X-Upstream-Status', String(upstreamStatus))
  return res
}

/**
 * The upstream answered, but its payload failed our schema or parsed to nothing usable.
 * Always a 500, marked `X-Error-Kind: contract` so the health check never retries it and
 * never accepts a STALE fallback for it: shape drift has to alert.
 */
export function contractError(message: string): Response {
  return errorResponse(CONTRACT_STATUS, message, 'contract')
}

function errorResponse(status: number, message: string, kind: ErrorKind): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json', [ERROR_KIND_HEADER]: kind },
  })
}

function statusFor(kind: ErrorKind): number {
  return kind === 'contract' ? CONTRACT_STATUS : UPSTREAM_STATUS
}

function errorKindOf(res: Response): ErrorKind {
  return res.headers.get(ERROR_KIND_HEADER) === 'contract' ? 'contract' : 'upstream'
}

// The Cache API only caches when the cache-key URL is on a hostname the zone serves.
// Derive the key from the incoming request's own origin so it is always on-zone
// (observatory.geektechlive.com in prod, *.pages.dev in previews) — an off-zone host
// makes cache.put() a silent no-op and every lookup a permanent miss.
function keyToRequest(origin: string, key: string): Request {
  return new Request(`${origin}/__cache/${encodeURIComponent(key)}`, { method: 'GET' })
}

/** Age in whole seconds and the stored TTL of a positive entry. */
function entryTiming(entry: Response): { age: number; ttl: number } {
  const ttl = Number(entry.headers.get('X-Cache-TTL'))
  const cachedAt = Number(entry.headers.get('X-Cached-At'))
  // Entries written before X-Cached-At existed report age 0 and replay the full TTL,
  // rather than clamping every pre-rollout entry to max-age=0.
  const age =
    Number.isFinite(cachedAt) && cachedAt > 0
      ? Math.max(0, Math.floor((Date.now() - cachedAt) / 1000))
      : 0
  return { age, ttl: Number.isFinite(ttl) && ttl > 0 ? ttl : 0 }
}

/** Replay a stored positive entry, ageing its Cache-Control rather than resetting it. */
async function replayHit(hit: Response, age: number, ttl: number): Promise<Response> {
  const body = await hit.text()
  const headers = new Headers(hit.headers)
  headers.set('X-Cache', 'HIT')
  headers.set('Cache-Control', `public, max-age=${Math.max(0, ttl - age)}`)
  headers.set('X-Data-Age', String(age))
  // X-Data-Degraded, if the producer set it, rides along in the stored headers.
  return new Response(body, { status: 200, headers })
}

/**
 * Serve an expired positive entry because the upstream just failed. It is real data,
 * only old, so it goes out as a 200 marked STALE with why (`X-Stale-Status`,
 * `X-Error-Kind`) and how old (`X-Data-Age`), and the monitor decides whether that is OK.
 */
async function serveStale(
  stale: Response,
  age: number,
  status: number,
  kind: ErrorKind,
): Promise<Response> {
  const body = await stale.text()
  const headers = new Headers(stale.headers)
  headers.set('X-Cache', 'STALE')
  headers.set('Cache-Control', `public, max-age=${STALE_CLIENT_MAX_AGE_SECONDS}`)
  headers.set('X-Data-Age', String(age))
  headers.set('X-Stale-Status', String(status))
  headers.set(ERROR_KIND_HEADER, kind)
  return new Response(body, { status: 200, headers })
}

/** Status of a stored negative entry, clamped to a real error status. */
function negStatus(negHit: Response): number {
  const raw = Number(negHit.headers.get('X-Neg-Status'))
  // An entry stored before #61 may say 502 or 504; Cloudflare would replace those.
  if (raw === 502 || raw === 504) return UPSTREAM_STATUS
  return Number.isFinite(raw) && raw >= 400 && raw <= 599 ? raw : UPSTREAM_STATUS
}

/** Replay a stored negative entry at its real status. */
async function replayNeg(negHit: Response): Promise<Response> {
  const body = await negHit.text()
  const headers = new Headers(negHit.headers)
  headers.set('X-Cache', 'NEG')
  headers.set('Cache-Control', NEG_CLIENT_CACHE_CONTROL)
  return new Response(body, { status: negStatus(negHit), headers })
}

/** A producer's error headers that its negative entry keeps. */
const PASSED_ERROR_HEADERS = [
  'X-Upstream-Status',
  'X-Upstream-Detail',
  'X-Data-Source',
  'Retry-After',
  'X-Queue',
] as const

/** What a visitor's browser may hold of an error: never more than a minute, however long we wait. */
const NEG_CLIENT_CACHE_CONTROL = `public, max-age=${NEG_TTL_SECONDS}`

/** How long to leave a failing upstream alone: its Retry-After in seconds, within the caller's cap. */
function negativeTtl(from: Headers | null, maxSeconds: number): number {
  const asked = Number(from?.get('Retry-After') ?? NaN)
  if (!Number.isFinite(asked)) return NEG_TTL_SECONDS
  return Math.max(NEG_TTL_SECONDS, Math.min(Math.ceil(asked), maxSeconds))
}

/**
 * Store a short-lived negative entry so a failing upstream is retried at most once per
 * minute (or per Retry-After, see `maxNegativeSeconds`) instead of on every request. Stored at
 * status 200 with the real status in X-Neg-Status so the Cache API never rejects the entry.
 */
function storeNegative(
  slot: CacheSlot,
  status: number,
  body: string,
  kind: ErrorKind,
  from: Headers | null = null,
): Response {
  const { ctx, cache, negReq } = slot
  const ttl = negativeTtl(from, slot.maxNegativeSeconds)
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': `public, max-age=${ttl}`,
    'X-Cache-TTL': String(ttl),
    'X-Neg-Status': String(status),
    [ERROR_KIND_HEADER]: kind,
  })
  // What the producer's error said about itself, kept for the replay too: the upstream's
  // status, and a queue's refusal and wait (#237, functions/api/_jpl.ts).
  for (const name of PASSED_ERROR_HEADERS) {
    const value = from?.get(name) ?? null
    if (value !== null) headers.set(name, value)
  }
  ctx.waitUntil(cache.put(negReq, new Response(body, { status: 200, headers })))

  const out = new Headers(headers)
  out.set('X-Cache', 'NEG')
  out.set('Cache-Control', NEG_CLIENT_CACHE_CONTROL)
  return new Response(body, { status, headers: out })
}

/**
 * Replay an expired positive entry straight away while a fresh one is fetched behind it
 * (#83). A low-traffic site usually finds its entry expired, so without this nearly every
 * visitor waited for NASA or NOAA. `max-age=0` keeps the CDN and the browser from holding
 * the old answer, so the next request finds the fresh one.
 */
async function replayRevalidating(entry: Response, age: number): Promise<Response> {
  const body = await entry.text()
  const headers = new Headers(entry.headers)
  headers.set('X-Cache', 'REVALIDATING')
  headers.set('Cache-Control', 'public, max-age=0')
  headers.set('X-Data-Age', String(age))
  return new Response(body, { status: 200, headers })
}

interface CacheSlot {
  ctx: CacheCtx
  cache: Cache
  key: string
  cacheReq: Request
  negReq: Request
  ttlSeconds: number
  maxNegativeSeconds: number
}

/**
 * Run the producer once and store what it gave: a positive entry (returned as MISS) or a
 * negative one (returned at its error status). Never rejects, so it is safe to hand to
 * `waitUntil` for a background refresh.
 */
async function produceAndStore(
  slot: CacheSlot,
  produce: () => Promise<CacheableResult>,
): Promise<Response> {
  const { ctx, cache, key, cacheReq } = slot

  let result: CacheableResult
  const started = Date.now()
  try {
    result = await produce()
  } catch (err) {
    console.warn(`[cache] producer threw for ${key}:`, err)
    // An unparseable body (upstream.json() on an HTML 200) is shape drift, not an outage.
    const isContract = err instanceof SyntaxError
    const kind: ErrorKind = isContract ? 'contract' : 'upstream'
    const body = JSON.stringify({
      error: isContract ? 'Invalid upstream response' : 'Upstream unavailable',
    })
    return storeNegative(slot, statusFor(kind), body, kind)
  }

  if (result instanceof Response) {
    // 2xx: a producer-supplied pass-through, returned uncached.
    if (result.ok) return result
    const kind = errorKindOf(result)
    const body = (await result.text()) || JSON.stringify({ error: 'Upstream error' })
    return storeNegative(slot, statusFor(kind), body, kind, result.headers)
  }

  const effectiveTtl = result.ttl ?? slot.ttlSeconds
  const baseHeaders = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': `public, max-age=${effectiveTtl}`,
    'X-Cache-TTL': String(effectiveTtl),
    // Stored so a HIT can report real age instead of replaying the full TTL.
    'X-Cached-At': String(Date.now()),
    ...(result.extraHeaders ?? {}),
    // How long the upstream took. Stored, so every HIT reports the refresh behind it:
    // with #83 visitors no longer wait for it, so the health check reads it here (#86).
    'X-Produce-Ms': String(Date.now() - started),
  })
  if (result.degraded === true) baseHeaders.set('X-Data-Degraded', '1')

  // The stored copy lives past its TTL (Cache-Control drives Cache API eviction) so it
  // can back a REVALIDATING or STALE answer; the copy returned keeps the plain TTL.
  const storedHeaders = new Headers(baseHeaders)
  storedHeaders.set('Cache-Control', `public, max-age=${effectiveTtl + STALE_WINDOW_SECONDS}`)
  // The body is a string, so a fresh Response per consumer is enough; no clone needed.
  ctx.waitUntil(
    cache.put(cacheReq, new Response(result.body, { status: 200, headers: storedHeaders })),
  )

  const missHeaders = new Headers(baseHeaders)
  missHeaders.set('X-Cache', 'MISS')
  missHeaders.set('X-Data-Age', '0')
  return new Response(result.body, { status: 200, headers: missHeaders })
}

/**
 * Cache-first JSON wrapper with stale-while-revalidate and stale-if-error.
 *
 * Lookup order is positive key, then `${key}:neg`, so a negative entry can never shadow
 * a fresh good entry. A positive entry younger than its TTL replays with `X-Cache: HIT`,
 * an aged `Cache-Control: max-age` derived from the stored `X-Cached-At`, and
 * `X-Data-Age`. Positive entries are stored for TTL + 24 h; past the TTL they are not
 * served as fresh, but are held for the two fallbacks below.
 *
 * An expired entry with no live negative entry replays at once as `X-Cache: REVALIDATING`
 * while `produce()` runs in `waitUntil` (#83). Its success replaces the entry; its failure
 * writes the negative entry, so the next request gets `X-Cache: STALE` (see `serveStale`)
 * with the failure's `X-Error-Kind`. The health check re-asks after a REVALIDATING answer.
 *
 * With nothing to fall back on, `produce()` runs while the caller waits. A `{ body }`
 * result is stored and returned with `X-Cache: MISS`; `degraded: true` adds
 * `X-Data-Degraded: 1` to both the stored and the returned headers (a degraded payload is
 * still a real answer). A 2xx `Response` passes through uncached. A non-2xx `Response` or
 * a thrown error is negative-cached for 60 s, keeping its `X-Error-Kind`.
 *
 * Concurrent requests during a refresh each start one; the CDN in front collapses most.
 *
 * @param ctx          context exposing `request` + `waitUntil` (the EventContext)
 * @param key          stable cache key (mirrors the old KV key)
 * @param ttlSeconds   default freshness; a producer may override via `result.ttl`
 * @param produce      builds the fresh payload on a cache miss
 * @param opts.staleIfError  false for an inner raw-feed cache nested in a handler's own
 *                     cache: an old raw body would be parsed and re-cached by the outer
 *                     layer as a fresh MISS, hiding its age. It turns off both fallbacks.
 * @param opts.maxStaleSeconds  the oldest entry either fallback may serve, for data that is
 *                     wrong rather than old after a while (aircraft, #390). Default: the 24 h
 *                     the entry is stored.
 * @param opts.maxNegativeSeconds  lets a negative entry last as long as the error's
 *                     `Retry-After` (seconds), up to this, for an upstream with a daily quota
 *                     (#390). Default: always 60 s.
 */
export async function cachedJson(
  ctx: CacheCtx,
  key: string,
  ttlSeconds: number,
  produce: () => Promise<CacheableResult>,
  opts: { staleIfError?: boolean; maxStaleSeconds?: number; maxNegativeSeconds?: number } = {},
): Promise<Response> {
  const cache = caches.default
  const origin = new URL(ctx.request.url).origin
  const slot: CacheSlot = {
    ctx,
    cache,
    key,
    cacheReq: keyToRequest(origin, key),
    negReq: keyToRequest(origin, `${key}:neg`),
    ttlSeconds,
    maxNegativeSeconds: opts.maxNegativeSeconds ?? NEG_TTL_SECONDS,
  }

  const hit = await cache.match(slot.cacheReq)
  const timing = hit ? entryTiming(hit) : undefined
  if (hit && timing && timing.age <= timing.ttl) return replayHit(hit, timing.age, timing.ttl)
  const stale =
    hit &&
    timing &&
    opts.staleIfError !== false &&
    timing.age <= (opts.maxStaleSeconds ?? Number.POSITIVE_INFINITY)
      ? { entry: hit, age: timing.age }
      : undefined

  const negHit = await cache.match(slot.negReq)
  if (negHit) {
    return stale
      ? serveStale(stale.entry, stale.age, negStatus(negHit), errorKindOf(negHit))
      : replayNeg(negHit)
  }

  if (stale) {
    ctx.waitUntil(produceAndStore(slot, produce))
    return replayRevalidating(stale.entry, stale.age)
  }
  return produceAndStore(slot, produce)
}
