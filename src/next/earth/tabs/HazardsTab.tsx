import { NwsAlertsPanel } from '@/components/panels/NwsAlertsPanel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

import { useExpanded } from '../../destination/destinationStore'
import styles from '../earth.module.css'
import { EarthMap } from '../EarthMap'
import { HazardFeeds } from '../HazardFeeds'
import { NwsAlertTable } from '../NwsAlertTable'
import { Plate } from '../Plate'

/**
 * Hazards and weather (#283): US weather alerts, NASA's natural events, GDACS disaster alerts and
 * fires, as lists. Expand lists every row (every US alert, not the console's four) and opens the
 * flat map with every layer a hazard can sit on: the alert polygons, events, alerts, fires, air
 * quality, ocean buoys, aircraft and precipitation.
 */
export function HazardsTab() {
  const expanded = useExpanded('Earth')
  const lists = (
    <div className={styles.tab ?? ''}>
      <p className={styles.sentence ?? ''}>
        Events, fires and fireballs are marked on Earth. Expand opens the map with the alert areas,
        air quality, buoys, aircraft and rain.
      </p>
      <ErrorBoundary label="Weather alerts">
        <Plate calm>
          <NwsAlertsPanel />
        </Plate>
      </ErrorBoundary>
      {expanded && (
        <ErrorBoundary label="All weather alerts">
          <NwsAlertTable />
        </ErrorBoundary>
      )}
      <ErrorBoundary label="Hazard feeds">
        <HazardFeeds all={expanded} />
      </ErrorBoundary>
      <p className={styles.source ?? ''}>
        Sources: National Weather Service, NASA EONET, GDACS, NASA FIRMS.
      </p>
    </div>
  )
  if (!expanded) return lists
  return (
    <div className={styles.expanded ?? ''}>
      {lists}
      <EarthMap
        choices={[
          { key: 'nws', label: 'US alerts' },
          { key: 'events', label: 'Events' },
          { key: 'disasters', label: 'Alerts' },
          { key: 'fires', label: 'Fires' },
          { key: 'air', label: 'Air PM2.5' },
          { key: 'buoys', label: 'Buoys' },
          { key: 'aircraft', label: 'Aircraft' },
          { key: 'precipitation', label: 'Rain' },
        ]}
        initial={['nws', 'events', 'disasters', 'fires']}
      />
    </div>
  )
}
