import { PanelState } from '@/components/ui/PanelState'
import { useSatellites } from '@/hooks/useSatellites'

import styles from '../earth/earth.module.css'

const fmtLat = (v: number) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'N' : 'S'}`
const fmtLon = (v: number) => `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'E' : 'W'}`

/** Hubble and Tiangong, tracked live by SGP4 from the daily element sets (the `satellites` feed). */
export function TrackedSatellites() {
  const sats = useSatellites(true)
  return (
    <section className={styles.section ?? ''} aria-label="Tracked satellites">
      <h3 className={styles.sectionHead ?? ''}>Hubble and Tiangong now</h3>
      {sats.length === 0 ? (
        <PanelState kind="loading" detail="Working out where they are" />
      ) : (
        <table className={styles.table ?? ''}>
          <thead>
            <tr>
              <th scope="col">Satellite</th>
              <th scope="col">Over</th>
              <th scope="col" className={styles.num ?? ''}>
                Altitude
              </th>
            </tr>
          </thead>
          <tbody>
            {sats.map((s) => (
              <tr key={s.name}>
                <td>{s.name}</td>
                <td>
                  {fmtLat(s.lat)} {fmtLon(s.lon)}
                </td>
                <td className={styles.num ?? ''}>{Math.round(s.alt)} km</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
