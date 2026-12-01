import { DataAge } from '@/components/ui/DataAge'
import { GlassPanel } from '@/components/ui/GlassPanel'
import { PanelState } from '@/components/ui/PanelState'
import { useSwpcAlerts } from '@/hooks/useSwpcAlerts'
import { formatRelativeTime, utcIso } from '@/lib/format'
import { panelView } from '@/lib/panelView'
import { statusVar } from '@/lib/severity'
import { swpcAlertStatus } from '@/lib/swpcAlertTone'

import styles from './swpc-alerts-panel.module.css'

// Warnings and severe alerts are hazards, watches and other alerts a watch, summaries and
// continuations quiet ink; never the cyan of telemetry (`swpcAlertStatus`, #298).

/** `all` lists every alert the feed carries (the preview's Expand); the console shows six. */
export function SwpcAlertsPanel({ all = false }: { all?: boolean }) {
  const query = useSwpcAlerts()
  const view = panelView(query, 'swpc-alerts')

  if (view.kind === 'loading') {
    return (
      <GlassPanel variant="tile" label="SWPC Alerts">
        <PanelState kind="loading" />
      </GlassPanel>
    )
  }

  if (view.kind === 'unavailable') {
    return (
      <GlassPanel variant="tile" label="SWPC Alerts">
        <PanelState kind="unavailable" detail="The NOAA SWPC alerts feed did not answer" />
      </GlassPanel>
    )
  }

  const { data, refreshFailed, age } = view

  if (data.alerts.length === 0) {
    return (
      <GlassPanel variant="tile" label="SWPC Alerts">
        {refreshFailed && <DataAge {...age} />}
        <PanelState kind="empty" detail="No active SWPC alerts" />
      </GlassPanel>
    )
  }

  return (
    <GlassPanel variant="tile" label="SWPC Alerts">
      <DataAge {...age} />
      <ol className={styles.list ?? ''}>
        {(all ? data.alerts : data.alerts.slice(0, 6)).map((a, i) => (
          <li key={`${a.productId}-${i}`} className={styles.item ?? ''}>
            <div className={styles.top ?? ''}>
              <span
                className={styles.code ?? ''}
                style={{ color: statusVar(swpcAlertStatus(a.productId, a.summary)) }}
              >
                {a.productId || 'SWPC'}
              </span>
              {a.issued && (
                <span className={styles.time ?? ''}>{formatRelativeTime(utcIso(a.issued))}</span>
              )}
            </div>
            <span className={styles.summary ?? ''}>{a.summary}</span>
          </li>
        ))}
      </ol>
    </GlassPanel>
  )
}
