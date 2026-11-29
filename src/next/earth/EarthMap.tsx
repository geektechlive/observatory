import { lazy, Suspense, useState } from 'react'

import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { LAYER_KEYS, type LayerKey } from '@/store/ui'

import styles from './earth.module.css'

// The same lazy chunk as the classic Earth console's map (App.tsx): one request for it.
const WorldMap = lazy(() =>
  import('@/components/world-map/WorldMap').then((m) => ({ default: m.WorldMap })),
)

export interface MapChoice {
  key: LayerKey
  label: string
}

interface EarthMapProps {
  /** The layers the visitor can switch, in order. */
  choices: readonly MapChoice[]
  /** The ones on when the map opens. */
  initial: readonly LayerKey[]
}

const allOff = (): Record<LayerKey, boolean> =>
  Object.fromEntries(LAYER_KEYS.map((k) => [k, false])) as Record<LayerKey, boolean>

/**
 * The flat MapLibre map for an Expand view (#283). It is `WorldMap` as it is, with its credits
 * (the attribution control stays `compact: false`) and its worker wired. The layer switches are
 * this view's own: they are handed to the map as a prop, so they never touch the layers the
 * classic Earth console saved in the browser.
 */
export function EarthMap({ choices, initial }: EarthMapProps) {
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>(() => ({
    ...allOff(),
    ...Object.fromEntries(initial.map((k) => [k, true])),
  }))
  const toggle = (key: LayerKey) => {
    setLayers((now) => ({ ...now, [key]: !now[key] }))
  }
  return (
    <div className={styles.mapBox ?? ''} data-earth-map="">
      <div role="group" aria-label="Map layers" className={styles.switches ?? ''}>
        {choices.map((c) => (
          <button
            key={c.key}
            type="button"
            role="switch"
            aria-checked={layers[c.key]}
            className={styles.switch ?? ''}
            onClick={() => {
              toggle(c.key)
            }}
          >
            <span aria-hidden="true">{layers[c.key] ? '◉' : '○'}</span> {c.label}
          </button>
        ))}
      </div>
      <div className={styles.map ?? ''}>
        <ErrorBoundary label="Map">
          <Suspense fallback={<p className={styles.loading ?? ''}>Loading the map…</p>}>
            <WorldMap layers={layers} />
          </Suspense>
        </ErrorBoundary>
      </div>
    </div>
  )
}
