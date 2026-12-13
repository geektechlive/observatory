/**
 * /api/aircraft (#390, #396). adsb.lol allows 500 requests a day per IP without a key, and
 * Cloudflare's IPs are shared, so the handler asks rarely, stops at the first refusal and never
 * replaces the last good aircraft with an empty list. Every failed region is recorded and named.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { onRequest } from '../../../functions/api/aircraft'
import { installFakeCache, makeCtx } from './_fakeCache'

type Handler = (ctx: unknown) => Promise<Response>
const call = (tc: ReturnType<typeof makeCtx>) =>
  (onRequest as unknown as Handler)({ ...tc.ctx, env: {} })

const GOOD = JSON.stringify({
  ac: [{ hex: 'abc123', flight: 'TST1 ', lat: 40, lon: -74, track: 90, alt_baro: 35000 }],
})

describe('/api/aircraft', () => {
  let store: ReturnType<typeof installFakeCache>
  beforeEach(() => {
    store = installFakeCache()
  })
  /** How long our own cache holds off asking adsb.lol again. */
  const heldOff = () =>
    new Headers([...store].find(([url]) => url.includes('neg'))?.[1].headers).get('Cache-Control')
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('answers cleanly when every region works', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(GOOD)),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    expect(res.status).toBe(200)
    expect(res.headers.get('X-Data-Degraded')).toBeNull()
    expect(res.headers.get('X-Error-Kind')).toBeNull()
  })

  it('names the upstream status when every region is refused', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('blocked', { status: 403 })),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    // Never the upstream's own status as ours, and never an empty list as an answer.
    expect(res.status).toBe(503)
    expect(res.headers.get('X-Error-Kind')).toBe('upstream')
    expect(res.headers.get('X-Upstream-Status')).toBe('403')
    expect(res.headers.get('X-Upstream-Detail')).toBe('http-403=8')
    expect(res.headers.get('X-Data-Source')).toBe('adsb.lol')
  })

  it('reports a timeout or network failure without a status', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed')
      }),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    expect(res.headers.get('X-Error-Kind')).toBe('upstream')
    expect(res.headers.get('X-Upstream-Detail')).toBe('network=8')
    expect(res.headers.get('X-Upstream-Status')).toBeNull()
  })

  it('reports a payload that fails the schema as a contract failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ ac: 'nope' }))),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    expect(res.status).toBe(500)
    expect(res.headers.get('X-Error-Kind')).toBe('contract')
    expect(res.headers.get('X-Upstream-Detail')).toBe('parse=8')
  })

  it('calls one unreadable region among good ones an upstream blip, not drift', async () => {
    let n = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        n += 1
        return n === 1
          ? new Response(JSON.stringify({ ac: 'nope' }))
          : new Response(JSON.stringify({ ac: [] }))
      }),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    expect(res.headers.get('X-Data-Degraded')).toBe('1')
    expect(res.headers.get('X-Error-Kind')).toBe('upstream')
    expect(res.headers.get('X-Upstream-Detail')).toBe('parse=1')
  })

  it('never has more than 6 region requests in flight (a Worker queues the rest, burning their timeout)', async () => {
    let inFlight = 0
    let peak = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        inFlight += 1
        peak = Math.max(peak, inFlight)
        await new Promise((r) => setTimeout(r, 5))
        inFlight -= 1
        return new Response(GOOD)
      }),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    expect(res.headers.get('X-Data-Degraded')).toBeNull()
    expect(peak).toBeGreaterThan(1)
    expect(peak).toBeLessThanOrEqual(6)
  })

  it('keeps the regions that worked when some fail, and still says why', async () => {
    let n = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        n += 1
        return n <= 2 ? new Response(GOOD) : new Response('broken', { status: 500 })
      }),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    const body = await res.json<{ aircraft: unknown[] }>()
    expect(body.aircraft).toHaveLength(1)
    expect(res.headers.get('X-Data-Degraded')).toBe('1')
    expect(res.headers.get('X-Upstream-Status')).toBe('500')
    expect(res.headers.get('X-Upstream-Detail')).toBe('http-500=6')
  })

  it('spends one request when adsb.lol says over quota, and waits as long as it asks (#390)', async () => {
    const fetchMock = vi.fn(
      async () => new Response('over quota', { status: 429, headers: { 'Retry-After': '1800' } }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(res.status).toBe(503)
    expect(res.headers.get('X-Error-Kind')).toBe('upstream')
    expect(res.headers.get('X-Upstream-Status')).toBe('429')
    expect(res.headers.get('X-Upstream-Detail')).toBe('http-429=1,skipped=7')
    expect(heldOff()).toBe('public, max-age=1800')
  })

  it('waits 15 minutes after a 429 that names no time', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('over quota', { status: 429 })),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    await call(tc)
    await tc.settle()
    expect(heldOff()).toBe('public, max-age=900')
  })

  it('waits 15 minutes after a 429 whose time is a date, not seconds', async () => {
    const headers = { 'Retry-After': 'Sun, 13 Dec 2026 18:00:00 GMT' }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('over quota', { status: 429, headers })),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    await call(tc)
    await tc.settle()
    expect(heldOff()).toBe('public, max-age=900')
  })

  it('starts no more regions once one is refused part way', async () => {
    let n = 0
    const fetchMock = vi.fn(async () => {
      n += 1
      const refused = n > 1
      await new Promise((r) => setTimeout(r, 5))
      return refused ? new Response('over quota', { status: 429 }) : new Response(GOOD)
    })
    vi.stubGlobal('fetch', fetchMock)
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    // The first alone, then at most the 6 already in flight.
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(7)
    expect(res.status).toBe(200)
    expect(res.headers.get('X-Data-Degraded')).toBe('1')
    expect(res.headers.get('X-Upstream-Detail')).toBe('http-429=6,skipped=1')
  })

  it('keeps the last good aircraft for an hour when every region fails, then says so', async () => {
    const t0 = Date.UTC(2026, 11, 13, 12)
    const now = vi.spyOn(Date, 'now').mockReturnValue(t0)
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const at = async (minutes: number) => {
      now.mockReturnValue(t0 + minutes * 60_000)
      const res = await call(tc)
      await tc.settle()
      return res
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(GOOD)),
    )
    await at(0)
    const down = vi.fn(async () => new Response('over quota', { status: 429 }))
    vi.stubGlobal('fetch', down)

    expect((await at(14)).headers.get('X-Cache')).toBe('HIT')
    expect(down).not.toHaveBeenCalled()
    await at(16)
    const stale = await at(59)
    expect(stale.headers.get('X-Cache')).toBe('STALE')
    expect((await stale.json<{ aircraft: unknown[] }>()).aircraft).toHaveLength(1)
    expect((await at(61)).status).toBe(503)
    now.mockRestore()
  })

  it('shares the cap between the regions, so the last ones are drawn too (#396)', async () => {
    // Each region answers 300 planes at its own longitude; Dubai, last in the list, only 20.
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const lon = Number(/\/lon\/(-?\d+)/.exec(url)?.[1])
        const count = lon === 55 ? 20 : 300
        return new Response(
          JSON.stringify({
            ac: Array.from({ length: count }, (_, i) => ({
              hex: `${String(lon)}:${String(i)}`,
              lat: 1,
              lon,
            })),
          }),
        )
      }),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    const { aircraft } = await res.json<{ aircraft: { lon: number }[] }>()
    const count = (lon: number) => aircraft.filter((a) => a.lon === lon).length
    expect(aircraft).toHaveLength(700)
    expect(count(55)).toBe(20)
    for (const lon of [-74, -118, -87, -95, 0, 2, 8]) {
      expect(count(lon)).toBeGreaterThanOrEqual(97)
      expect(count(lon)).toBeLessThanOrEqual(98)
    }
  })
})
