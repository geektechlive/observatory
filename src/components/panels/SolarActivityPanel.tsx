import { DataAge } from '@/components/ui/DataAge'
import { GlassPanel } from '@/components/ui/GlassPanel'
import { Label } from '@/components/ui/Label'
import { NoValue } from '@/components/ui/NoValue'
import { PanelState } from '@/components/ui/PanelState'
import { Readout } from '@/components/ui/Readout'
import { Sparkline } from '@/components/ui/Sparkline'
import { useSolarActivity } from '@/hooks/useSolarActivity'
import { NO_VALUE } from '@/lib/noValue'
import { panelView } from '@/lib/panelView'
import { flareStatus, noaaScaleStatus, statusVar } from '@/lib/severity'
import type { SolarScaleDay } from '@/schemas/solarActivity'

import styles from './solar-activity-panel.module.css'

// GOES X-ray flare-class thresholds (long band, W/m²).
const XRAY_THRESHOLDS = [
  { value: 1e-6, color: 'var(--terminal)' }, // C
  { value: 1e-5, color: 'var(--amber)' }, // M
  { value: 1e-4, color: 'var(--mcrn)' }, // X
]

const classColor = (cls: string | null): string => statusVar(flareStatus(cls))
const scaleColor = (n: number): string => statusVar(noaaScaleStatus(n))

const SCALE_ROWS: { key: 'r' | 's' | 'g'; label: string; prefix: string }[] = [
  { key: 'r', label: 'Radio Blackout', prefix: 'R' },
  { key: 's', label: 'Radiation Storm', prefix: 'S' },
  { key: 'g', label: 'Geomagnetic', prefix: 'G' },
]

interface CellView {
  text: string
  /** A scale colours by severity; a forecast chance has no scale, so it stays neutral. */
  scale: number | null
  title: string
}

/** One table cell: an observed or G scale as "R1", a forecast R or S as its chance, "5/1%". */
function cellView(d: SolarScaleDay, row: (typeof SCALE_ROWS)[number]): CellView {
  const scale = d[row.key]
  if (row.key === 'g' || !d.forecast) {
    return {
      text: scale === null ? NO_VALUE : `${row.prefix}${scale}`,
      scale,
      title: `${row.label} scale`,
    }
  }
  if (row.key === 'r') {
    const text =
      d.rMinorProb === null || d.rMajorProb === null ? NO_VALUE : `${d.rMinorProb}/${d.rMajorProb}%`
    return { text, scale: null, title: 'Radio blackout chance: minor R1-R2 / major R3+' }
  }
  return {
    text: d.sProb === null ? NO_VALUE : `${d.sProb}%`,
    scale: null,
    title: 'Radiation storm chance, S1 or stronger',
  }
}

export function SolarActivityPanel() {
  const query = useSolarActivity()
  const view = panelView(query, 'solar-activity')

  if (view.kind === 'loading') {
    return (
      <GlassPanel variant="tile" label="Solar Activity" breathe className={styles.reserve ?? ''}>
        <PanelState kind="loading" />
      </GlassPanel>
    )
  }

  if (view.kind === 'unavailable') {
    return (
      <GlassPanel variant="tile" label="Solar Activity" breathe className={styles.reserve ?? ''}>
        <PanelState kind="unavailable" detail="The NOAA GOES X-ray feed did not answer" />
      </GlassPanel>
    )
  }

  const { data, age } = view

  const { xray, scales } = data
  const cls = xray.currentClass

  return (
    <GlassPanel variant="tile" label="Solar Activity" breathe className={styles.reserve ?? ''}>
      <DataAge {...age} />
      <div className={styles.panel ?? ''}>
        <div className={styles.xrayRow ?? ''}>
          <div className={styles.xrayReadout ?? ''}>
            <Readout
              value={cls ?? NO_VALUE}
              tone={flareStatus(cls) ?? 'default'}
              className={styles.xrayClass ?? ''}
            />
            <Label>GOES X-Ray</Label>
          </div>
          {xray.series.length > 1 && (
            <div className={styles.xraySpark ?? ''}>
              <Sparkline
                values={xray.series}
                mode="line"
                height={44}
                scale="log"
                min={1e-8}
                max={1e-4}
                color={classColor(cls)}
                thresholds={XRAY_THRESHOLDS}
                fill
                ariaLabel="GOES X-ray flux, last 6 hours, log scale"
              />
              <div className={styles.bandLabels ?? ''} aria-hidden="true">
                <span>X</span>
                <span>M</span>
                <span>C</span>
                <span>B</span>
              </div>
            </div>
          )}
        </div>

        {scales.length > 0 && (
          <div
            className={styles.scalesGrid ?? ''}
            role="table"
            aria-label="NOAA space weather scales"
          >
            <div className={styles.scalesHeaderRow ?? ''} role="row">
              <span className={styles.scaleRowLabel ?? ''} role="columnheader" />
              {scales.map((d) => (
                <span key={d.offset} className={styles.scaleColHead ?? ''} role="columnheader">
                  {d.label}
                </span>
              ))}
            </div>
            {SCALE_ROWS.map((row) => (
              <div key={row.key} className={styles.scaleRow ?? ''} role="row">
                <span className={styles.scaleRowLabel ?? ''} role="rowheader" title={row.label}>
                  {row.prefix}
                </span>
                {scales.map((d) => {
                  const cell = cellView(d, row)
                  const color = cell.scale === null ? undefined : scaleColor(cell.scale)
                  return (
                    <span
                      key={d.offset}
                      className={styles.scaleCell ?? ''}
                      role="cell"
                      title={cell.title}
                      style={color === undefined ? undefined : { color, borderColor: color }}
                    >
                      {cell.text === NO_VALUE ? <NoValue /> : cell.text}
                    </span>
                  )
                })}
              </div>
            ))}
            <p className={styles.scalesNote ?? ''}>
              Now is observed. The rest is NOAA&apos;s forecast; Today is the forecast for the same
              day as Now. Days are UTC. R and S are chances (R: minor / major), G is a scale.
            </p>
          </div>
        )}
      </div>
    </GlassPanel>
  )
}
