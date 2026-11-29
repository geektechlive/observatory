/**
 * /api/solar-activity's NOAA scales (#293). The fixture is SWPC's own noaa-scales.json,
 * read 2026-11-29 22:33 UTC and kept as it came. Offset 0 is observed now; offset 1 is
 * the forecast for the SAME day (same DateStamp); offsets 2 and 3 are the next two days.
 * Forecast R and S carry probabilities and a null Scale; forecast G is still a scale.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { parseScales } from '../../../functions/api/_noaaScales'
import { onRequest } from '../../../functions/api/solar-activity'
import { SolarActivitySchema } from '../../../src/schemas/solarActivity'
import { installFakeCache, makeCtx } from './_fakeCache'
import SCALES from './fixtures/noaa-scales.json'

describe('parseScales', () => {
  it('keeps offsets 0 to 3, each with the date NOAA stamped on it', () => {
    const days = parseScales(SCALES)
    expect(days?.map((d) => [d.offset, d.date])).toEqual([
      [0, '2026-11-29'],
      [1, '2026-11-29'],
      [2, '2026-11-30'],
      [3, '2026-12-01'],
    ])
  })

  it('reads offset 0 as observed scales', () => {
    expect(parseScales(SCALES)?.[0]).toMatchObject({
      forecast: false,
      r: 0,
      s: 0,
      g: 0,
      rMinorProb: null,
      rMajorProb: null,
      sProb: null,
    })
  })

  it('reads a forecast day as probabilities, with R and S scales null rather than 0', () => {
    expect(parseScales(SCALES)?.[1]).toEqual({
      offset: 1,
      date: '2026-11-29',
      label: 'Today',
      forecast: true,
      r: null,
      s: null,
      g: 0,
      rMinorProb: 5,
      rMajorProb: 1,
      sProb: 1,
    })
  })

  it('keeps a forecast G scale as a scale', () => {
    const raw = structuredClone(SCALES) as Record<string, { G: { Scale: string } }>
    const day = raw['2']
    if (day) day.G.Scale = '3'
    expect(parseScales(raw)?.[2]?.g).toBe(3)
  })

  it('returns null for a payload that is not the NOAA shape', () => {
    expect(parseScales({ error: 'nope' })).toBeNull()
    expect(parseScales([])).toBeNull()
    expect(parseScales({ '0': { DateStamp: '2026-11-29' } })).toBeNull()
  })
})

type RawDay = Record<string, Record<string, string | null> | string | undefined>
type Raw = Record<string, RawDay>
/** The fixture with one edit applied, so a test changes exactly one thing. */
function edited(change: (raw: Raw) => void): unknown {
  const raw = structuredClone(SCALES) as unknown as Raw
  change(raw)
  return raw
}

describe('parseScales column labels (the UTC weekday is made here, once)', () => {
  it('calls offset 0 Now, the same-day forecast Today, then the UTC weekday of each later day', () => {
    expect(parseScales(SCALES)?.map((d) => d.label)).toEqual(['Now', 'Today', 'Mon', 'Tue'])
  })

  it('uses the weekday when the forecast is not for the observed day', () => {
    const days = parseScales(
      edited((raw) => {
        const one = raw['1']
        if (one) one['DateStamp'] = '2026-11-30'
      }),
    )
    expect(days?.[1]?.label).toBe('Mon')
  })
})

describe('parseScales with a malformed forecast day', () => {
  const offsets = (raw: unknown) => parseScales(raw)?.map((d) => d.offset)

  it('skips a later day with no G and keeps the others', () => {
    const raw = edited((r) => {
      const two = r['2']
      if (two) delete two['G']
    })
    expect(offsets(raw)).toEqual([0, 1, 3])
  })

  it('skips a day whose DateStamp is missing, and one whose DateStamp is garbled', () => {
    const missing = edited((r) => {
      const two = r['2']
      if (two) delete two['DateStamp']
    })
    const garbled = edited((r) => {
      const three = r['3']
      if (three) three['DateStamp'] = 'soon'
    })
    expect(offsets(missing)).toEqual([0, 1, 3])
    expect(offsets(garbled)).toEqual([0, 1, 2])
  })

  it('fails only when offset 0 is bad', () => {
    const noNow = edited((r) => {
      const zero = r['0']
      if (zero) delete zero['S']
    })
    expect(parseScales(noNow)).toBeNull()
    expect(parseScales(edited((r) => delete r['0']))).toBeNull()
  })

  it('reads an empty-string chance as null, not 0', () => {
    const raw = edited((r) => {
      const one = r['1']
      const rr = one?.['R']
      if (typeof rr === 'object') rr['MinorProb'] = ''
    })
    expect(parseScales(raw)?.[1]).toMatchObject({ rMinorProb: null, rMajorProb: 1 })
  })
})

describe('parseScales range checks', () => {
  function forecast(change: (day: Record<string, Record<string, string | null>>) => void) {
    return parseScales(
      edited((raw) => {
        const one = raw['1'] as unknown as Record<string, Record<string, string | null>>
        change(one)
      }),
    )?.[1]
  }

  it('keeps the edges: chances 0 and 100, scales 0 and 5', () => {
    const day = forecast((d) => {
      Object.assign(d['R'] ?? {}, { MinorProb: '0', MajorProb: '100' })
      Object.assign(d['G'] ?? {}, { Scale: '5' })
    })
    expect(day).toMatchObject({ rMinorProb: 0, rMajorProb: 100, g: 5 })
  })

  it('turns an out-of-range or garbled value into null', () => {
    const day = forecast((d) => {
      Object.assign(d['R'] ?? {}, { MinorProb: '101', MajorProb: '-1' })
      Object.assign(d['S'] ?? {}, { Prob: '5x' })
      Object.assign(d['G'] ?? {}, { Scale: '6' })
    })
    expect(day).toMatchObject({ rMinorProb: null, rMajorProb: null, sProb: null, g: null })
  })

  it('turns an out-of-range observed scale into null', () => {
    const days = parseScales(
      edited((raw) => {
        const zero = raw['0'] as unknown as Record<string, Record<string, string | null>>
        Object.assign(zero['R'] ?? {}, { Scale: '9' })
      }),
    )
    expect(days?.[0]?.r).toBeNull()
  })
})

const SCALES_URL = 'https://services.swpc.noaa.gov/products/noaa-scales.json'

function serve(scales: Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      return url === SCALES_URL ? scales : new Response('missing', { status: 404 })
    }),
  )
}

type Handler = (ctx: unknown) => Promise<Response>
const call = () =>
  (onRequest as unknown as Handler)(makeCtx('https://o.test/api/solar-activity').ctx)

describe('/api/solar-activity', () => {
  beforeEach(() => {
    installFakeCache()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('answers scales a client can parse, forecast probabilities included', async () => {
    serve(new Response(JSON.stringify(SCALES)))
    const res = await call()
    const body = SolarActivitySchema.parse(await res.json())
    expect(body.scales).toHaveLength(4)
    expect(body.scales[1]).toMatchObject({ forecast: true, r: null, rMinorProb: 5, sProb: 1 })
  })

  it('says why it is degraded when the scales feed is down (the X-ray feed is 404 here)', async () => {
    serve(new Response('down', { status: 503 }))
    const res = await call()
    expect(res.headers.get('X-Data-Degraded')).toBe('1')
    expect(res.headers.get('X-Error-Kind')).toBe('upstream')
  })
})
