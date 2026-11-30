import { useState } from 'react'

import { PanelState } from '@/components/ui/PanelState'
import { useSpaceTrackHistory } from '@/hooks/useSpaceTrackHistory'
import type { HistoryObject } from '@/schemas/spaceTrackHistory'

import type { TabContentProps } from '../../destination/registry'
import styles from '../../earth/earth.module.css'
import { Lead } from '../../earth/Lead'
import {
  altitudeSeries,
  appendLive,
  describeSeries,
  recentWindow,
  seriesExtremes,
  shortDate,
  yearRows,
} from '../altitude'
import { AltitudeChart } from '../AltitudeChart'
import own from '../orbit.module.css'
import { ISS_NORAD, isSatPlace, SAT_PLACE_PREFIX } from '../orbitPlace'
import { useLiveElements } from '../useLiveElements'
import { useOrbitExpanded } from '../useOrbitExpanded'

const TWO_YEARS_MS = 2 * 365 * 86_400_000
const NAMES: Readonly<Record<string, string>> = {
  '25544': 'ISS',
  '20580': 'Hubble',
  '48274': 'Tiangong',
}
const label = (o: HistoryObject) => NAMES[o.noradId] ?? o.name

const noradOf = (key: string) => (isSatPlace(key) ? key.slice(SAT_PLACE_PREFIX.length) : ISS_NORAD)

/**
 * Altitude (#284): the ISS's mean altitude from Space-Track's weekly element sets since 2016,
 * with Hubble and Tiangong beside it. The tab shows the last two years; Expand shows every year
 * and a table of each. The sets are downloaded once, by the refresh job, from GP_HISTORY (never
 * asked of Space-Track from here), and the altitude is worked out from each set's mean motion.
 */
export function AltitudeTab({ objectKey }: TabContentProps) {
  const expanded = useOrbitExpanded()
  const query = useSpaceTrackHistory()
  const [picked, setPicked] = useState<string | null>(null)
  const live = useLiveElements()

  if (query.isLoading) {
    return (
      <div className={`${styles.tab ?? ''} ${own.reserve ?? ''}`}>
        <PanelState kind="loading" detail="Loading the element-set history…" />
      </div>
    )
  }
  if (!query.data) {
    return (
      <div className={`${styles.tab ?? ''} ${own.reserve ?? ''}`}>
        <PanelState kind="unavailable" detail="The element-set history did not answer" />
      </div>
    )
  }

  const objects = query.data.objects.filter((o) => o.rows.length > 0)
  const wanted = picked ?? noradOf(objectKey)
  const object =
    objects.find((o) => o.noradId === wanted) ??
    objects.find((o) => o.noradId === ISS_NORAD) ??
    objects[0]
  if (!object) {
    return (
      <div className={`${styles.tab ?? ''} ${own.reserve ?? ''}`}>
        <PanelState kind="empty" detail="No element sets yet" />
      </div>
    )
  }

  // The history ends with the last completed month; the newest point is the live element set
  // the site already fetches, when there is one newer than that.
  const liveNow = live.get(object.noradId)
  const all = appendLive(altitudeSeries(object.rows), liveNow)
  const shown = expanded ? all : recentWindow(all, TWO_YEARS_MS)
  const name = label(object)
  const summary = describeSeries(name, shown)
  // The lead and the chart are scaled from the same `shown` array.
  const { min, max } = seriesExtremes(shown)
  const latest = shown.at(-1)
  const latestIsLive = liveNow !== undefined && latest?.t === liveNow.t
  const years = yearRows(all)
  const charted = objects.some((o) => o.noradId === wanted)

  return (
    <div className={styles.tab ?? ''}>
      {latest && (
        <Lead
          numbers={[
            {
              value: String(Math.round(latest.km)),
              label: latestIsLive ? `${name} now, km` : `${name} ${shortDate(latest.t)}, km`,
            },
            { value: String(Math.round(max)), label: 'highest, km' },
            { value: String(Math.round(min)), label: 'lowest, km' },
          ]}
        >
          {`About ${String(Math.round(latest.km))} km mean altitude, from the element set of ${shortDate(latest.t)}. Drag pulls it down; a reboost lifts it.`}
        </Lead>
      )}
      {!charted && picked === null && (
        <p className={styles.sentence ?? ''}>Charted for the ISS, Hubble and Tiangong.</p>
      )}
      <AltitudeChart points={shown} summary={summary} joinLast={latestIsLive} />
      <div role="group" aria-label="Object" className={styles.switches ?? ''}>
        {objects.map((o) => (
          <button
            key={o.noradId}
            type="button"
            className={styles.switch ?? ''}
            aria-pressed={o.noradId === object.noradId}
            onClick={() => {
              setPicked(o.noradId)
            }}
          >
            {label(o)}
          </button>
        ))}
      </div>
      <p className={styles.sentence ?? ''}>{summary}</p>
      {expanded && (
        <section className={styles.section ?? ''} aria-label="Altitude by year">
          <h3 className={styles.sectionHead ?? ''}>By year</h3>
          <table className={styles.table ?? ''}>
            <thead>
              <tr>
                <th scope="col">Year</th>
                <th scope="col" className={styles.num ?? ''}>
                  Sets
                </th>
                <th scope="col" className={styles.num ?? ''}>
                  Lowest
                </th>
                <th scope="col" className={styles.num ?? ''}>
                  Highest
                </th>
                <th scope="col" className={styles.num ?? ''}>
                  Last
                </th>
              </tr>
            </thead>
            <tbody>
              {years.map((r) => (
                <tr key={r.year}>
                  <td>{r.year}</td>
                  <td className={styles.num ?? ''}>{r.sets}</td>
                  <td className={styles.num ?? ''}>{Math.round(r.min)} km</td>
                  <td className={styles.num ?? ''}>{Math.round(r.max)} km</td>
                  <td className={styles.num ?? ''}>{Math.round(r.last)} km</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <p className={styles.source ?? ''}>
        Sources: Space-Track.org (USSPACECOM) GP_HISTORY, one element set a week up to the last
        completed month, then the latest element set from CelesTrak. The altitude is worked out from
        each set&apos;s mean motion, so it is an approximate mean over the orbit, a few km from what
        a full orbit model gives, not a reading at one moment.
      </p>
    </div>
  )
}
