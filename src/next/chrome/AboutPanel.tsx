import { useEffect, useRef } from 'react'

import { type SourceName, SOURCES } from '@/lib/health'

import styles from './about.module.css'
import { aboutEntries } from './aboutSources'
import { useAbout } from './aboutStore'

// The same names the health check judges: every feed, in the order health.ts lists them.
const FEEDS = Object.keys(SOURCES) as SourceName[]
const FOCUSABLE = 'a[href], button, [tabindex]:not([tabindex="-1"])'

/**
 * About (#288): what the site is, whose idea it came from, and every source it reads. The list is
 * derived from `health.ts` (`aboutSources.ts`), so a new feed cannot be left out: a unit test
 * fails first. Each provider shows what it gives, any credit its terms require, and the feeds it
 * supplies, named as the site's own health check names them.
 *
 * A modal dialog: focus goes in, Tab stays in, Escape and a press outside close it, and focus goes
 * back to what had it. Escape is taken so the orrery's own Esc does not also deselect.
 */
export default function AboutPanel() {
  const hide = useAbout((s) => s.hide)
  const box = useRef<HTMLDivElement>(null)
  const entries = aboutEntries(FEEDS)

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    box.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // The top layer: taken before any listener below it (the Controls panel, the orrery's own
        // Esc) sees the key, so one Escape closes About alone.
        e.preventDefault()
        e.stopPropagation()
        hide()
        return
      }
      if (e.key !== 'Tab') return
      const focusable = box.current?.querySelectorAll<HTMLElement>(FOCUSABLE)
      const first = focusable?.[0]
      const last = focusable?.[focusable.length - 1]
      if (!first || !last) return
      const active = document.activeElement
      // Focus on the page behind (a click on the panel's text leaves it on the body): back in.
      if (!box.current?.contains(active)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      } else if (e.shiftKey && active === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }
    // In the capture phase, so this runs first.
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      previous?.focus()
    }
  }, [hide])

  return (
    <div
      className={styles.backdrop ?? ''}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) hide()
      }}
    >
      <div
        ref={box}
        className={styles.panel ?? ''}
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        data-about=""
      >
        <div className={styles.head ?? ''}>
          <h2 id="about-title" className={styles.title ?? ''}>
            About
          </h2>
          <button type="button" className={styles.close ?? ''} onClick={hide}>
            Close
          </button>
        </div>
        <p className={styles.lead ?? ''}>
          Observatory is a live dashboard of NASA and other open space data: the solar system in 3D,
          with the data behind each place you fly to.
        </p>
        <p className={styles.credit ?? ''}>
          Inspired by{' '}
          <a
            href="https://github.com/irahulstomar/cosmo-tui"
            target="_blank"
            rel="noopener noreferrer"
          >
            cosmo-tui
          </a>{' '}
          by{' '}
          <a href="https://github.com/irahulstomar" target="_blank" rel="noopener noreferrer">
            @irahulstomar
          </a>
        </p>
        <h3 className={styles.sectionLabel ?? ''}>Where the data comes from ({entries.length})</h3>
        <ul className={styles.list ?? ''} data-about-sources="">
          {entries.map((e) => (
            <li key={e.id} className={styles.item ?? ''} data-provider={e.id}>
              <a
                href={e.url}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.name ?? ''}
              >
                {e.name}
              </a>
              <span className={styles.gives ?? ''}>{e.gives}</span>
              {e.credit && <span className={styles.creditLine ?? ''}>{e.credit}</span>}
              {e.feeds.length > 0 && (
                <span className={styles.feeds ?? ''}>
                  Feeds: {e.feeds.map((f) => SOURCES[f].label).join(', ')}
                </span>
              )}
            </li>
          ))}
        </ul>
        <p className={styles.foot ?? ''}>
          Built by Chris Favero ·{' '}
          <a
            href="https://github.com/geektechlive/observatory"
            target="_blank"
            rel="noopener noreferrer"
          >
            Source on GitHub
          </a>
        </p>
      </div>
    </div>
  )
}
