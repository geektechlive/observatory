import { SeismicPanel } from '@/components/panels/SeismicPanel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { useNow } from '@/hooks/useNow'
import { useQuakes } from '@/hooks/useQuakes'

import { useExpanded } from '../../destination/destinationStore'
import { AftershockTable } from '../AftershockTable'
import styles from '../earth.module.css'
import { EarthMap } from '../EarthMap'
import { Lead } from '../Lead'
import { Plate } from '../Plate'
import { QuakeHours } from '../QuakeHours'
import { quakeLead } from '../quakeLead'
import { QuakeTable } from '../QuakeTable'

const CLOCK_TICK_MS = 60_000

/**
 * Quakes (#283, #350): the USGS 24-hour feed. The lead's numbers, one sentence, the hourly chart
 * (quakes per hour, red for an M6 hour), then every quake with its depth, tsunami flag and USGS
 * page, and the aftershock odds for the next day as well as the week. Each fact is said once: the
 * console's SeismicPanel (the four strongest, USGS's aftershock odds) is the table and odds again,
 * so it is drawn only in Expand, where the lists are complete and the map is beside them. Expand
 * lists every row and every forecast, and shows the flat map with the quakes on it.
 */
export function QuakesTab() {
  const expanded = useExpanded('Earth')
  const { data } = useQuakes()
  const now = useNow(CLOCK_TICK_MS).getTime()
  const lead = data ? quakeLead(data.quakes, now) : null
  const strongest = lead?.strongest

  const list = (
    <div className={styles.tab ?? ''}>
      {lead && (
        <Lead
          numbers={[
            { value: String(lead.recent), label: 'quakes in 24 h' },
            { value: String(lead.notable), label: 'M4.5 and up' },
            ...(strongest?.mag != null
              ? [{ value: `M${strongest.mag.toFixed(1)}`, label: 'strongest' }]
              : []),
          ]}
        >
          {strongest
            ? 'Spikes on Earth mark each quake; taller is stronger. The table names them.'
            : 'No quakes in the last 24 hours.'}
        </Lead>
      )}
      {data && <QuakeHours quakes={data.quakes} now={now} />}
      {expanded && (
        <ErrorBoundary label="Seismic">
          <Plate calm>
            <SeismicPanel />
          </Plate>
        </ErrorBoundary>
      )}
      <ErrorBoundary label="Quakes">
        <QuakeTable all={expanded} />
      </ErrorBoundary>
      <ErrorBoundary label="Aftershock odds">
        <AftershockTable all={expanded} />
      </ErrorBoundary>
      <p className={styles.source ?? ''}>Source: USGS earthquake feed and aftershock forecasts.</p>
    </div>
  )

  if (!expanded) return list
  return (
    <div className={styles.expanded ?? ''}>
      {list}
      <EarthMap
        choices={[
          { key: 'quakes', label: 'Quakes' },
          { key: 'iss', label: 'ISS' },
          { key: 'events', label: 'Events' },
        ]}
        initial={['quakes', 'iss']}
      />
    </div>
  )
}
