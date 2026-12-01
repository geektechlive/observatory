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

  it('caches under the v3 key, so no v2 body without the full text is served (#300)', async () => {
    const tc = makeCtx('https://observatory.test/api/swpc-alerts')
    await call(tc)
    await tc.settle()
    const keys = [...store.keys()].map(decodeURIComponent)
    expect(keys.some((k) => k.includes('noaa:swpc-alerts:v3'))).toBe(true)
    expect(keys.some((k) => k.includes('noaa:swpc-alerts:v2'))).toBe(false)
  })

  it('sends the whole message from its headline on, beside the short headline (#300)', async () => {
    const long = `WARNING: Geomagnetic K-index of 5 expected\r\nValid From: 2026 Dec 01 0500 UTC\r\n\r\nNOAA Scale: G1 (Minor) ${'x'.repeat(200)}`
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify([
              {
                product_id: 'K05W',
                issue_datetime: '2026-12-01 03:00:00.000',
                message: msg('WARK05', long),
              },
            ]),
            { status: 200 },
          ),
      ),
    )
    const tc = makeCtx('https://observatory.test/api/swpc-alerts')
    const res = await call(tc)
    await tc.settle()
    const body = await res.json<{ alerts: { summary: string; text: string }[] }>()
    const [alert] = body.alerts
    expect(alert?.summary).toBe('WARNING: Geomagnetic K-index of 5 expected')
    expect(alert?.text.startsWith('WARNING: Geomagnetic K-index of 5 expected\n')).toBe(true)
    expect(alert?.text).toContain('NOAA Scale: G1 (Minor)')
    expect(alert?.text).not.toContain('Serial Number')
    expect(alert?.text).not.toContain('\r')
    // The summary is still the 120-character cut for the console.
    expect(alert?.summary.length).toBeLessThanOrEqual(120)
  })

  it('bounds the text to a safe size for the Worker CPU budget (#300)', async () => {
    const huge = `ALERT: Something\r\n${'y'.repeat(20_000)}`
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify([
              { product_id: 'X1', issue_datetime: '2026-12-01 03:00:00.000', message: huge },
            ]),
            { status: 200 },
          ),
      ),
    )
    const tc = makeCtx('https://observatory.test/api/swpc-alerts')
    const res = await call(tc)
    await tc.settle()
    const body = await res.json<{ alerts: { text: string }[] }>()
    expect(body.alerts[0]?.text.length).toBeLessThanOrEqual(1500)
  })

  async function answerWith(message: string): Promise<{ summary: string; text: string }> {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify([
              { product_id: 'X1', issue_datetime: '2026-12-01 03:00:00.000', message },
            ]),
            { status: 200 },
          ),
      ),
    )
    const tc = makeCtx('https://observatory.test/api/swpc-alerts')
    const res = await call(tc)
    await tc.settle()
    const body = await res.json<{ alerts: { summary: string; text: string }[] }>()
    return body.alerts[0] ?? { summary: '', text: '' }
  }

  it('finds the headline however long the preamble before it is (#300)', async () => {
    const message = `Space Weather Message Code: X\r\n${'preamble line\r\n'.repeat(1000)}WARNING: Deep headline\r\nValid From: now`
    const alert = await answerWith(message)
    expect(alert.summary).toBe('WARNING: Deep headline')
    expect(alert.text).toBe('WARNING: Deep headline\nValid From: now')
  })

  it('cuts at a line break, with no half line and no trailing space (#300)', async () => {
    const message = `ALERT: Head\r\n${'0123456789 '.repeat(20)}\r\n`.repeat(20)
    const { text } = await answerWith(message)
    expect(text.length).toBeLessThanOrEqual(1500)
    expect(text).toBe(text.trimEnd())
    // Every line is whole: the head, or one full 220-character line (trailing space trimmed).
    for (const line of text.split('\n')) {
      expect(['ALERT: Head', '0123456789 '.repeat(20).trim(), '']).toContain(line)
    }
  })

  it('keeps a message with no headline word, from its first line (#367)', async () => {
    const alert = await answerWith('Space Weather Message Code: ODD\r\nSerial Number: 1')
    expect(alert.summary).toBe('Space Weather Message Code: ODD')
    expect(alert.text).toContain('Serial Number: 1')
  })
})
