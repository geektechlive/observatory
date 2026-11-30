import { isWaxing, moonLitPath } from '@/lib/moon'
import { MOON_DISC_HEX } from '@/lib/palette'

import styles from './moon.module.css'

const R = 34

interface MoonDiscProps {
  /** USNO's phase name ("Waxing Gibbous"). */
  phase: string
  /** Illuminated percent, 0 to 100. */
  illum: number
}

/** The Moon's disc as it looks now: the lit part drawn from the illuminated fraction. */
export function MoonDisc({ phase, illum }: MoonDiscProps) {
  const lit = moonLitPath(R, illum / 100, isWaxing(phase))
  return (
    <svg
      className={styles.disc ?? ''}
      viewBox={`${String(-R - 2)} ${String(-R - 2)} ${String((R + 2) * 2)} ${String((R + 2) * 2)}`}
      role="img"
      aria-label={`${phase}, ${String(illum)} percent illuminated`}
    >
      <circle r={R} fill={MOON_DISC_HEX.dark} />
      <path d={lit} fill={MOON_DISC_HEX.lit} opacity={0.92} />
      <circle r={R} fill="none" stroke="var(--next-rule)" strokeWidth={0.6} />
    </svg>
  )
}
