import { useEffect } from 'react'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'

import { arrivalTable } from './arrivals'

/**
 * While the renderer is up, puts the preview's arrival framings on it, set before any flight
 * begins because a flight's distance is worked out at the pick. They follow the window's width and
 * are all cleared when the preview goes, so the classic orrery is as it was.
 */
export function useArrivals(renderer: OrreryRenderer | null): void {
  useEffect(() => {
    if (!renderer) return
    const apply = () => {
      for (const [key, arrival] of arrivalTable(window.innerWidth))
        renderer.setArrival(key, arrival)
    }
    apply()
    window.addEventListener('resize', apply)
    return () => {
      window.removeEventListener('resize', apply)
      renderer.clearArrivals()
    }
  }, [renderer])
}
