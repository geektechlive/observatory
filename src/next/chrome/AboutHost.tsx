import { lazy, Suspense } from 'react'

import { useAbout } from './aboutStore'

// Loaded on first open: most visits never read it, so it is not in the preview's own chunk.
const AboutPanel = lazy(() => import('./AboutPanel'))

/** Draws About while it is open (#288). Rendered by the home, outside the stage's clipped box. */
export function AboutHost() {
  const open = useAbout((s) => s.open)
  if (!open) return null
  return (
    <Suspense fallback={null}>
      <AboutPanel />
    </Suspense>
  )
}
