import { createContext } from 'react'

import type { FeedItem } from './todayFeed'

/** What the hub hands its Today tab: the feed, and what picking an item does. */
export interface TodayContextValue {
  items: readonly FeedItem[]
  /** Every ranked item: what the Today tab lists when Expanded (#309). */
  all: readonly FeedItem[]
  /** At least one source answered: an empty list is then a quiet day, not a slow load. */
  ready: boolean
  pick: (item: FeedItem) => void
  /** The hub is Expanded (#309): a list the console cuts shows in full. */
  expanded: boolean
}

export const TodayContext = createContext<TodayContextValue>({
  items: [],
  all: [],
  ready: false,
  pick: () => undefined,
  expanded: false,
})
