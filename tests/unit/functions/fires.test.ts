/**
 * /api/fires (#389). FIRMS answered HTTP 200 with a header-only CSV for Suomi NPP while NOAA-20
 * had ~770 kB of detections, and the empty list was cached as good for its 4 h TTL. The handler
 * now tries NOAA-20, NOAA-21 then Suomi NPP, stops at the first with rows, and answers an empty
 * or unreadable set as degraded with a short TTL.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { onRequest } from '../../../functions/api/fires'
import { installFakeCache, makeCtx } from './_fakeCache'

const FAKE_KEY = 'test-map-key-0000'
const HEADER =
  'latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight'
const row = (lat: number, lon: number, frp: number) =>
  `${String(lat)},${String(lon)},330.1,0.4,0.4,2026-12-03,1042,N20,n,2.0NRT,290.2,${String(frp)},D`

const CSV_WITH_ROWS = [HEADER, row(10, 20, 5), row(11, 21, 50), row(12, 22, 1)].join('\n')
const CSV_EMPTY = HEADER + '\n'

type Handler = (ctx: unknown) => Promise<Response>
const call = (tc: ReturnType<typeof makeCtx>) =>
  (onRequest as unknown as Handler)({ ...tc.ctx, env: { FIRMS_MAP_KEY: FAKE_KEY } })

const sourceOf = (url: string) => url.split('/')[7] ?? ''

function stubFetch(bySource: Record<string, () => Response>) {
  const fn = vi.fn(async (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const make = bySource[sourceOf(url)]
    if (!make) throw new Error(`unexpected source ${sourceOf(url)}`)
    return make()
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

describe('/api/fires', () => {
  let store: ReturnType<typeof installFakeCache>

  beforeEach(() => {
    store = installFakeCache()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('asks NOAA-20 first and stops there when it has rows', async () => {
    const fetchFn = stubFetch({ VIIRS_NOAA20_NRT: () => new Response(CSV_WITH_ROWS) })
    const tc = makeCtx('https://observatory.test/api/fires')
    const res = await call(tc)
    await tc.settle()
    const body = await res.json<{ fires: { frp: number }[]; total: number; source: string }>()
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(body.source).toBe('VIIRS_NOAA20_NRT')
    expect(body.total).toBe(3)
    expect(body.fires.map((f) => f.frp)).toEqual([50, 5, 1])
    expect(res.headers.get('X-Data-Degraded')).toBeNull()
    expect(store.size).toBe(1)
  })

  it('falls through a header-only CSV to the next source', async () => {
    const fetchFn = stubFetch({
      VIIRS_NOAA20_NRT: () => new Response(CSV_EMPTY),
      VIIRS_NOAA21_NRT: () => new Response(CSV_WITH_ROWS),
    })
    const tc = makeCtx('https://observatory.test/api/fires')
    const res = await call(tc)
    await tc.settle()
    const body = await res.json<{ total: number; source: string }>()
    expect(fetchFn).toHaveBeenCalledTimes(2)
    expect(body.source).toBe('VIIRS_NOAA21_NRT')
    expect(body.total).toBe(3)
    expect(res.headers.get('X-Data-Degraded')).toBeNull()
  })

  it('falls through a failing source to Suomi NPP', async () => {
    stubFetch({
      VIIRS_NOAA20_NRT: () => new Response('nope', { status: 500 }),
      VIIRS_NOAA21_NRT: () => new Response('Invalid MAP_KEY.'),
      VIIRS_SNPP_NRT: () => new Response(CSV_WITH_ROWS),
    })
    const tc = makeCtx('https://observatory.test/api/fires')
    const res = await call(tc)
    await tc.settle()
    expect((await res.json<{ source: string }>()).source).toBe('VIIRS_SNPP_NRT')
  })

  it('calls every source empty an upstream failure, never an answer to store', async () => {
    const fetchFn = stubFetch({
      VIIRS_NOAA20_NRT: () => new Response(CSV_EMPTY),
      VIIRS_NOAA21_NRT: () => new Response(CSV_EMPTY),
      VIIRS_SNPP_NRT: () => new Response(CSV_EMPTY),
    })
    const tc = makeCtx('https://observatory.test/api/fires')
    const res = await call(tc)
    await tc.settle()
    expect(fetchFn).toHaveBeenCalledTimes(3)
    expect(res.status).toBe(503)
    expect(res.headers.get('X-Error-Kind')).toBe('upstream')
    // Every source answered 200: no failed HTTP status to report.
    expect(res.headers.get('X-Upstream-Status')).toBeNull()
    expect((await res.json<{ error: string }>()).error).toBe(
      'FIRMS: no detections from any satellite',
    )
  })

  it('keeps serving the last good list, as STALE, when every source turns up empty', async () => {
    stubFetch({ VIIRS_NOAA20_NRT: () => new Response(CSV_WITH_ROWS) })
    const first = makeCtx('https://observatory.test/api/fires')
    await call(first)
    await first.settle()

    // Past the 4 h TTL, every source empty.
    vi.useFakeTimers({ now: Date.now() + 5 * 3600 * 1000 })
    try {
      stubFetch({
        VIIRS_NOAA20_NRT: () => new Response(CSV_EMPTY),
        VIIRS_NOAA21_NRT: () => new Response(CSV_EMPTY),
        VIIRS_SNPP_NRT: () => new Response(CSV_EMPTY),
      })
      const revalidate = makeCtx('https://observatory.test/api/fires')
      await call(revalidate)
      await revalidate.settle()
      const after = makeCtx('https://observatory.test/api/fires')
      const res = await call(after)
      await after.settle()
      expect(res.headers.get('X-Cache')).toBe('STALE')
      expect((await res.json<{ total: number }>()).total).toBe(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('names the failed HTTP status, not a 200 that carried error text', async () => {
    stubFetch({
      VIIRS_NOAA20_NRT: () => new Response('x', { status: 429 }),
      VIIRS_NOAA21_NRT: () => new Response('Invalid MAP_KEY.'),
      VIIRS_SNPP_NRT: () => new Response(CSV_EMPTY),
    })
    const tc = makeCtx('https://observatory.test/api/fires')
    const res = await call(tc)
    await tc.settle()
    expect(res.status).toBe(503)
    expect(res.headers.get('X-Upstream-Status')).toBe('429')
  })

  it('treats FIRMS error text as a failure, never as zero fires', async () => {
    stubFetch({
      VIIRS_NOAA20_NRT: () => new Response('Invalid MAP_KEY.'),
      VIIRS_NOAA21_NRT: () => new Response('Invalid MAP_KEY.'),
      VIIRS_SNPP_NRT: () => new Response('Invalid MAP_KEY.'),
    })
    const tc = makeCtx('https://observatory.test/api/fires')
    const res = await call(tc)
    await tc.settle()
    expect(res.status).toBe(503)
    expect(res.headers.get('X-Error-Kind')).toBe('upstream')
    expect(res.headers.get('X-Data-Degraded')).toBeNull()
  })

  it('never puts the map key in a response header or body', async () => {
    stubFetch({
      VIIRS_NOAA20_NRT: () => new Response(CSV_EMPTY),
      VIIRS_NOAA21_NRT: () => new Response('x', { status: 429 }),
      VIIRS_SNPP_NRT: () => new Response(CSV_EMPTY),
    })
    const tc = makeCtx('https://observatory.test/api/fires')
    const res = await call(tc)
    await tc.settle()
    const text = JSON.stringify([...res.headers]) + (await res.text())
    expect(text).not.toContain(FAKE_KEY)
  })
})
