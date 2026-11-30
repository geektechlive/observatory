import { memo, useId, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import { resolveTab, TODAY_HUB } from '../destination/registry'
import { Tabs } from '../destination/Tabs'
import { useDock } from './dockStore'
import { pickItem } from './pickItem'
import styles from './today.module.css'
import { TodayContext } from './todayContext'
import { usePhone } from './usePhone'
import type { TodayFeed } from './useTodayFeed'

/**
 * The Today hub (#287, ADR 0040): what changed, on home, with Launches, News and the Picture of
 * the day beside it. It is drawn by the destination address while no place is open, so it stays
 * out of the way of a destination panel: at 900 px and wider it sits over the left of the
 * orrery's stage, and on a phone it is a block under the orrery, in the page's own flow (a sheet
 * over a stage that small would cover the solar system). Its tab is local, not in the address.
 */
// Memoised: the orrery page redraws its props every animation frame while the clock moves, and the
// hub reads a dozen feeds; it re-renders only when the feed it is handed changes.
export const TodayHub = memo(function TodayHub({ feed }: { feed: TodayFeed }) {
  const [tabId, setTabId] = useState('today')
  const phone = usePhone()
  const dock = useDock((s) => s.el)
  const headingId = useId()
  const active = resolveTab(TODAY_HUB, tabId)
  const value = useMemo(
    () => ({ items: feed.items, ready: feed.ready, pick: pickItem }),
    [feed.items, feed.ready],
  )
  const Content = active.Content

  const hub = (
    <section
      className={styles.hub ?? ''}
      aria-labelledby={headingId}
      data-today-hub=""
      data-tab={active.id}
      data-placement={phone ? 'dock' : 'stage'}
    >
      <h2 id={headingId} className={styles.heading ?? ''}>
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
  if (!phone) return hub
  // On a phone the dock is under the stage; until the home has mounted it there is nowhere to draw.
  return dock ? createPortal(hub, dock) : null
})
