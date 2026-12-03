import { describe, expect, it, vi } from 'vitest'

import { createOrreryPrefetch } from '@/lib/orreryPrefetch'

// #168: the orrery's page and renderer (with three.js, which the renderer's own preload
// list brings along) used to arrive in two hops, the second only once the first had run.
// Starting both together, before React renders, leaves no chain.
describe('createOrreryPrefetch', () => {
  it('starts the page and the renderer together, before either has arrived', () => {
    const page = vi.fn(() => new Promise<unknown>(() => undefined))
    const renderer = vi.fn(() => new Promise<unknown>(() => undefined))
    void createOrreryPrefetch({ page, renderer })()
    expect(page).toHaveBeenCalledTimes(1)
    expect(renderer).toHaveBeenCalledTimes(1)
  })

  it('loads once however often it is asked', async () => {
    const page = vi.fn(() => Promise.resolve({}))
    const renderer = vi.fn(() => Promise.resolve({}))
    const prefetch = createOrreryPrefetch({ page, renderer })
    await Promise.all([prefetch(), prefetch()])
    await prefetch()
    expect(page).toHaveBeenCalledTimes(1)
    expect(renderer).toHaveBeenCalledTimes(1)
  })

  it('never rejects, and tries again after a failure', async () => {
    const page = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({})
    const renderer = vi.fn(() => Promise.resolve({}))
    const prefetch = createOrreryPrefetch({ page, renderer })
    await expect(prefetch()).resolves.toBeUndefined()
    await prefetch()
    expect(page).toHaveBeenCalledTimes(2)
  })
})
