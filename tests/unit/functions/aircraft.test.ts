/**
 * /api/aircraft (#390). Every adsb.lol region fetch failed from Cloudflare and the handler
 * swallowed why, so the degraded answer could not say whether it was a refusal, a schema change
 * or a timeout. It now records each region's failure and names it on the degraded answer.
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
  beforeEach(() => {
    installFakeCache()
  })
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
    // Never the upstream's own status as ours.
    expect(res.status).toBe(200)
    expect(res.headers.get('X-Data-Degraded')).toBe('1')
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
    expect(res.headers.get('X-Data-Degraded')).toBe('1')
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
        return n <= 2 ? new Response(GOOD) : new Response('slow down', { status: 429 })
      }),
    )
    const tc = makeCtx('https://observatory.test/api/aircraft')
    const res = await call(tc)
    await tc.settle()
    const body = await res.json<{ aircraft: unknown[] }>()
    expect(body.aircraft).toHaveLength(1)
    expect(res.headers.get('X-Data-Degraded')).toBe('1')
    expect(res.headers.get('X-Upstream-Status')).toBe('429')
    expect(res.headers.get('X-Upstream-Detail')).toBe('http-429=6')
  })
})
