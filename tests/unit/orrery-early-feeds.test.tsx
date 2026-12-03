import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import type React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { prefetchOrreryBodies } from '@/hooks/orreryBodiesQuery'
import { useOrreryBodies } from '@/hooks/useOrreryBodies'

// #334: on the preview home the orrery's craft data used to start downloading only when
// OrreryPage ran, one hop after the chunks. main.tsx now starts it with the chunk prefetch;
// the page's own hook must then reuse that request, not make a second one.
const BODIES = {
  generatedAt: '2026-11-07T00:00:00.000Z',
  coarseFetchedAt: null,
  frame: 'ecliptic-J2000',
  center: 'Sun',
  timeScale: 'TDB',
  units: { position: 'au', velocity: 'au/day' },
  sourceType: 'ephemeris',
  provider: 'jpl-horizons',
  bodies: [],
  missing: [],
}

function answer() {
  return new Response(JSON.stringify(BODIES), { status: 200 })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the orrery bodies, asked for early (#334)', () => {
  it('starts the request synchronously, before any component has run', () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(() => Promise.resolve(answer()))
    vi.stubGlobal('fetch', fetchMock)
    prefetchOrreryBodies(new QueryClient())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/orrery-bodies')
  })

  it('is the answer the page then uses: one request in all, in flight or settled', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(answer()))
    vi.stubGlobal('fetch', fetchMock)
    const client = new QueryClient()
    prefetchOrreryBodies(client)
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const { result } = renderHook(() => useOrreryBodies(), { wrapper })
    await waitFor(() => {
      expect(result.current.data).toBeDefined()
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
