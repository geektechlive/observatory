/**
 * /api/swpc-alerts headlines (#367). The server cuts one headline line out of each teletype
 * message. A cancellation ("CANCEL WARNING: ...") was not in the list of headline words, so its
 * summary fell back to the first line, "Space Weather Message Code: WARK05", and the panel's id
 * fallback then painted a cancelled warning as a hazard. The cache key moved to v2 so no cached v1
 * body (with that fallback summary) is served.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { onRequest } from '../../../functions/api/swpc-alerts'
import { swpcAlertStatus } from '../../../src/lib/swpcAlertTone'
import { installFakeCache, makeCtx } from './_fakeCache'

const msg = (code: string, body: string) =>
  `Space Weather Message Code: ${code}\r\nSerial Number: 1\r\nIssue Time: 2026 Dec 01 0501 UTC\r\n\r\n${body}\r\nValid From: 2026 Dec 01 0500 UTC`

const UPSTREAM = [
  {
    product_id: 'K05W',
    issue_datetime: '2026-12-01 05:01:48.073',
    message: msg('CANCEL', 'CANCEL WARNING: Geomagnetic K-index of 5 expected'),
  },
  {
    product_id: 'K05W',
    issue_datetime: '2026-12-01 04:00:00.000',
    message: msg('CANCEL', 'CANCELLATION: Geomagnetic K-index of 5 warning'),
  },
  {
    product_id: 'K05W',
    issue_datetime: '2026-12-01 03:00:00.000',
    message: msg('WARK05', 'WARNING: Geomagnetic K-index of 5 expected'),
  },
]

type Handler = (ctx: unknown) => Promise<Response>
const call = (tc: ReturnType<typeof makeCtx>) =>
  (onRequest as unknown as Handler)({ ...tc.ctx, env: {} })

describe('/api/swpc-alerts', () => {
  let store: ReturnType<typeof installFakeCache>

  beforeEach(() => {
    store = installFakeCache()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(UPSTREAM), { status: 200 })),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps a cancellation headline, and a cancelled warning ends neutral in the panel', async () => {
    const tc = makeCtx('https://observatory.test/api/swpc-alerts')
    const res = await call(tc)
    await tc.settle()
    const body = await res.json<{ alerts: { productId: string; summary: string }[] }>()
    // The feed is read newest last, so the server answers newest first: the warning, then the two.
    const summaries = body.alerts.map((a) => a.summary)
    expect(summaries).toEqual([
      'WARNING: Geomagnetic K-index of 5 expected',
      'CANCELLATION: Geomagnetic K-index of 5 warning',
      'CANCEL WARNING: Geomagnetic K-index of 5 expected',
    ])
    const [warning, ...cancelled] = body.alerts
    expect(swpcAlertStatus(warning?.productId ?? '', warning?.summary ?? '')).toBe('hazard')
    for (const a of cancelled) expect(swpcAlertStatus(a.productId, a.summary)).toBeNull()
  })

  it('caches under the v2 key, so no v1 body with the fallback summary is served', async () => {
    const tc = makeCtx('https://observatory.test/api/swpc-alerts')
    await call(tc)
    await tc.settle()
    const keys = [...store.keys()].map(decodeURIComponent)
    expect(keys.some((k) => k.includes('noaa:swpc-alerts:v2'))).toBe(true)
    expect(keys.some((k) => k.includes('noaa:swpc-alerts:v1'))).toBe(false)
  })
})
