import { type RefObject, useEffect, useState } from 'react'

import styles from './opening.module.css'
import {
  POSTER_RING_RADII as RING_RADII,
  POSTER_STATUS,
  POSTER_VIEW_H as VIEW_H,
  POSTER_VIEW_W as VIEW_W,
  POSTER_WORDMARK,
} from './shellPoster'
import type { useOpening } from './useOpening'

type OpeningState = ReturnType<typeof useOpening>

/**
 * From the flip the `/` shell carries the poster as static HTML (`shellPoster.ts`, written by
 * `scripts/view-shells.mjs`), so it paints with the document. The page adopts that node rather
 * than drawing a second one: the opening's phase (`useOpening`) stays the one thing that decides
 * when it lifts and when it goes. No node (the preview before the flip, `/orrery/`, `/sun/`):
 * the poster is drawn below, as before.
 */
function useShellPoster(phase: OpeningState['poster']): boolean {
  const [node] = useState(() =>
    document.querySelector<HTMLElement>('[data-next-poster][data-shell]'),
  )
  useEffect(() => {
    if (!node) return
    if (phase === 'gone') node.remove()
    else node.setAttribute('data-state', phase)
  }, [node, phase])
  return node !== null
}

function Poster({ state }: { state: 'shown' | 'lifting' }) {
  return (
    <div className={styles.poster ?? ''} data-next-poster="" data-state={state} aria-hidden="true">
      <p className={styles.wordmark ?? ''}>{POSTER_WORDMARK}</p>
      <svg
        className={styles.rings ?? ''}
        viewBox={`0 0 ${String(VIEW_W)} ${String(VIEW_H)}`}
        focusable="false"
      >
        {RING_RADII.map((rx) => (
          <ellipse
            key={rx}
            cx={VIEW_W / 2}
            cy={VIEW_H / 2}
            rx={rx}
            ry={rx * 0.34}
            opacity={0.35 + rx / 900}
          />
        ))}
        <circle className={styles.sun ?? ''} cx={VIEW_W / 2} cy={VIEW_H / 2} r="5" />
      </svg>
      <p className={styles.status ?? ''}>{POSTER_STATUS}</p>
    </div>
  )
}

interface OpeningLayerProps {
  opening: OpeningState
  /** The readout's root, which the sweep writes into each frame (useOpening). */
  hud: RefObject<HTMLDivElement | null>
  /** The polite live region the sweep writes each caption, then "Live", into. */
  live: RefObject<HTMLParagraphElement | null>
}

/**
 * The opening's two layers (#280): the poster while the page loads, and the sweep's readout
 * with its visible Skip button while it runs. The readout is decorative (it changes every
 * frame), so it is hidden from assistive tech; the button is not.
 */
export function OpeningLayer({ opening, hud, live }: OpeningLayerProps) {
  const { poster, sweep, skip } = opening
  const inShell = useShellPoster(poster)
  return (
    <>
      <p ref={live} className="visually-hidden" role="status" aria-live="polite" />
      {!inShell && poster !== 'gone' && <Poster state={poster} />}
      {sweep === 'running' && (
        <div ref={hud} className={styles.hud ?? ''} data-opening-hud="">
          <div aria-hidden="true">
            <p className={styles.caption ?? ''} data-hud="caption" data-on="false">
              <b className={styles.captionYear ?? ''} data-hud="caption-year" />
              <span data-hud="caption-text" />
            </p>
            <div className={styles.counter ?? ''}>
              <div className={styles.date ?? ''}>
                <span className={styles.day ?? ''} data-hud="day" />
                <span className={styles.year ?? ''} data-hud="year" />
              </div>
              <span className={styles.rate ?? ''} data-hud="rate" />
            </div>
          </div>
          <button type="button" className={styles.skip ?? ''} onClick={skip}>
            Skip opening
          </button>
        </div>
      )}
    </>
  )
}
