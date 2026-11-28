import './look-a.css'

import { lazy, Suspense, useEffect } from 'react'

import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { loadOrreryPage } from '@/lib/orreryPrefetch'
import { readLocation, subscribeLocation } from '@/lib/viewRoute'

import styles from './NextHome.module.css'

// The same loader as App.tsx and the early prefetch (#168): one request for the chunk.
const OrreryPage = lazy(() => loadOrreryPage().then((m) => ({ default: m.OrreryPage })))

/**
 * The redesign's home (#274, ADR 0040), shown at `/` only behind the preview switch
 * (`?next=1`, #276). For now it is the orrery on the whole page with a Preview badge; the
 * build units (#277 to #291) grow it into the new site, and the flip (#292) makes it the
 * default.
 */
export function NextHome() {
  // The preview has no view router yet (#289). When something in it moves the address off
  // home (the orrery's Sky view link calls `navigate`, or Back), load that address in full
  // so the default site draws it, rather than leaving the orrery under a `/sky/` address.
  useEffect(
    () =>
      subscribeLocation(() => {
        if (readLocation().view !== 'earth') window.location.assign(window.location.href)
      }),
    [],
  )

  return (
    <main id="main-content" className={styles.home ?? ''} data-preview-home="">
      <h1 className="visually-hidden">Observatory (preview of the new site)</h1>
      <p className={styles.badge ?? ''}>
        <span>Preview</span>
        <a href="/?next=0">Leave preview</a>
      </p>
      <ErrorBoundary label="Orrery">
        <Suspense fallback={null}>
          <OrreryPage lineStyle="a1" flightStyle="ship" drift />
        </Suspense>
      </ErrorBoundary>
    </main>
  )
}
