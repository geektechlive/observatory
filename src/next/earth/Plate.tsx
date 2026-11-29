import type { ReactNode } from 'react'

import styles from './earth.module.css'

/**
 * A console panel in a tab (#283). The panels draw on the hull's GlassPanel plate (rivets, a label
 * bar, a breathing seam); inside a tab the plate is a square hairline block with its heading as a
 * plain label (earth.module.css `.plate`). The wrapper is the hook for that, so the console's own
 * panel is not touched and the classic site draws it as before.
 */
export function Plate({ children }: { children: ReactNode }) {
  return <div className={styles.plate ?? ''}>{children}</div>
}
