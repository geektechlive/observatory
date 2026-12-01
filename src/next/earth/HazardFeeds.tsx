import { DataAge } from '@/components/ui/DataAge'
import { PanelState } from '@/components/ui/PanelState'
import { useEvents } from '@/hooks/useEvents'
import { useFires } from '@/hooks/useFires'
import { useGdacs } from '@/hooks/useGdacs'
import { httpsHref } from '@/lib/httpsHref'
import { eonetKind } from '@/lib/palette'
import { panelView } from '@/lib/panelView'
import { gdacsStatus } from '@/lib/severity'

import styles from './earth.module.css'
import { gdacsCountries } from './gdacsCountries'

const SHORT = 5
const EVERY_ROW = Number.POSITIVE_INFINITY

/** GDACS's event codes in words (the feed sends the two letters). */
const GDACS_TYPE: Readonly<Record<string, string>> = {
  EQ: 'Earthquake',
  TC: 'Tropical cyclone',
  FL: 'Flood',
  VO: 'Volcano',
  WF: 'Wildfire',
  DR: 'Drought',
}

interface FeedProps {
  /** List every row, not the first few (Expand). */
  all: boolean
}

function EonetEvents({ all }: FeedProps) {
  const view = panelView(useEvents(), 'eonet')
  return (
    <section className={styles.section ?? ''} aria-label="Natural events">
      <h3 className={styles.sectionHead ?? ''}>Natural events · NASA EONET</h3>
      {view.kind === 'loading' && <PanelState kind="loading" />}
      {view.kind === 'unavailable' && (
        <PanelState kind="unavailable" detail="NASA's event feed did not answer" />
      )}
      {view.kind === 'ready' && (
        <>
          <DataAge {...view.age} />
          {view.data.events.length === 0 ? (
            <PanelState kind="empty" detail="No open natural events" />
          ) : (
            <ul className={styles.list ?? ''}>
              {view.data.events.slice(0, all ? EVERY_ROW : SHORT).map((e) => {
                const href = httpsHref(e.link)
                const kind = eonetKind(e.categories[0]?.id ?? 'other')
                return (
                  <li key={e.id} className={styles.row ?? ''}>
                    <span className={styles.glyph ?? ''} aria-hidden="true">
                      {kind.letter}
                    </span>
                    <span className={styles.rowText ?? ''}>
                      {href ? (
                        <a href={href} target="_blank" rel="noreferrer">
                          {e.title}
                        </a>
                      ) : (
                        e.title
                      )}
                    </span>
                    <span className={styles.rowMeta ?? ''}>{kind.label}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function GdacsAlerts({ all }: FeedProps) {
  const view = panelView(useGdacs(true), 'gdacs')
  return (
    <section className={styles.section ?? ''} aria-label="Disaster alerts">
      <h3 className={styles.sectionHead ?? ''}>Disaster alerts · GDACS</h3>
      {view.kind === 'loading' && <PanelState kind="loading" />}
      {view.kind === 'unavailable' && (
        <PanelState kind="unavailable" detail="The GDACS alert feed did not answer" />
      )}
      {view.kind === 'ready' && (
        <>
          <DataAge {...view.age} />
          {view.data.events.length === 0 ? (
            <PanelState kind="empty" detail="No orange or red alerts" />
          ) : (
            <ul className={styles.list ?? ''}>
              {view.data.events.slice(0, all ? EVERY_ROW : SHORT).map((d) => {
                const hazard = gdacsStatus(d.alert) === 'hazard'
                const countries = gdacsCountries(d.country)
                return (
                  <li key={d.id} className={styles.row ?? ''}>
                    <span
                      className={`${styles.glyph ?? ''} ${hazard ? (styles.hazard ?? '') : ''}`}
                      aria-hidden="true"
                    >
                      {hazard ? '◆' : '▲'}
                    </span>
                    <span className={styles.rowText ?? ''}>
                      {GDACS_TYPE[d.type] ?? d.type}: {d.name}
                      {countries ? `, ${countries}` : ''}
                    </span>
                    <span className={styles.rowMeta ?? ''}>{d.alert}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function Fires() {
  const view = panelView(useFires(true), 'fires')
  return (
    <section className={styles.section ?? ''} aria-label="Fires">
      <h3 className={styles.sectionHead ?? ''}>Fires · NASA FIRMS</h3>
      {view.kind === 'loading' && <PanelState kind="loading" />}
      {view.kind === 'unavailable' && (
        <PanelState kind="unavailable" detail="NASA's fire feed did not answer" />
      )}
      {view.kind === 'ready' && (
        <>
          <DataAge {...view.age} />
          <p className={styles.sentence ?? ''}>
            {view.data.total === 0
              ? 'No fire detections in the latest pass.'
              : `${view.data.total.toLocaleString()} detections in the latest pass; the ${view.data.fires.length.toLocaleString()} brightest are drawn on Earth.`}
          </p>
        </>
      )}
    </section>
  )
}

/**
 * Natural events, disaster alerts and fires (#283): the Hazards and weather tab's lists. The
 * same feeds the map and the globe draw, as words, so a hazard is never only a dot.
 */
export function HazardFeeds({ all }: FeedProps) {
  return (
    <>
      <EonetEvents all={all} />
      <GdacsAlerts all={all} />
      <Fires />
    </>
  )
}
