import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { getJson, onRevalidating } from '@/lib/api/client'
import {
  installRevalidation,
  refetchOnceAfter,
  REVALIDATE_REFETCH_MS,
  revalidateFeeds,
} from '@/lib/api/revalidate'

describe('refetchOnceAfter (#83)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('waits for the server refresh to land before asking again', () => {
    const refetch = vi.fn()
    const notify = refetchOnceAfter(refetch)
    notify('q')
    vi.advanceTimersByTime(REVALIDATE_REFETCH_MS - 1)
    expect(refetch).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('asks once for a burst of old answers, as on a cold page load', () => {
    const refetch = vi.fn()
    const notify = refetchOnceAfter(refetch)
    notify('q')
    notify('q')
    notify('q')
    vi.advanceTimersByTime(REVALIDATE_REFETCH_MS)
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('can ask again for a later old answer', () => {
    const refetch = vi.fn()
    const notify = refetchOnceAfter(refetch)
    notify('q')
    vi.advanceTimersByTime(REVALIDATE_REFETCH_MS)
    notify('q')
    vi.advanceTimersByTime(REVALIDATE_REFETCH_MS)
    expect(refetch).toHaveBeenCalledTimes(2)
  })

  it('gives the server longer than its 8 s upstream deadline', () => {
    expect(REVALIDATE_REFETCH_MS).toBeGreaterThan(8_000)
  })
})

describe('revalidateFeeds (#215)', () => {
  it('refetches the active feeds but never an on-demand JPL lookup', async () => {
    const client = new QueryClient()
    const feed = vi.fn(async () => 1)
    const jpl = vi.fn(async () => 2)
    const keys = [
      ['jpl-lookup', 'q'],
      ['jpl-lookup-track', '1', 'a', 'b'],
      ['jpl-lookup-closest', '1'],
    ]
    const observers = [
      new QueryObserver(client, { queryKey: ['neo'], queryFn: feed, staleTime: Infinity }),
      ...keys.map(
        (queryKey) => new QueryObserver(client, { queryKey, queryFn: jpl, staleTime: Infinity }),
      ),
    ]
    const stop = observers.map((o) => o.subscribe(() => undefined))
    await vi.waitFor(() => {
      expect(jpl).toHaveBeenCalledTimes(3)
    })
    expect(feed).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => {
      expect(client.isFetching()).toBe(0)
    })
    await revalidateFeeds(
      client,
      new Set(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.queryHash),
      ),
    )
    expect(client.getQueryState(['neo'])?.dataUpdateCount).toBe(2)
    expect(feed).toHaveBeenCalledTimes(2)
    // Each lookup spends the JPL queue's daily budget: asked once, never re-asked here.
    expect(jpl).toHaveBeenCalledTimes(3)
    for (const s of stop) s()
  })
})

describe('installRevalidation (#335)', () => {
  /** Answers each URL with its own X-Cache value; counts the asks per URL. */
  const asked = new Map<string, number>()
  let stops: (() => void)[] = []

  beforeEach(() => {
    vi.useFakeTimers()
    asked.clear()
    stops = []
  })

  afterEach(() => {
    for (const stop of stops) stop()
    onRevalidating(null)
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  function stubFeeds(cache: Record<string, string>): void {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        asked.set(url, (asked.get(url) ?? 0) + 1)
        // Only the first ask of a feed is an old answer: the refresh has landed by the second.
        const header = (asked.get(url) ?? 0) === 1 ? (cache[url] ?? 'HIT') : 'HIT'
        return Promise.resolve(
          new Response(JSON.stringify({ ok: true }), { headers: { 'X-Cache': header } }),
        )
      }),
    )
  }

  /** A client with one active query per feed, each asking its own URL through getJson. */
  function mount(feeds: Record<string, string>): QueryClient {
    stubFeeds(feeds)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    installRevalidation(client)
    return client
  }

  async function subscribe(client: QueryClient, keys: Record<string, string>): Promise<void> {
    for (const [name, url] of Object.entries(keys)) {
      const observer = new QueryObserver(client, {
        queryKey: [name],
        queryFn: () => getJson(url, z.object({ ok: z.boolean() })),
        staleTime: Infinity,
      })
      stops.push(observer.subscribe(() => undefined))
    }
    await vi.advanceTimersByTimeAsync(0)
  }

  it('asks again only the feed that answered REVALIDATING, not a fresh HIT', async () => {
    const urls = { small: '/api/cme', big: '/api/orrery-bodies' }
    const client = mount({ '/api/cme': 'REVALIDATING', '/api/orrery-bodies': 'HIT' })
    await subscribe(client, urls)
    expect(asked.get('/api/orrery-bodies')).toBe(1)

    await vi.advanceTimersByTimeAsync(REVALIDATE_REFETCH_MS)

    expect(asked.get('/api/cme')).toBe(2)
    expect(asked.get('/api/orrery-bodies')).toBe(1)
  })

  it('shares one timer and one round for several old answers on a cold load (#83)', async () => {
    const urls = { a: '/api/a', b: '/api/b', c: '/api/c' }
    const client = mount({ '/api/a': 'REVALIDATING', '/api/b': 'REVALIDATING', '/api/c': 'HIT' })
    await subscribe(client, urls)

    await vi.advanceTimersByTimeAsync(REVALIDATE_REFETCH_MS)
    await vi.advanceTimersByTimeAsync(REVALIDATE_REFETCH_MS)

    expect(asked.get('/api/a')).toBe(2)
    expect(asked.get('/api/b')).toBe(2)
    expect(asked.get('/api/c')).toBe(1)
  })

  it('never re-asks a JPL lookup that answered REVALIDATING (#215)', async () => {
    const urls = { 'jpl-lookup': '/api/lookup?q=x', cme: '/api/cme' }
    const client = mount({ '/api/lookup?q=x': 'REVALIDATING', '/api/cme': 'REVALIDATING' })
    await subscribe(client, urls)

    await vi.advanceTimersByTimeAsync(REVALIDATE_REFETCH_MS)

    expect(asked.get('/api/lookup?q=x')).toBe(1)
    expect(asked.get('/api/cme')).toBe(2)
  })

  it('keeps a query online-only: the persister must not make it offlineFirst', () => {
    const client = mount({})

    expect(client.defaultQueryOptions({ queryKey: ['x'] }).networkMode).toBe('online')
  })

  it('keeps a networkMode the client already set', () => {
    stubFeeds({})
    const client = new QueryClient({ defaultOptions: { queries: { networkMode: 'always' } } })
    installRevalidation(client)

    expect(client.defaultQueryOptions({ queryKey: ['x'] }).networkMode).toBe('always')
  })

  it('arms no timer for an old answer with no query to re-ask', async () => {
    const notify = vi.fn()
    const notifyOnce = refetchOnceAfter(notify)

    notifyOnce(null)
    notifyOnce()
    await vi.advanceTimersByTimeAsync(REVALIDATE_REFETCH_MS * 2)

    expect(notify).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does nothing for a STALE answer: the server is not refreshing it', async () => {
    const urls = { cme: '/api/cme' }
    const client = mount({ '/api/cme': 'STALE' })
    await subscribe(client, urls)

    await vi.advanceTimersByTimeAsync(REVALIDATE_REFETCH_MS * 2)

    expect(asked.get('/api/cme')).toBe(1)
  })
})
