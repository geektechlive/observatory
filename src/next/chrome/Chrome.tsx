import { Fragment, useLayoutEffect, useRef, useState } from 'react'

import type { DestinationChromeProps } from '@/components/orrery/destinationSlot'
import { useUiStore } from '@/store/ui'

import { useAnyExpanded, useDestination } from '../destination/destinationStore'
import { resolveTab, stopForKey } from '../destination/registry'
import { useDock } from '../today/dockStore'
import { useAbout } from './aboutStore'
import styles from './chrome.module.css'
import { describeClock } from './clockLine'
import { Following } from './Following'
import { MotionToggle } from './MotionToggle'
import { deriveStopStatus } from './stopHealth'
import { stopIdFor } from './stopId'

const STATUS_WORD = { live: 'Live', degraded: 'Degraded', syncing: 'Syncing' } as const

/**
 * The redesign's corners (#288, ADR 0040), drawn inside the orrery's stage so the labels keep out of
 * them (each block is a label obstacle). Top left: the wordmark, and under it the clock with the
 * LIVE light. Top right: Find, Following, and the page's own Controls and Guide buttons, then
 * About. The Today hub and the destination panel sit under these.
 *
 * - The wordmark is a paragraph, not a heading: the page's one h1 is the home's.
 * - The LIVE light judges the stop on screen by that stop's feeds and the open tab's own
 *   (`stopHealth.ts`, ADR 0018's addenda). The clock's own word says whether it is the real moment: two signals, kept apart.
 * - Reduced motion needs nothing here: there is no motion, and the Pause motion control (#294) is
 *   not drawn.
 */
export function Chrome({
  find,
  actions,
  items,
  simMs,
  realTime,
  selected,
  renderer,
}: DestinationChromeProps) {
  const stop = stopIdFor(selected)
  const health = useUiStore((s) => s.sourceHealth)
  const storedTab = useDestination((s) => (s.at === selected ? s.tab : null))
  // The tab on screen: the stored one, or the stop's first when none is chosen (DestinationFrame).
  const tab = selected === null ? undefined : resolveTab(stopForKey(selected), storedTab).id
  const status = deriveStopStatus(health, stop, tab)
  const clock = describeClock(simMs, realTime)
  const showAbout = useAbout((s) => s.show)
  const expanded = useAnyExpanded()
  const todayRaised = useDock((s) => s.sheetRaised)
  // A sheet is up when a place is open (a phone's bottom sheet) or the Today sheet is raised.
  const sheetUp = selected !== null || todayRaised
  const root = useRef<HTMLDivElement>(null)

  // Find keeps what the visitor picked ("Earth") in its box; back at home it is empty again (#291).
  // The box is the page's own and holds its text, so it is remounted rather than reached into.
  const [lastSelected, setLastSelected] = useState(selected)
  // The remount destroys the focused input if the visitor was in it (Back with focus left in Find),
  // so the new one takes the focus back.
  const [findBox, setFindBox] = useState<HTMLDivElement | null>(null)
  const [findKey, setFindKey] = useState(0)
  const [refocusFind, setRefocusFind] = useState(false)
  if (lastSelected !== selected) {
    setLastSelected(selected)
    if (selected === null) {
      setFindKey((k) => k + 1)
      setRefocusFind(findBox?.contains(document.activeElement) ?? false)
    }
  }
  useLayoutEffect(() => {
    if (findKey > 0 && refocusFind) findBox?.querySelector('input')?.focus()
  }, [findKey, refocusFind, findBox])

  // How far down the block reaches, measured: what sits under it (the scale badge, the notices, the
  // Today hub, the Controls sheet) follows it where it wraps (a narrow phone's clock takes two lines).
  // Written as a CSS variable on the orrery page, which all of them inherit from, and removed again
  // when the block goes. The panel of Following is not counted: it opens over the page.
  useLayoutEffect(() => {
    const block = root.current
    const page = block?.closest<HTMLElement>('[data-orrery-page]')
    if (!block || !page) return
    const write = () => {
      const top = block.getBoundingClientRect().top
      let bottom = top
      for (const el of block.querySelectorAll<HTMLElement>('[data-label-obstacle]')) {
        // A floating control (Pause motion under a phone's raised sheet) is not part of the block.
        if (el.closest('[role="region"]') || getComputedStyle(el).position === 'absolute') continue
        bottom = Math.max(bottom, el.getBoundingClientRect().bottom)
      }
      page.style.setProperty('--chrome-h', `${String(Math.ceil(bottom - top))}px`)
    }
    write()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(write)
    observer.observe(block)
    return () => {
      observer.disconnect()
      page.style.removeProperty('--chrome-h')
    }
  }, [])

  return (
    <div
      ref={root}
      className={styles.chrome ?? ''}
      data-chrome=""
      data-stop={stop}
      data-expanded={expanded ? '' : undefined}
      data-sheet={sheetUp ? '' : undefined}
    >
      <div className={styles.left ?? ''}>
        <p className={styles.wordmark ?? ''} data-label-obstacle="">
          Observatory
        </p>
        <div className={styles.clock ?? ''} data-label-obstacle="">
          <p className={styles.live ?? ''} role="status" data-status={status} data-live-light="">
            <span className={styles.dot ?? ''} aria-hidden="true" />
            <span className={styles.liveWord ?? ''}>{STATUS_WORD[status]}</span>
          </p>
          {/* Ticks every second and is essential (WCAG 2.2.2, ADR 0040's 2026-12-02 addendum, #370):
              never a live region, so a screen reader finds it by its name and reads it on request. */}
          <p
            className={styles.time ?? ''}
            role="group"
            aria-label="Scene date and time, UTC"
            aria-live="off"
            data-clock=""
            data-real-time={realTime ? '' : undefined}
          >
            <span className={styles.timeLabel ?? ''}>{clock.label}</span>
            <span>{clock.date}</span>
            <span>{clock.time} UTC</span>
          </p>
        </div>
        <MotionToggle renderer={renderer} />
      </div>
      <div className={styles.right ?? ''}>
        <div
          ref={setFindBox}
          className={styles.find ?? ''}
          data-label-obstacle=""
          data-chrome-find=""
        >
          <Fragment key={findKey}>{find}</Fragment>
        </div>
        <Following items={items} />
        <div className={styles.actions ?? ''}>{actions}</div>
        <button
          type="button"
          className={`${styles.button ?? ''} ${styles.about ?? ''}`}
          data-label-obstacle=""
          onClick={showAbout}
        >
          About
        </button>
      </div>
    </div>
  )
}
