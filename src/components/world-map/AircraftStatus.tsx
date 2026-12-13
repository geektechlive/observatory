import { aircraftAge } from '@/lib/aircraftAge'
import type { AircraftResponse } from '@/schemas/aircraft'

import styles from './world-map.module.css'

interface AircraftStatusProps {
  data: AircraftResponse | undefined
  /** The latest fetch failed. */
  failed: boolean
  now: number
}

/** How old the aircraft positions on the map are, or that there are none (#390). */
export function AircraftStatus({ data, failed, now }: AircraftStatusProps) {
  const age = aircraftAge(data, now)
  const minutes = age === null ? 0 : Math.floor(age / 60_000)
  let text = ''
  if (age !== null) text = `Aircraft seen ${minutes < 1 ? 'just now' : `${minutes} min ago`}`
  else if (failed || data) text = 'Aircraft unavailable'
  return (
    // Announced only when they are missing: the age changes every minute.
    <div
      className={styles.aircraftStatus ?? ''}
      role={age === null ? 'status' : undefined}
      data-aircraft-status=""
    >
      {text}
    </div>
  )
}
