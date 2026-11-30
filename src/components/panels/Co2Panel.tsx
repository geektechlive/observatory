import { DataAge } from '@/components/ui/DataAge'
import { GlassPanel } from '@/components/ui/GlassPanel'
import { Label } from '@/components/ui/Label'
import { PanelState } from '@/components/ui/PanelState'
import { Readout } from '@/components/ui/Readout'
import { useCo2 } from '@/hooks/useCo2'
import { panelView } from '@/lib/panelView'

import styles from './counter-panel.module.css'

export function Co2Panel() {
  const query = useCo2()
  const view = panelView(query, 'co2')

  if (view.kind === 'loading') {
    return (
      <GlassPanel variant="tile" label="Atmospheric CO₂">
        <PanelState kind="loading" />
      </GlassPanel>
    )
  }

  if (view.kind === 'unavailable') {
    return (
      <GlassPanel variant="tile" label="Atmospheric CO₂">
        <PanelState kind="unavailable" detail="The NOAA CO₂ feed did not answer" />
      </GlassPanel>
    )
  }

  const { data, refreshFailed, age } = view
  const yoy = data.yearAgo !== null ? data.ppm - data.yearAgo : null

  return (
    <GlassPanel variant="tile" label="Atmospheric CO₂">
      {refreshFailed && <DataAge {...age} />}
      <div className={styles.panel ?? ''}>
        <Readout value={data.ppm.toFixed(1)} unit="ppm" className={styles.value ?? ''} />
        <Label tone="dim">Global trend · NOAA, four baseline observatories</Label>
        <span className={styles.sub ?? ''}>
          {yoy !== null && <span className={styles.delta ?? ''}>+{yoy.toFixed(1)} ppm/yr · </span>}
          {data.date}
        </span>
      </div>
    </GlassPanel>
  )
}
