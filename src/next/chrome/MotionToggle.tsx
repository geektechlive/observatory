import { useEffect } from 'react'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import { useReducedMotion } from '@/hooks/useReducedMotion'

import styles from './chrome.module.css'
import { useMotion } from './motionStore'

/**
 * Pause motion (#294, WCAG 2.2.2 Pause, Stop, Hide): a visible, keyboard-reachable switch for the
 * two things on the home that move by themselves for more than five seconds, the camera drift and
 * the Today hub's news pulse. The name stays "Pause motion" and `aria-pressed` carries the state
 * (a name that flipped with it would be announced "Resume, pressed"). The glyph stays the pause
 * mark too: a play mark beside the words "Pause motion" would read as the opposite of the state.
 * The pressed state is the button filled in ink (`chrome.module.css`). The pause holds until the
 * visitor resumes, and is kept in this browser (`motionStore.ts`).
 *
 * The renderer is shared and rebuilt on a look change or a lost context, so the stored state is
 * pushed to whichever renderer is current. Under reduced motion nothing loops, so there is nothing
 * to pause and the control is not drawn; it is not drawn either with no renderer to pause.
 */
export function MotionToggle({ renderer }: { renderer: OrreryRenderer | null }) {
  const paused = useMotion((s) => s.paused)
  const toggle = useMotion((s) => s.toggle)
  const reduced = useReducedMotion()

  useEffect(() => {
    renderer?.setMotionPaused(paused)
  }, [renderer, paused])

  if (!renderer || reduced) return null
  return (
    <button
      type="button"
      className={`${styles.button ?? ''} ${styles.motion ?? ''}`}
      data-label-obstacle=""
      data-motion-toggle=""
      aria-pressed={paused}
      onClick={toggle}
    >
      <span aria-hidden="true" className={styles.motionIcon ?? ''}>
        ❚❚
      </span>
      <span className={styles.motionWord ?? ''}>Pause motion</span>
    </button>
  )
}
