/**
 * Early loading of the orrery's code (#168).
 *
 * The orrery is a lazy page: OrreryPage, then (once it runs) OrreryRenderer and three.js.
 * Measured on production (2026-11-08, cold /orrery/): the page started ~467 ms after boot
 * and the renderer ~531 ms after that, so the first 3D frame came at ~1.0 s on a fast link
 * and 5.9 s on a throttled phone. Each hop is a round trip, and a round trip is what a
 * phone pays most for.
 *
 * `prefetchOrrery` asks for the page and the renderer in the same breath. Vite wraps each
 * dynamic import with a preload of that chunk's own static imports, so three.js (the
 * renderer's) is requested together with the renderer, and nothing waits on a parent chunk.
 * It is called by main.tsx before React renders: the orrery is the home page (the hover and idle
 * paths of the classic dial went at the flip, #292, with the preload manifest they read).
 *
 * Keep this file free of the orrery's own imports: it is in the first load, and
 * check-bundle's `entry-has-no-orrery` rule fails the build if orrery code follows it in.
 */

export interface OrreryLoaders {
  page: () => Promise<unknown>
  renderer: () => Promise<unknown>
}

/** Both loaders at once, once; never rejects, and a failure may be tried again. */
export function createOrreryPrefetch(loaders: OrreryLoaders): () => Promise<void> {
  let started: Promise<void> | null = null
  return () => {
    started ??= Promise.all([loaders.page(), loaders.renderer()]).then(
      () => undefined,
      () => {
        started = null
      },
    )
    return started
  }
}

// One import() per chunk, shared with the lazy page in NextHome.tsx and with OrreryPage's own
// renderer import: the browser keys modules by URL, so all of them are the same request.
export const loadOrreryPage = () => import('@/components/orrery/OrreryPage')
export const loadOrreryRenderer = () => import('@/components/orrery/three/OrreryRenderer')

export const prefetchOrrery = createOrreryPrefetch({
  page: loadOrreryPage,
  renderer: loadOrreryRenderer,
})
