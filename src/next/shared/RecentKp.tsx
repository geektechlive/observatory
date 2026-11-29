import { PanelState } from '@/components/ui/PanelState'
import { useSolarWind } from '@/hooks/useSolarWind'
import { panelView } from '@/lib/panelView'
import { kpStatus } from '@/lib/severity'

import styles from '../earth/earth.module.css'
import { kpTimeUtc } from './kpTime'

/**
 * The recent Kp readings, newest first (NOAA SWPC, the `solar-wind` feed). One component for the
 * Earth stop's Aurora tab and the Sun stop's Wind tab, so the table is the same wherever Kp is read.
 * A storm reading carries a glyph as well as the hazard colour. Every reading the Function sends is
 * listed: it keeps the last eight (`functions/api/solar-wind.ts`).
 */
export function RecentKp() {
  const wind = panelView(useSolarWind(), 'solar-wind')
  return (
    <section className={styles.section ?? ''} aria-label="Recent Kp">
      <h3 className={styles.sectionHead ?? ''}>Recent Kp · NOAA SWPC</h3>
      {wind.kind === 'loading' && <PanelState kind="loading" />}
      {wind.kind === 'unavailable' && (
        <PanelState kind="unavailable" detail="The NOAA Kp feed did not answer" />
      )}
      {wind.kind === 'ready' &&
        (wind.data.kpReadings.length === 0 ? (
          <PanelState kind="empty" detail="No Kp readings yet" />
        ) : (
          <table className={styles.table ?? ''}>
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col" className={styles.num ?? ''}>
                  Kp
                </th>
              </tr>
            </thead>
            <tbody>
              {wind.data.kpReadings.reverse().map((r) => (
                <tr key={r.time}>
                  <td>{kpTimeUtc(r.time)}</td>
                  <td
                    className={`${styles.num ?? ''} ${kpStatus(r.kp) === 'hazard' ? (styles.hazard ?? '') : ''}`}
                  >
                    {kpStatus(r.kp) === 'nominal' ? '' : '▲ '}
                    {r.kp}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
    </section>
  )
}
