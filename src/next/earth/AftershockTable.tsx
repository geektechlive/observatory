import { DataAge } from '@/components/ui/DataAge'
import { PanelState } from '@/components/ui/PanelState'
import { useAftershocks } from '@/hooks/useAftershocks'
import { httpsHref } from '@/lib/httpsHref'
import { panelView } from '@/lib/panelView'
import { aftershockStatus } from '@/lib/severity'

import styles from './earth.module.css'
import { percent } from './quakeLead'

const SHORT = 3
const EVERY_ROW = Number.POSITIVE_INFINITY

/**
 * USGS's aftershock forecasts (#76), with the chance for the next day beside the week's, which
 * the console's panel does not show (#283). Only significant quakes get a forecast, so the list
 * is often short, and it can arrive hours after the event.
 */
export function AftershockTable({ all }: { all: boolean }) {
  const view = panelView(useAftershocks(), 'aftershocks')
  if (view.kind === 'loading') return <PanelState kind="loading" />
  if (view.kind === 'unavailable') {
    return <PanelState kind="unavailable" detail="USGS's aftershock forecasts did not answer" />
  }
  const rows = view.data.forecasts.slice(0, all ? EVERY_ROW : SHORT)
  return (
    <section className={styles.section ?? ''} aria-label="Aftershock odds">
      <h3 className={styles.sectionHead ?? ''}>Aftershock odds · USGS</h3>
      <DataAge {...view.age} />
      {rows.length === 0 ? (
        <PanelState
          kind="empty"
          detail="No forecasts now. Only significant quakes get one, sometimes hours after the event."
        />
      ) : (
        <table className={styles.table ?? ''}>
          <thead>
            <tr>
              <th scope="col">Quake</th>
              <th scope="col" className={styles.num ?? ''}>
                24 h M5+
              </th>
              <th scope="col" className={styles.num ?? ''}>
                24 h M6+
              </th>
              <th scope="col" className={styles.num ?? ''}>
                7 d M5+
              </th>
              <th scope="col" className={styles.num ?? ''}>
                7 d M6+
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => {
              const href = httpsHref(f.url)
              const dayHazard = aftershockStatus(f.day) === 'hazard'
              const weekHazard = aftershockStatus(f.week) === 'hazard'
              return (
                <tr key={f.id}>
                  <td>
                    {href ? (
                      <a href={href} target="_blank" rel="noreferrer">
                        M{f.mag.toFixed(1)} {f.place}
                      </a>
                    ) : (
                      `M${f.mag.toFixed(1)} ${f.place}`
                    )}
                  </td>
                  <td className={`${styles.num ?? ''} ${dayHazard ? (styles.hazard ?? '') : ''}`}>
                    {dayHazard && '◆ '}
                    {percent(f.day.m5)}
                  </td>
                  <td className={`${styles.num ?? ''} ${dayHazard ? (styles.hazard ?? '') : ''}`}>
                    {percent(f.day.m6)}
                  </td>
                  <td className={`${styles.num ?? ''} ${weekHazard ? (styles.hazard ?? '') : ''}`}>
                    {weekHazard && '◆ '}
                    {percent(f.week.m5)}
                  </td>
                  <td className={`${styles.num ?? ''} ${weekHazard ? (styles.hazard ?? '') : ''}`}>
                    {percent(f.week.m6)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
