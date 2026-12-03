/**
 * What `fetchSunMoon` does when the endpoint fails and the browser must work the times out (#381):
 * which statuses fall back, and what a failure of the compute itself looks like. The compute
 * module is mocked per test so each path (it loads, it cannot load, it throws) is reachable.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SunMoon } from '@/schemas/sunMoon'

const QUERY = { lat: 41.88, lon: -87.63, tz: -6, date: '2026-12-02' }

const COMPUTED = { date: '2026-12-02', computed: true } as unknown as SunMoon

function stubFetch(status: number) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve({}),
      headers: { get: () => null },
    }),
  )
}

async function freshFetcher() {
  vi.resetModules()
  return (await import('@/lib/api/sunMoon')).fetchSunMoon
}

beforeEach(() => {
  vi.resetModules()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.doUnmock('@/lib/sunMoonCompute')
})

describe('fetchSunMoon fallback', () => {
  it.each([429, 500, 502, 503, 504])('computes locally when the endpoint answers %i', async (s) => {
    vi.doMock('@/lib/sunMoonCompute', () => ({ computeSunMoon: () => COMPUTED }))
    stubFetch(s)
    const fetchSunMoon = await freshFetcher()
    await expect(fetchSunMoon(QUERY)).resolves.toBe(COMPUTED)
  })

  it.each([400, 404])('does not compute when the endpoint answers %i', async (s) => {
    vi.doMock('@/lib/sunMoonCompute', () => ({ computeSunMoon: () => COMPUTED }))
    stubFetch(s)
    const fetchSunMoon = await freshFetcher()
    await expect(fetchSunMoon(QUERY)).rejects.toThrow(`Sun/Moon fetch failed: ${String(s)}`)
  })

  it('surfaces the original failure, quietly, when the compute chunk cannot load', async () => {
    vi.doMock('@/lib/sunMoonCompute', () => {
      throw new Error('Failed to fetch dynamically imported module')
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    stubFetch(503)
    const fetchSunMoon = await freshFetcher()
    await expect(fetchSunMoon(QUERY)).rejects.toThrow('Sun/Moon fetch failed: 503')
    expect(warn).not.toHaveBeenCalled()
  })

  it('logs the real error, and still surfaces the original failure, when the compute throws', async () => {
    const boom = new TypeError('bad series term')
    vi.doMock('@/lib/sunMoonCompute', () => ({
      computeSunMoon: () => {
        throw boom
      },
    }))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    stubFetch(503)
    const fetchSunMoon = await freshFetcher()
    await expect(fetchSunMoon(QUERY)).rejects.toThrow('Sun/Moon fetch failed: 503')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]).toContain(boom)
  })
})
