import { type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { useDock } from './dockStore'
import styles from './today.module.css'
import { TodayHub } from './TodayHub'
import type { TodayFeed } from './useTodayFeed'

/** A drag shorter than this is a tap. */
const DRAG_PX = 24
/** The gap between the handle and the time bar below it. */
const BAR_GAP_PX = 8
const HANDLE_PX = 44

/**
 * The Today hub on a phone (#288). The stage is the whole screen, so the hub is not a block under
 * it: a handle sits at the foot of the stage, above the time bar and not over it, and a tap, a key
 * or a drag up raises the hub as a sheet over most of the screen. A tap on the handle again, a drag
 * down or Escape lowers it. It behaves like the destination panel's phone sheet:
 *
 * - Focus goes into the sheet when it rises (the hub's heading) and back to the handle when it
 *   lowers; the tabs inside are the hub's own, with a roving tabindex.
 * - The hub is drawn only while raised: the feed's hooks and the scene layer run either way.
 * - Expand (#309) takes the sheet's whole height under the corner block; Escape collapses it first.
 * - The one motion is the 200 ms rise (today.module.css), once, cut by reduced motion.
 * - The handle's place is measured from the time bar, which is taller on narrower phones. The
 *   "New here?" note is set above it through `--today-handle-top` on the page.
 */
export function TodaySheet({ feed }: { feed: TodayFeed }) {
  const [raised, setRaised] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const startY = useRef<number | null>(null)
  // A drag that ended on the handle is followed by a click in some browsers: it must not toggle again.
  const afterDrag = useRef(false)
  // Where focus goes after the visitor's own raise or lower; never set by a mount.
  const focusAfter = useRef<'hub' | 'handle' | null>(null)

  const set = (next: boolean) => {
    focusAfter.current = next ? 'hub' : 'handle'
    setRaised(next)
  }

  useEffect(() => {
    const goTo = focusAfter.current
    focusAfter.current = null
    if (goTo === 'hub') heading.current?.focus()
    else if (goTo === 'handle') handle.current?.focus()
  }, [raised])

  // The corner block steps aside while the sheet is up (#291).
  useEffect(() => {
    useDock.getState().setSheetRaised(raised)
    return () => {
      useDock.getState().setSheetRaised(false)
    }
  }, [raised])

  // Escape lowers it and takes the key, so the orrery's own Esc does not also act.
  useEffect(() => {
    if (!raised) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // An Expanded hub is the top layer (#309): its own listener collapses it, and this one waits.
      if (sheet.current?.querySelector('[data-today-hub][data-expanded]')) return
      e.preventDefault()
      focusAfter.current = 'handle'
      setRaised(false)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [raised])

  // Above the time bar, wherever it is: the bar is two rows on a phone and three on the narrowest.
  useLayoutEffect(() => {
    const el = sheet.current
    const stage = el?.closest('section')
    const page = el?.closest<HTMLElement>('[data-orrery-page]')
    const bar = stage?.querySelector<HTMLElement>('[aria-label="Simulation time"]')
    if (!el || !stage || !page || !bar) return
    const place = () => {
      const offset = Math.ceil(
        stage.getBoundingClientRect().bottom - bar.getBoundingClientRect().top,
      )
      el.style.setProperty('--today-handle-bottom', `${String(offset + BAR_GAP_PX)}px`)
      page.style.setProperty('--today-handle-top', `${String(offset + BAR_GAP_PX + HANDLE_PX)}px`)
    }
    place()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(place)
    observer.observe(bar)
    observer.observe(stage)
    return () => {
      observer.disconnect()
      page.style.removeProperty('--today-handle-top')
    }
  }, [])

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    startY.current = e.clientY
    afterDrag.current = false
  }
  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const from = startY.current
    startY.current = null
    if (from === null) return
    const up = from - e.clientY
    if (Math.abs(up) < DRAG_PX) return
    afterDrag.current = true
    set(up > 0)
  }

  return (
    <div
      ref={sheet}
      className={styles.sheet ?? ''}
      data-today-sheet=""
      data-raised={raised ? '' : undefined}
    >
      <button
        ref={handle}
        type="button"
        className={styles.handle ?? ''}
        aria-expanded={raised}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          startY.current = null
        }}
        onClick={() => {
          if (afterDrag.current) {
            afterDrag.current = false
            return
          }
          set(!raised)
        }}
      >
        <span className={styles.grab ?? ''} aria-hidden="true" />
        <span className={styles.handleLabel ?? ''}>Today</span>
        {feed.items.length > 0 && (
          <span className={styles.handleCount ?? ''}>
            {String(feed.items.length).padStart(2, '0')}
          </span>
        )}
      </button>
      {raised && <TodayHub feed={feed} placement="sheet" headingRef={heading} />}
    </div>
  )
}
