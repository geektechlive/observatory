import type { ReactNode } from 'react'

import styles from './earth.module.css'

/**
 * A console panel in a tab (#283). The panels draw on the hull's GlassPanel plate (rivets, a label
 * bar, a breathing seam); inside a tab the plate is a square hairline block with its heading as a
 * plain label (earth.module.css `.plate`). The wrapper is the hook for that, so the console's own
 * panel is not touched and the classic site draws it as before.
 *
 * It is also where look A's colour rule is kept (#351): cyan is spacecraft and telemetry only, so
 * a panel that is neither passes `calm`, and its classic cyan and green are re-pointed to the ink
 * scale (`.calm`). A panel that IS spacecraft or live telemetry (the ISS plate, the DSN panel)
 * does not. It is opt-in so a stop outside the stops that were checked keeps what it drew;
 * `tests/unit/stop-panel-colours.test.tsx` pins every plate of the stops that were.
 */
export function Plate({
  children,
  calm = false,
  label,
}: {
  children: ReactNode
  calm?: boolean
  /** Names the plate to a screen reader (a group); nothing changes on the page. */
  label?: string
}) {
  return (
    <div
      className={`${styles.plate ?? ''} ${calm ? (styles.calm ?? '') : ''}`}
      {...(label === undefined ? {} : { role: 'group', 'aria-label': label })}
    >
      {children}
    </div>
  )
}
