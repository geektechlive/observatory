import '@/styles/global.css'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'

import { prefetchOrreryBodies } from '@/hooks/orreryBodiesQuery'
import { defaultRetry, defaultRetryDelay } from '@/hooks/useSourceQuery'
import { installRevalidation } from '@/lib/api/revalidate'
import { prefetchOrrery, scheduleOrreryIdlePrefetch } from '@/lib/orreryPrefetch'
import { readPreviewFlag, showsPreview } from '@/lib/previewFlag'
import { preloadTexturesAtBoot } from '@/lib/texturePreload'
import { currentView } from '@/lib/viewRoute'
import { NextHomeLazy } from '@/next/nextHomeLazy'
import { useUiStore } from '@/store/ui'

import { App } from './App'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A schema mismatch or a 400 can never succeed on retry, so retrying one
      // costs three extra Worker invocations for nothing. See defaultRetry.
      retry: defaultRetry,
      // 1, 2, 4 s, but 61 s after a 429 or a negative-cache replay (#218).
      retryDelay: defaultRetryDelay,
      refetchOnWindowFocus: true,
      // Background tabs must not keep polling /api/* on a metered free plan.
      refetchIntervalInBackground: false,
    },
  },
})

// An old answer the server is refreshing (#83): ask again once the fresh copy has landed.
installRevalidation(queryClient)

// The Earth textures every globe tier draws first (#85, #173), for the views that draw the
// globe and on desktop-size screens only; a phone gets them from GlobeHost after first
// paint (#87). Static links in index.html made a desktop /orrery/, /sun/ or /sky/ fetch them.
// `currentView` also rewrites an old `#orrery?…` link to its path (ADR 0036).
// The preview (#276) replaces `/` only; every other path is the default site while it is on.
// The address rewrite in `currentView` runs first. With the switch on, an old address at `/`
// (`#sun`, `#orrery?focus=Mars`, `#layers=quakes`) is routed to its stop at the new home
// (`routeMap.ts`, #289), so `/?next=1#sun` is the preview's Sun stop; without the switch it is
// the Sun console.
const addressView = currentView()
const previewOn = readPreviewFlag()
const preview = showsPreview(previewOn, addressView)
const bootView = preview ? 'orrery' : addressView

// With the switch on, a visitor on the default site who goes back to Earth (the dial, or
// Back) gets the preview: a full page load to `/`, since the switch is read only at boot.
if (previewOn && !preview) {
  useUiStore.subscribe((s) => {
    if (s.view !== 'earth') return
    if (window.location.pathname === '/') window.location.reload()
    else window.location.assign('/')
  })
}
preloadTexturesAtBoot(bootView)

// The orrery's code arrived in two hops, each a round trip (#168). When the page is the
// orrery, ask for all of it now, before React renders; otherwise fetch it once the Earth
// page has loaded and the browser is idle, so the Orrery tab opens without a wait.
if (bootView === 'orrery') {
  void prefetchOrrery()
  // The preview home's first visible frame waits for the craft data (#334): ask for it now, with
  // the chunks, not when OrreryPage runs. Only the preview: the default `/orrery/` is unchanged.
  if (preview) prefetchOrreryBodies(queryClient)
} else if (document.readyState === 'complete') {
  scheduleOrreryIdlePrefetch()
} else {
  window.addEventListener('load', () => scheduleOrreryIdlePrefetch(), { once: true })
}

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {preview ? (
        <Suspense fallback={null}>
          <NextHomeLazy />
        </Suspense>
      ) : (
        <App />
      )}
    </QueryClientProvider>
  </StrictMode>,
)
