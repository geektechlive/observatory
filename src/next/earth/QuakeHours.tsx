import type { Quake } from '@/schemas/quakes'

import styles from './earth.module.css'
import { type HourBin, quakesPerHour } from './quakeLead'

/** The words a screen reader gets for the chart: the total, the busiest hour and the red hours. */
function describe(bins: readonly HourBin[]): string {
  const total = bins.reduce((n, b) => n + b.count, 0)
  const hazardHours = bins.filter((b) => b.hazard).length
  const peak = bins.reduce((best, b, i) => (b.count > (bins[best]?.count ?? 0) ? i : best), 0)
  const hoursAgo = bins.length - 1 - peak
  const busiest =
    total === 0
      ? ''
      : ` The busiest hour had ${String(bins[peak]?.count ?? 0)}, ${hoursAgo === 0 ? 'the latest hour' : `${String(hoursAgo)} h ago`}.`
  const hazard =
    hazardHours === 0
      ? ''
      : ` ${String(hazardHours)} ${hazardHours === 1 ? 'hour' : 'hours'} had an M6 or bigger.`
  return `Quakes per hour over the last 24 hours, ${String(total)} in all.${busiest}${hazard}`
}

/**
 * The Quakes tab's hourly chart (#350, build spec: "Quakes per hour, last 24 hours"). One bar per
 * hour, the oldest on the left. Height is the count, and an hour with a hazard-strength quake (M6,
 * the same line as the table's red) is in the hazard colour, so the figure does not rest on colour:
 * the image's name says the total, the busiest hour and the red hours. Nothing animates.
 */
export function QuakeHours({ quakes, now }: { quakes: readonly Quake[]; now: number }) {
  const bins = quakesPerHour(quakes, now)
  const max = Math.max(1, ...bins.map((b) => b.count))
  return (
    <figure className={styles.hours ?? ''}>
      <div className={styles.bars ?? ''} role="img" aria-label={describe(bins)}>
        {bins.map((b, i) => (
          <span
            // The bin's position is its identity: the list never reorders.
            key={i}
            className={`${styles.bar ?? ''} ${b.hazard ? (styles.barHazard ?? '') : ''} ${b.count === 0 ? (styles.barEmpty ?? '') : ''}`}
            // An empty hour is a hairline (CSS), so it never reads as a one-quake hour.
            style={
              b.count === 0
                ? undefined
                : { height: `${String(Math.round((b.count / max) * 100))}%` }
            }
            data-hour={String(bins.length - 1 - i)}
            data-empty={b.count === 0 ? '' : undefined}
            data-hazard={b.hazard ? '' : undefined}
          />
        ))}
      </div>
      <figcaption className={styles.source ?? ''}>
        Quakes per hour, last 24 hours. Red: an M6 or bigger in that hour.
      </figcaption>
    </figure>
  )
}
