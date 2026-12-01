import { DataAge } from '@/components/ui/DataAge'
import { GlassPanel } from '@/components/ui/GlassPanel'
import { Label } from '@/components/ui/Label'
import { PanelState } from '@/components/ui/PanelState'
import { Readout } from '@/components/ui/Readout'
import { useFireball } from '@/hooks/useFireball'
import { fireballDateUtc, fireballRelative } from '@/lib/fireballTime'
import { formatDateUtc, formatKt, formatRelativeTime, utcIso } from '@/lib/format'
import { panelView } from '@/lib/panelView'

import styles from './fireball-list.module.css'

/** The rows the console shows; Expand in the redesign shows every one. */
const CONSOLE_ROWS = 8

/**
 * `all`: every fireball the feed carries (30), not the 8 the console shows, with each time read as
 * the UTC it is (#286); the console's own list reads it as UTC too, through `utcIso` (#302).
 */
export function FireballList({ all = false }: { all?: boolean } = {}) {
  const query = useFireball()
  const view = panelView(query, 'fireball')

  if (view.kind === 'loading') {
    return (
      <GlassPanel variant="tile" label="Fireballs">
        <PanelState kind="loading" />
      </GlassPanel>
    )
  }

  if (view.kind === 'unavailable') {
    return (
      <GlassPanel variant="tile" label="Fireballs">
        <PanelState kind="unavailable" detail="The fireball list is unavailable right now" />
      </GlassPanel>
    )
  }

  const { data, refreshFailed, age } = view

  const recent = all ? data.data : data.data.slice(0, CONSOLE_ROWS)

  // Energy spans orders of magnitude → log-scale the bar against the visible max.
  const energyOf = (e: string | null): number => (e !== null ? parseFloat(e) || 0 : 0)
  const maxLog = Math.log10(Math.max(1.1, ...recent.map((fb) => energyOf(fb.impactE))))

  if (recent.length === 0) {
    return (
      <GlassPanel variant="tile" label="Fireballs">
        {refreshFailed && <DataAge {...age} />}
        <PanelState kind="empty" detail="No fireballs reported recently" />
      </GlassPanel>
    )
  }

  return (
    <GlassPanel variant="tile" label="Fireballs">
      <DataAge {...age} />
      <div className={styles.fireballList ?? ''}>
        <ol className={styles.list ?? ''}>
          {recent.map((fb, idx) => {
            const hasLocation = fb.lat != null && fb.lon != null
            const locationStr = hasLocation
              ? `${fb.lat}° ${fb.latDir ?? ''} · ${fb.lon}° ${fb.lonDir ?? ''}`
              : 'Location unavailable'
            const vel = fb.vel != null ? `${parseFloat(fb.vel).toFixed(1)} km/s` : null
            const e = energyOf(fb.impactE)
            const energyPct = e > 0 ? Math.max(4, (Math.log10(e + 1) / maxLog) * 100) : 0

            return (
              <li key={`${fb.date}-${idx}`} className={styles.item ?? ''}>
                <div className={styles.itemTop ?? ''}>
                  <span className={styles.relTime ?? ''}>
                    {all ? fireballRelative(fb.date) : formatRelativeTime(utcIso(fb.date))}
                  </span>
                  <Readout value={formatKt(fb.impactE)} className={styles.energy ?? ''} />
                </div>
                {energyPct > 0 && (
                  <div className={styles.energyTrack ?? ''} aria-hidden="true">
                    <div className={styles.energyFill ?? ''} style={{ width: `${energyPct}%` }} />
                  </div>
                )}
                <Label>{all ? fireballDateUtc(fb.date) : formatDateUtc(utcIso(fb.date))}</Label>
                <div className={styles.itemBottom ?? ''}>
                  {vel && (
                    <>
                      <span className={styles.velocity ?? ''}>{vel}</span>
                      <span className={styles.dot ?? ''} aria-hidden="true" />
                    </>
                  )}
                  <span className={styles.location ?? ''}>{locationStr}</span>
                </div>
              </li>
            )
          })}
        </ol>
      </div>
    </GlassPanel>
  )
}
