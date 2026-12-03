import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook } from '@testing-library/react'
import type React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useOrreryNeo } from '@/hooks/useOrreryNeo'

// #333: the close approaches (160 kB) are not needed for the first frame, so on the preview home
// the page holds them until the poster has lifted. A held hook makes no request; released, it does.
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function wrapperFor(client: QueryClient) {
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
}

describe('useOrreryNeo, held (#333)', () => {
  it('makes no request while held, and asks once it is released', () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(
      () => new Promise<Response>(() => undefined),
    )
    vi.stubGlobal('fetch', fetchMock)
    const client = new QueryClient()
    const { rerender } = renderHook(({ enabled }) => useOrreryNeo(enabled), {
      wrapper: wrapperFor(client),
      initialProps: { enabled: false },
    })
    expect(fetchMock).not.toHaveBeenCalled()
    rerender({ enabled: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/orrery-neo')
  })

  it('asks at once with no argument, as the default site does', () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(
      () => new Promise<Response>(() => undefined),
    )
    vi.stubGlobal('fetch', fetchMock)
    renderHook(() => useOrreryNeo(), { wrapper: wrapperFor(new QueryClient()) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
