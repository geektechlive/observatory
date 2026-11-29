import { DataAge } from '@/components/ui/DataAge'
import { PanelState } from '@/components/ui/PanelState'
import { useNwsAlerts } from '@/hooks/useNwsAlerts'
import { panelView } from '@/lib/panelView'
import { nwsStatus, type NwsTier } from '@/lib/severity'

import styles from './earth.module.css'

const RANK: Record<NwsTier, number> = { extreme: 0, severe: 1, moderate: 2, minor: 3, unknown: 4 }

/** Hazard severities get the diamond, a watch the triangle: never colour alone. */
const GLYPH = { hazard: '◆', watch: '▲', nominal: '●' } as const

/**
 * Every active US weather alert (#283, Expand), strongest first. The console's panel lists the
 * four strongest; this is the rest, with the same severity scale. The alert polygons are on the
 * map beside it.
 */
export function NwsAlertTable() {
  const view = panelView(useNwsAlerts(true), 'nws')
  if (view.kind === 'loading') return <PanelState kind="loading" />
  if (view.kind === 'unavailable') {
    return (
      <PanelState kind="unavailable" detail="The National Weather Service feed did not answer" />
    )
  }
  const rows = view.data.features
    .map((alert) => ({ alert, ...nwsStatus(alert.severity) }))
    .sort((a, b) => RANK[a.tier] - RANK[b.tier])
  return (
    <section className={styles.section ?? ''} aria-label="All US weather alerts">
      <h3 className={styles.sectionHead ?? ''}>All US weather alerts · {rows.length}</h3>
      <DataAge {...view.age} />
      {rows.length === 0 ? (
        <PanelState kind="empty" detail="No active US weather alerts" />
      ) : (
        <ul className={styles.list ?? ''}>
          {rows.map(({ alert, tier, status }, i) => (
            <li key={`${alert.event}-${String(i)}`} className={styles.row ?? ''} data-tier={tier}>
              <span
                className={`${styles.glyph ?? ''} ${status === 'hazard' ? (styles.hazard ?? '') : ''}`}
                aria-hidden="true"
              >
                {GLYPH[status]}
              </span>
              <span className={styles.rowText ?? ''}>
                {alert.event}: {alert.headline}
              </span>
              <span className={styles.rowMeta ?? ''}>
                {tier === 'unknown' ? 'Alert' : alert.severity}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
