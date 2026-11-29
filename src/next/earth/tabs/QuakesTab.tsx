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
import { quakeLead } from '../quakeLead'
import { QuakeTable } from '../QuakeTable'

const CLOCK_TICK_MS = 60_000

/**
 * Quakes (#283): the USGS 24-hour feed. The console's panel (the four strongest and USGS's
 * aftershock odds) sits under the lead; below it, every quake with its depth, tsunami flag and
 * USGS page, and the aftershock odds for the next day as well as the week. Expand lists every
 * row and every forecast, and shows the flat map with the quakes on it.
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
            ? `The strongest was near ${strongest.place}. Spikes on Earth mark each quake; taller is stronger.`
            : 'No quakes in the last 24 hours.'}
        </Lead>
      )}
      <ErrorBoundary label="Seismic">
        <Plate>
          <SeismicPanel />
        </Plate>
      </ErrorBoundary>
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
