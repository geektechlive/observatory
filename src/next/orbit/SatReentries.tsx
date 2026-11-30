import { DataAge } from '@/components/ui/DataAge'
import { PanelState } from '@/components/ui/PanelState'
import { useNow } from '@/hooks/useNow'
import { useSpaceTrack } from '@/hooks/useSpaceTrack'
import { panelView } from '@/lib/panelView'
import { reentriesWithin, reentryWhen } from '@/lib/spaceTrackText'

import styles from '../earth/earth.module.css'
import { shortDate } from './altitude'

const SHORT = 5
const EVERY_ROW = Number.POSITIVE_INFINITY
const CLOCK_TICK_MS = 60_000
const WEEK_DAYS = 7

/**
 * Space-Track's re-entry predictions for the week (TIP messages, soonest first) and, in Expand,
 * the objects that came down in the last 30 days. Names come from the catalogue's own name map;
 * an object it has no name for shows its NORAD number.
 */
export function SatReentries({ all }: { all: boolean }) {
  const view = panelView(useSpaceTrack(), 'spacetrack')
  const now = useNow(CLOCK_TICK_MS).getTime()
  if (view.kind === 'loading') return <PanelState kind="loading" />
  if (view.kind === 'unavailable') {
    return <PanelState kind="unavailable" detail="Space-Track's re-entry list did not answer" />
  }
  const { tip, decays, names } = view.data
  const coming = tip ? reentriesWithin(tip.reentries, now, WEEK_DAYS) : []
  const shown = coming.slice(0, all ? EVERY_ROW : SHORT)
  const decayed = (decays?.recent ?? []).filter((d) => d.kind === 'historical')
  return (
    <section className={styles.section ?? ''} aria-label="Re-entries">
      <h3 className={styles.sectionHead ?? ''}>Re-entries in the next 7 days</h3>
      <DataAge {...view.age} />
      {tip === null ? (
        <PanelState kind="unavailable" detail="No re-entry predictions yet" />
      ) : coming.length === 0 ? (
        <PanelState kind="empty" detail="Space-Track predicts no re-entries this week" />
      ) : (
        <table className={styles.table ?? ''}>
          <thead>
            <tr>
              <th scope="col">Object</th>
              <th scope="col">Predicted</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.noradId}>
                <td>{names[r.noradId] ?? `NORAD ${r.noradId}`}</td>
                <td>{reentryWhen(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {coming.length > shown.length && (
        <p className={styles.source ?? ''}>
          {String(coming.length - shown.length)} more: Expand lists them all.
        </p>
      )}
      {all && decayed.length > 0 && (
        <>
          <h3 className={styles.sectionHead ?? ''}>Re-entered in the last 30 days</h3>
          <table className={styles.table ?? ''}>
            <thead>
              <tr>
                <th scope="col">Object</th>
                <th scope="col">Owner</th>
                <th scope="col">Re-entered</th>
              </tr>
            </thead>
            <tbody>
              {decayed.map((d) => (
                <tr key={`${d.noradId}-${d.decayEpoch}`}>
                  <td>{d.name}</td>
                  <td>{d.country}</td>
                  <td>{shortDate(Date.parse(d.decayEpoch))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}
