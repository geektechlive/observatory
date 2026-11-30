import { createContext } from 'react'

import type { FeedItem } from './todayFeed'

/** What the hub hands its Today tab: the feed, and what picking an item does. */
export interface TodayContextValue {
  items: readonly FeedItem[]
  /** At least one source answered: an empty list is then a quiet day, not a slow load. */
  ready: boolean
  pick: (item: FeedItem) => void
}

export const TodayContext = createContext<TodayContextValue>({
  items: [],
  ready: false,
  pick: () => undefined,
})
