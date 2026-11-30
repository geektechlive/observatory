import { memo, type Ref, useId, useMemo, useState } from 'react'

import { resolveTab, TODAY_HUB } from '../destination/registry'
import { Tabs } from '../destination/Tabs'
import { pickItem } from './pickItem'
import styles from './today.module.css'
import { TodayContext } from './todayContext'
import type { TodayFeed } from './useTodayFeed'

/**
 * The Today hub (#287, ADR 0040): what changed, on home, with Launches, News and the Picture of
 * the day beside it. It is drawn by the destination address while no place is open, so it stays
 * out of the way of a destination panel: at 900 px and wider it sits down the left of the orrery's
 * stage (`placement` "stage"), and on a phone it is the sheet a handle raises (`TodaySheet`, #288,
 * placement "sheet"). Its tab is local, not in the address.
 */
// Memoised: the orrery page redraws its props every animation frame while the clock moves, and the
// hub reads a dozen feeds; it re-renders only when the feed it is handed changes.
export const TodayHub = memo(function TodayHub({
  feed,
  placement = 'stage',
  headingRef,
}: {
  feed: TodayFeed
  placement?: 'stage' | 'sheet'
  /** The sheet moves focus to the heading when it rises. */
  headingRef?: Ref<HTMLHeadingElement>
}) {
  const [tabId, setTabId] = useState('today')
  const headingId = useId()
  const active = resolveTab(TODAY_HUB, tabId)
  const value = useMemo(
    () => ({ items: feed.items, ready: feed.ready, pick: pickItem }),
    [feed.items, feed.ready],
  )
  const Content = active.Content

  return (
    <section
      className={styles.hub ?? ''}
      aria-labelledby={headingId}
      data-today-hub=""
      data-tab={active.id}
      data-placement={placement}
    >
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className={styles.heading ?? ''}>
        Today
      </h2>
      <div className={styles.tabs ?? ''}>
        <Tabs
          label="Today"
          idBase={headingId}
          tabs={TODAY_HUB.tabs}
          active={active.id}
          panelClassName={styles.panel}
          onChange={setTabId}
        >
          <TodayContext.Provider value={value}>
            <Content objectKey="">{null}</Content>
          </TodayContext.Provider>
        </Tabs>
      </div>
    </section>
  )
})
