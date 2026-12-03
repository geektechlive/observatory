import './look-a.css'

import { lazy, Suspense, useEffect, useRef, useState } from 'react'

import type { OrreryStage } from '@/components/orrery/OrreryPage'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { loadOrreryPage } from '@/lib/orreryPrefetch'
import { readLocation, subscribeLocation } from '@/lib/viewRoute'

import { AboutHost } from './chrome/AboutHost'
import { Credits } from './chrome/Credits'
import { parseDestination } from './destination/address'
import { DESTINATION } from './destination/slot'
import styles from './NextHome.module.css'
import { OpeningLayer } from './opening/OpeningLayer'
import { ReportingBoundary } from './opening/ReportingBoundary'
import { useOpening } from './opening/useOpening'
import { useDock } from './today/dockStore'

// The same loader as App.tsx and the early prefetch (#168): one request for the chunk.
const OrreryPage = lazy(() => loadOrreryPage().then((m) => ({ default: m.OrreryPage })))

const LOADING_STAGE: OrreryStage = { mode: 'loading', renderer: null, craft: 'pending' }

/**
 * The redesign's home (#274, ADR 0040), shown at `/` only behind the preview switch
 * (`?next=1`, #276). For now it is the orrery on the whole page with a Preview badge; the
 * build units (#277 to #291) grow it into the new site, and the flip (#292) makes it the
 * default.
 *
 * The stage fills the viewport (#288): the corners, About and the footer's credits are in
 * `./chrome`, and the classic page's frame is gone (NextHome.module.css).
 *
 * It opens with a poster over the load, then the Voyager 1977-to-now sweep (#280): until the flip
 * the poster is drawn here, in the preview's lazy chunk, because the shell is shared with default
 * visitors; from the flip the build writes it into the shell and `OpeningLayer` adopts it (#332).
 */
export function NextHome() {
  const [stage, setStage] = useState<OrreryStage>(LOADING_STAGE)
  // The orrery's code failed to load, or its page threw while rendering: the poster must go.
  const [loadFailed, setLoadFailed] = useState(false)
  const reducedMotion = useReducedMotion()
  const hud = useRef<HTMLDivElement>(null)
  const live = useRef<HTMLParagraphElement>(null)
  // An address that names a place (#281) is a visitor going somewhere, not arriving: no sweep.
  const [deepLink] = useState(() => parseDestination(readLocation().params).place !== null)
  const opening = useOpening({ hud, live, stage, reducedMotion, loadFailed, skipOpening: deepLink })

  // The Today hub (#287) waits for the opening to end; it is drawn from inside the orrery's stage.
  const openingOver = opening.sweep === 'done' || opening.sweep === 'skipped'
  useEffect(() => {
    useDock.getState().setOpeningOver(openingOver)
    return () => {
      useDock.getState().setOpeningOver(false)
    }
  }, [openingOver])

  // The orrery's code failing to load must not leave the poster up over the error.
  useEffect(() => {
    loadOrreryPage().catch(() => {
      setLoadFailed(true)
    })
  }, [])

  // Only `/` is routed to the preview while the switch exists (`routeMap.ts`, #289: an old address
  // read at `/` is rewritten to its stop; a move to another path is not, until the flip routes
  // every path, #292). When something in it moves the address off home (the orrery's Sky view
  // link calls `navigate`, or Back), load that address in full so the default site draws it,
  // rather than leaving the orrery under a `/sky/` address.
  useEffect(
    () =>
      subscribeLocation(() => {
        if (readLocation().view !== 'earth') window.location.assign(window.location.href)
      }),
    [],
  )

  return (
    <main
      id="main-content"
      className={styles.home ?? ''}
      data-preview-home=""
      data-sweep={opening.sweep}
    >
      <h1 className="visually-hidden">Observatory (preview of the new site)</h1>
      <ReportingBoundary
        label="Orrery"
        onError={() => {
          setLoadFailed(true)
        }}
      >
        <Suspense fallback={null}>
          <OrreryPage
            lineStyle="a1"
            flightStyle="ship"
            drift
            destination={DESTINATION}
            opening={opening.sweep === 'running'}
            deferExtras={opening.poster === 'shown'}
            onStage={setStage}
          />
        </Suspense>
      </ReportingBoundary>
      {/* The preview badge and the footer's credits (#288), under the stage; About over everything. */}
      <Credits />
      <AboutHost />
      <OpeningLayer opening={opening} hud={hud} live={live} />
    </main>
  )
}
