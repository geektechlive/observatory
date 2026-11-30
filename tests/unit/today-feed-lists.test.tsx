/**
 * The hub's two lists (#309): `all` for Expand and its first eight as `items`. The pulse and the
 * DSN layer depend on `items` by identity, so a change below the top eight must not hand them a
 * new array.
 */
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { type FeedItem, MAX_ITEMS } from '@/next/today/todayFeed'
import { useFeedLists } from '@/next/today/useTodayFeed'

const item = (n: number, detail = ''): FeedItem => ({
  id: `i${String(n)}`,
  kind: 'event',
  tag: 'EVENT',
  lead: null,
  title: `Item ${String(n)}`,
  detail,
  timeMs: null,
  key: 'Earth',
  tab: 'hazards',
  hazard: false,
  pulse: false,
  rank: 100 - n,
  followed: false,
})
const list = (tailDetail: string) =>
  Array.from({ length: MAX_ITEMS + 3 }, (_, i) => item(i + 1, i >= MAX_ITEMS ? tailDetail : ''))

describe('useFeedLists', () => {
  it('items are the first MAX_ITEMS of all, in order', () => {
    const { result } = renderHook(() => useFeedLists(list('')))
    expect(result.current.all).toHaveLength(MAX_ITEMS + 3)
    expect(result.current.items.map((i) => i.id)).toEqual(
      result.current.all.slice(0, MAX_ITEMS).map((i) => i.id),
    )
  })

  it('keeps the same items array when only an item below the top eight changes', () => {
    const { result, rerender } = renderHook(({ built }) => useFeedLists(built), {
      initialProps: { built: list('in 3 h') },
    })
    const before = result.current

    rerender({ built: list('in 2 h') })

    expect(result.current.all).not.toBe(before.all)
    expect(result.current.items).toBe(before.items)
  })

  it('hands back a new items array when the top eight change', () => {
    const { result, rerender } = renderHook(({ built }) => useFeedLists(built), {
      initialProps: { built: list('') },
    })
    const before = result.current.items

    rerender({ built: [item(99), ...list('').slice(0, MAX_ITEMS + 2)] })

    expect(result.current.items).not.toBe(before)
  })
})
