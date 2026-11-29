import { useSunMoon } from '@/hooks/useSunMoon'

import styles from './earth.module.css'

/**
 * What the console's Sun & Moon panel leaves out (#283): when the Sun crosses the meridian and
 * when civil twilight ends. From the same query, so it shows nothing until the panel above it has
 * its data, and the panel keeps the loading and failure states.
 */
export function SunTimesExtra() {
  const { data } = useSunMoon()
  if (!data) return null
  return (
    <dl className={styles.facts ?? ''} aria-label="More Sun times">
      <div>
        <dt>Sun transit</dt>
        <dd>{data.sun.transit ?? 'unknown'}</dd>
      </div>
      <div>
        <dt>Civil twilight ends</dt>
        <dd>{data.sun.civilEnd ?? 'unknown'}</dd>
      </div>
    </dl>
  )
}
