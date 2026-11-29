import { DataAge } from '@/components/ui/DataAge'
import { PanelState } from '@/components/ui/PanelState'
import { useAurora } from '@/hooks/useAurora'
import { useSolarWind } from '@/hooks/useSolarWind'
import { HORIZON_REACH_DEG, reachExtreme, type ReachPoint } from '@/lib/auroraReach'
import { panelView } from '@/lib/panelView'
import { kpStatus } from '@/lib/severity'

import styles from './earth.module.css'

const KP_ROWS = 12

/** "52°N", or "quiet" when nothing reaches the threshold; the horizon line sits further out. */
function edge(line: readonly ReachPoint[], horizon: boolean): string {
  const e = reachExtreme(line)
  if (!e) return 'quiet'
  const lat = Math.abs(e.lat) - (horizon ? HORIZON_REACH_DEG : 0)
  return `${horizon ? '~' : ''}${String(lat)}°${e.lat > 0 ? 'N' : 'S'}`
}

const utc = (iso: string) => {
  const t = Date.parse(iso)
  return Number.isFinite(t)
    ? `${new Date(t).toISOString().slice(0, 16).replace('T', ' ')} UTC`
    : iso
}

/**
 * The aurora forecast in full (#283, Expand): when the OVATION model was observed and what it
 * forecasts, how far south and north the oval reaches at the likely (10%) and possible (5%)
 * thresholds, and the recent Kp readings. The same two feeds the tab's panel and the aurora
 * on Earth read.
 */
export function AuroraDetail() {
  const aurora = panelView(useAurora(true), 'aurora')
  const wind = panelView(useSolarWind(), 'solar-wind')
  const reach = aurora.kind === 'ready' ? aurora.data.reach : undefined
  return (
    <>
      <section className={styles.section ?? ''} aria-label="Aurora forecast">
        <h3 className={styles.sectionHead ?? ''}>Aurora forecast · NOAA OVATION</h3>
        {aurora.kind === 'loading' && <PanelState kind="loading" />}
        {aurora.kind === 'unavailable' && (
          <PanelState kind="unavailable" detail="NOAA's aurora forecast did not answer" />
        )}
        {aurora.kind === 'ready' && (
          <>
            <DataAge {...aurora.age} />
            <p className={styles.sentence ?? ''}>
              Observed {utc(aurora.data.observationTime)}, forecast for{' '}
              {utc(aurora.data.forecastTime)}.
            </p>
            {reach ? (
              <table className={styles.table ?? ''}>
                <caption className={styles.source ?? ''}>
                  How far from the poles the aurora reaches
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Chance</th>
                    <th scope="col" className={styles.num ?? ''}>
                      North, overhead
                    </th>
                    <th scope="col" className={styles.num ?? ''}>
                      North, horizon
                    </th>
                    <th scope="col" className={styles.num ?? ''}>
                      South, overhead
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(['likely', 'possible'] as const).map((kind) => (
                    <tr key={kind}>
                      <th scope="row">{kind === 'likely' ? 'Likely, 10%' : 'Possible, 5%'}</th>
                      <td className={styles.num ?? ''}>{edge(reach[kind].n, false)}</td>
                      <td className={styles.num ?? ''}>{edge(reach[kind].n, true)}</td>
                      <td className={styles.num ?? ''}>{edge(reach[kind].s, false)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <PanelState kind="empty" detail="No reach lines in this forecast" />
            )}
          </>
        )}
      </section>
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
                {wind.data.kpReadings
                  .slice(-KP_ROWS)
                  .reverse()
                  .map((r) => (
                    <tr key={r.time}>
                      <td>{utc(r.time)}</td>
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
    </>
  )
}
