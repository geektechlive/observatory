import '@/styles/global.css'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'

import { prefetchOrreryBodies } from '@/hooks/orreryBodiesQuery'
import { defaultRetry, defaultRetryDelay } from '@/hooks/useSourceQuery'
import { installRevalidation } from '@/lib/api/revalidate'
import { prefetchOrrery } from '@/lib/orreryPrefetch'
import { currentView } from '@/lib/viewRoute'
import { NextHomeLazy } from '@/next/nextHomeLazy'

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

// Every address is the home (ADR 0040, the flip #292). Reading the address first rewrites an old
// one (`/sun/`, `/orrery/#focus=Mars`, `#sky?target=…`, a `?next=1` link) to its stop (ADR 0036,
// `routeMap.ts`), so the destination panel finds it already in place.
currentView()

// The orrery's code arrived in two hops, each a round trip (#168): ask for all of it now, before
// React renders. The home's first visible frame also waits for the craft data (#334), so ask for
// that with the chunks, not when OrreryPage runs.
void prefetchOrrery()
prefetchOrreryBodies(queryClient)

const root = document.getElementById('root')
if (!root) throw new Error('Root element not found')

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={null}>
        <NextHomeLazy />
      </Suspense>
    </QueryClientProvider>
  </StrictMode>,
)
