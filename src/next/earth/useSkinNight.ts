import { useEffect } from 'react'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'

/**
 * While the preview has the renderer, every skin with a night map (today Earth) draws its night side (#296): city lights and
 * the terminator. Turned off when the preview goes, so the classic orrery is as it was and the
 * night map's GPU memory is freed.
 */
export function useSkinNight(renderer: OrreryRenderer | null): void {
  useEffect(() => {
    if (!renderer) return
    renderer.setSkinNight(true)
    return () => {
      renderer.setSkinNight(false)
    }
  }, [renderer])
}
