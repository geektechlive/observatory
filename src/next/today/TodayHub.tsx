import { memo, type Ref, useEffect, useId, useMemo, useRef, useState } from 'react'

import { resolveTab, TODAY_HUB } from '../destination/registry'
import { Tabs } from '../destination/Tabs'
import { pickItem } from './pickItem'
import styles from './today.module.css'
import { TodayContext } from './todayContext'
import { useScrollFade } from './useScrollFade'
import type { TodayFeed } from './useTodayFeed'

const isTextField = (t: EventTarget | null) =>
  t instanceof HTMLElement && t.closest('input, textarea, select, [role="combobox"]') !== null

/**
 * The Today hub (#287, ADR 0040): what changed, on home, with Launches, News and the Picture of
 * the day beside it. It is drawn by the destination address while no place is open, so it stays
 * out of the way of a destination panel: at 900 px and wider it sits down the left of the orrery's
 * stage (`placement` "stage"), and on a phone it is the sheet a handle raises (`TodaySheet`, #288,
 * placement "sheet"). Its tab is local, not in the address.
 *
 * Expand (#309) is the destination panel's, on the hub: wider on a desktop, the sheet's full height
 * on a phone, and a list the console cuts (News, seven of eight) shows in full. Focus goes to the
 * heading on Expand and back to the control on Collapse; Escape collapses first, and takes the key
 * so the sheet under it stays up. Its state is local, like the tab.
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
  const [expanded, setExpanded] = useState(false)
  const root = useRef<HTMLElement>(null)
  useScrollFade(root, [tabId, expanded, feed.items, feed.ready, placement])
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement | null>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  // Where focus goes after the visitor's own toggle; never set by a mount.
  const focusAfter = useRef<'heading' | 'control' | null>(null)
  const active = resolveTab(TODAY_HUB, tabId)
  const value = useMemo(
    () => ({ items: feed.items, all: feed.all, ready: feed.ready, pick: pickItem, expanded }),
    [feed.items, feed.all, feed.ready, expanded],
  )
  const Content = active.Content

  const toggle = (next: boolean) => {
    focusAfter.current = next ? 'heading' : 'control'
    setExpanded(next)
  }
  useEffect(() => {
    const goTo = focusAfter.current
    focusAfter.current = null
    if (goTo === 'heading') heading.current?.focus()
    else if (goTo === 'control') expandButton.current?.focus()
  }, [expanded])

  // Escape collapses the top layer only. This listener is on `window`, which every `document`
  // listener (About, Controls, the guide, a popover opened after Expand) runs before: a layer above
  // the hub takes the key first (`preventDefault`) and this one leaves it. The phone sheet's own
  // `document` listener looks for `data-expanded` and waits, so the first Esc collapses Expand and
  // the second lowers the sheet. The page's Esc-to-deselect is also on `window` but acts only with
  // an object selected, and the hub is drawn only while none is. Typing in a field is left alone.
  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || isTextField(e.target)) return
      e.preventDefault()
      focusAfter.current = 'control'
      setExpanded(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [expanded])

  return (
    <section
      ref={root}
      className={styles.hub ?? ''}
      aria-labelledby={headingId}
      data-today-hub=""
      data-tab={active.id}
      data-placement={placement}
      data-expanded={expanded ? '' : undefined}
    >
      <div className={styles.head ?? ''}>
        <h2
          id={headingId}
          ref={(el) => {
            heading.current = el
            if (typeof headingRef === 'function') headingRef(el)
            else if (headingRef) headingRef.current = el
          }}
          tabIndex={-1}
          className={styles.heading ?? ''}
        >
          Today
        </h2>
        <button
          ref={expandButton}
          type="button"
          className={styles.expand ?? ''}
          aria-expanded={expanded}
          onClick={() => {
            toggle(!expanded)
          }}
        >
          {expanded ? 'Collapse' : 'Expand'}
        </button>
      </div>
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
