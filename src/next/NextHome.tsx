import './look-a.css'

import { lazy, Suspense, useEffect, useRef, useState } from 'react'

import type { OrreryStage } from '@/components/orrery/OrreryPage'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { loadOrreryPage } from '@/lib/orreryPrefetch'
import { readLocation } from '@/lib/viewRoute'

import { AboutHost } from './chrome/AboutHost'
import { Credits } from './chrome/Credits'
import { parseDestination, parseSceneTime } from './destination/address'
import { DESTINATION } from './destination/slot'
import styles from './NextHome.module.css'
import { OpeningLayer } from './opening/OpeningLayer'
import { ReportingBoundary } from './opening/ReportingBoundary'
import { useOpening } from './opening/useOpening'
import { useDock } from './today/dockStore'

// The same loader as the early prefetch in main.tsx (#168): one request for the chunk.
const OrreryPage = lazy(() => loadOrreryPage().then((m) => ({ default: m.OrreryPage })))

const LOADING_STAGE: OrreryStage = { mode: 'loading', renderer: null, craft: 'pending' }

/**
 * The home (#274, ADR 0040): the orrery on the whole page, with a destination panel at each stop.
 * Every path is this page since the flip (#292); an old address is rewritten to its stop before it
 * renders (`routeMap.ts`).
 *
 * The stage fills the viewport (#288): the corners, About and the footer's credits are in
 * `./chrome`.
 *
 * It opens with a poster over the load, then the Voyager 1977-to-now sweep (#280). The build writes
 * the poster into the shell (#332) and `OpeningLayer` adopts it; `/sun/`, `/sky/` and `/orbit/`
 * shells carry none, so the page draws its own there.
 */
export function NextHome() {
  const [stage, setStage] = useState<OrreryStage>(LOADING_STAGE)
  // The orrery's code failed to load, or its page threw while rendering: the poster must go.
  const [loadFailed, setLoadFailed] = useState(false)
  const reducedMotion = useReducedMotion()
  const hud = useRef<HTMLDivElement>(null)
  const live = useRef<HTMLParagraphElement>(null)
  // An address that names a place (#281) or a moment (#382) is a visitor going somewhere, not
  // arriving: no sweep, which would play 1977 to now over the date the link asked for.
  const [deepLink] = useState(() => {
    const { params } = readLocation()
    return parseDestination(params).place !== null || parseSceneTime(params) !== null
  })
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

  return (
    <main
      id="main-content"
      className={styles.home ?? ''}
      data-preview-home=""
      data-sweep={opening.sweep}
    >
      <h1 className="visually-hidden">Observatory</h1>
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
      {/* The footer's credits (#288), under the stage; About over everything. */}
      <Credits />
      <AboutHost />
      <OpeningLayer opening={opening} hud={hud} live={live} />
    </main>
  )
}
