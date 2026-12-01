import { useEffect, useRef, useSyncExternalStore } from 'react'

import type { InspectorFrameProps } from '@/components/orrery/Inspector'

import styles from './destination.module.css'
import { useDestination } from './destinationStore'
import { useFollow } from './followStore'
import { resolveTab, stopForKey } from './registry'
import { Tabs } from './Tabs'
import { useLanded } from './useLanded'

/** Where the page's own phone layout starts (`orrery.module.css`: `width <= 899px`). */
const PHONE_QUERY = '(width <= 899px)'

function subscribePhone(onChange: () => void): () => void {
  const list = window.matchMedia(PHONE_QUERY)
  list.addEventListener('change', onChange)
  return () => {
    list.removeEventListener('change', onChange)
  }
}

/** The button's accessible name on every width (#346); a phone shortens only what it shows. */
const BACK_OUT = 'Back out to the solar system'

const joinContext = (name: string, context: string | undefined): string =>
  context ? `${name}: ${context}` : name

const isPhone = () => window.matchMedia(PHONE_QUERY).matches

const isTextField = (t: EventTarget | null) =>
  t instanceof HTMLElement && t.closest('input, textarea, select, [role="combobox"]') !== null

/**
 * The destination panel (#281, ADR 0040): the Inspector's drawer grown into a title, Follow, a
 * row of tabs and the active tab's content. Passed to the page by the preview home; the default
 * site and `/orrery/` keep the classic drawer.
 *
 * - Expand widens it over most of the screen (and, on a phone, lifts the sheet), keeping the
 *   object at the edge: the page measures this element for the view inset, and `data-side`
 *   tells it the wide drawer is still a drawer. Esc and the control collapse it.
 * - Focus: expanding moves it to the panel's title, collapsing puts it back on the control.
 * - On a phone it is the page's bottom sheet; the tab row scrolls sideways.
 */
export function DestinationFrame({
  ref,
  title,
  headingId,
  bodyId,
  factsButton,
  factsState,
  objectKey,
  context,
  classes: orrery,
  onClose,
  children,
}: InspectorFrameProps) {
  const stop = stopForKey(objectKey)
  // A stop that serves many objects names itself; the object goes in the line under the name.
  const headingText = stop.headingIsStop ? stop.label : title
  const contextLine =
    stop.headingIsStop && title !== headingText ? joinContext(title, context) : context
  const contextId = `${headingId}-context`
  const at = useDestination((s) => s.at)
  const storedTab = useDestination((s) => s.tab)
  const storedExpanded = useDestination((s) => s.expanded)
  const mine = at === objectKey
  const active = resolveTab(stop, mine ? storedTab : null)
  const expanded = mine && storedExpanded
  const followed = useFollow((s) => s.keys.includes(objectKey))
  const toggleFollow = useFollow((s) => s.toggle)
  const phone = useSyncExternalStore(subscribePhone, isPhone, () => false)
  // The panel waits for the flight to land (#349). Hidden, it is still mounted: the page's ref, Esc
  // and Back stay as they are, and the reveal is a resize the page's inset observer picks up.
  const landed = useLanded(objectKey)

  const expandButton = useRef<HTMLButtonElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // Where focus goes after the visitor's own toggle; never set by a mount or a reselect.
  const focusAfter = useRef<'heading' | 'control' | null>(null)
  const setExpanded = (next: boolean) => {
    focusAfter.current = next ? 'heading' : 'control'
    useDestination.getState().setExpanded(objectKey, next)
  }
  useEffect(() => {
    const goTo = focusAfter.current
    focusAfter.current = null
    if (goTo === 'heading') heading.current?.focus()
    else if (goTo === 'control') expandButton.current?.focus()
  }, [expanded])

  // Closing the panel, or choosing another object, forgets its tab and expansion.
  useEffect(
    () => () => {
      useDestination.getState().reset(objectKey)
    },
    [objectKey],
  )

  // Esc collapses first. It takes the key (`preventDefault`), so the page's own Esc, which
  // deselects, sees it used and leaves the object open; a second Esc then deselects. On
  // `document`, like the guide's and the close-up's, which also leave a key that is used: whichever
  // of them runs first takes the press, and the next one reaches the other.
  useEffect(() => {
    if (!expanded) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || isTextField(e.target)) return
      e.preventDefault()
      focusAfter.current = 'control'
      useDestination.getState().setExpanded(objectKey, false)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [expanded, objectKey])

  const Content = active.Content
  return (
    <>
      {/* Outside the aside, which is not displayed while it waits: a screen reader hears the panel
          arrive, and focus stays where it was. */}
      <p role="status" className={styles.announce ?? ''}>
        {landed ? `${headingText} panel open` : ''}
      </p>
      <aside
        ref={ref}
        className={`${orrery.inspector} ${styles.frame ?? ''}`}
        aria-labelledby={headingId}
        aria-describedby={contextLine ? contextId : undefined}
        data-facts={factsState}
        data-destination=""
        data-pending={landed ? undefined : ''}
        data-stop={stop.id}
        data-tab={active.id}
        data-expanded={expanded ? '' : undefined}
        data-side={expanded && !phone ? 'right' : undefined}
      >
        <div className={`${orrery.head} ${styles.head ?? ''}`}>
          <div className={styles.name ?? ''}>
            <h2
              ref={heading}
              id={headingId}
              tabIndex={-1}
              className={`${orrery.title} ${styles.title ?? ''}`}
            >
              {headingText}
            </h2>
            {contextLine && (
              <p id={contextId} data-testid="destination-context" className={styles.context ?? ''}>
                {contextLine}
              </p>
            )}
          </div>
          <button
            type="button"
            className={styles.star ?? ''}
            aria-pressed={followed}
            aria-label={`Follow ${title}`}
            onClick={() => {
              toggleFollow(objectKey)
            }}
          >
            <span aria-hidden="true">{followed ? '★' : '☆'}</span>
          </button>
          {factsButton}
          <button
            ref={expandButton}
            type="button"
            className={`${orrery.button} ${styles.control ?? ''}`}
            aria-expanded={expanded}
            onClick={() => {
              setExpanded(!expanded)
            }}
          >
            {expanded ? 'Collapse' : 'Expand'}
          </button>
          <button
            type="button"
            className={`${orrery.button} ${styles.control ?? ''}`}
            aria-label={BACK_OUT}
            onClick={onClose}
          >
            {phone ? 'Back out' : BACK_OUT}
          </button>
        </div>
        <Tabs
          label={headingText}
          idBase={headingId}
          panelId={bodyId}
          panelClassName={orrery.body}
          tabs={stop.tabs}
          active={active.id}
          onChange={(id) => {
            useDestination.getState().setTab(objectKey, id)
          }}
        >
          <Content objectKey={objectKey}>{children}</Content>
        </Tabs>
      </aside>
    </>
  )
}
