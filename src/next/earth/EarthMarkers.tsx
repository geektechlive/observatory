import { useEffect, useRef, useState } from 'react'

import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'

import styles from './earth.module.css'
import { EarthMarkerLayer, type Focusable, type Placed } from './earthMarkerLayer'
import { settleTabStop, stepKey } from './rovingMarkers'
import { useEarthLayerInput } from './useEarthLayerInput'

interface EarthMarkersProps {
  renderer: OrreryRenderer
  /** The Earth stop's open tab: Hazards and Aurora add layers. */
  tab: string
}

/**
 * The Earth stop's markers and the focusable list over them (#283, ADR 0040 option B). Loaded as
 * its own chunk when the visitor flies to Earth, so the globe's marker builder (and the data hooks
 * behind it) cost nothing until then. The markers are drawn on the orrery's own Earth by
 * `EarthMarkerLayer`; this is its React shell and the overlay.
 *
 * The overlay is real focusable elements, as the globe's was (#48): a canvas has no DOM for
 * assistive technology. Their positions are written from the renderer's frame through refs,
 * never through state per frame. A marker behind Earth is hidden, unless it has focus. The list is
 * one tab stop (a roving tabindex, `rovingMarkers.ts`): Tab enters it once and leaves it; the
 * arrows, Home and End move between the markers. They are ordered by what matters: the ISS and
 * satellites, then alerts and events, then quakes strongest first (`focusablesOf`).
 */
export function EarthMarkers({ renderer, tab }: EarthMarkersProps) {
  const input = useEarthLayerInput(tab)
  const layer = useRef<EarthMarkerLayer | null>(null)
  const [items, setItems] = useState<readonly Focusable[]>([])
  const nodes = useRef(new Map<string, HTMLDivElement>())
  const focused = useRef<string | null>(null)
  const active = useRef<string | null>(null)
  const order = useRef<readonly string[]>([])
  const [tip, setTip] = useState<{ label: string; x: number; y: number } | null>(null)

  useEffect(() => {
    order.current = items.map((i) => i.key)
  }, [items])

  const latest = useRef(input)
  useEffect(() => {
    latest.current = input
    layer.current?.update(input)
  }, [input])

  useEffect(() => {
    let made: EarthMarkerLayer | null = null
    let cancelled = false
    // The globe's chunk, which holds the marker builder: the same file the classic Earth console
    // loads, so the classic site fetches nothing it did not.
    import('@/components/globe/three/GlobeRenderer')
      .then(({ GlobeLayerObjects, OVERLAY_LAYER }) => {
        if (cancelled) return
        made = new EarthMarkerLayer(
          renderer,
          new GlobeLayerObjects({ bloom: false }),
          OVERLAY_LAYER,
          {
            items: setItems,
            placed: (placed: readonly Placed[]) => {
              for (const p of placed) {
                const node = nodes.current.get(p.key)
                if (!node) continue
                node.style.left = `${String(Math.round(p.x))}px`
                node.style.top = `${String(Math.round(p.y))}px`
                node.hidden = !p.visible && focused.current !== p.key
              }
              active.current = settleTabStop(
                nodes.current,
                order.current,
                active.current,
                focused.current,
              )
            },
          },
        )
        layer.current = made
        made.update(latest.current)
      })
      .catch((error: unknown) => {
        console.error('Earth markers failed to load:', error)
      })
    return () => {
      cancelled = true
      layer.current = null
      made?.dispose()
    }
  }, [renderer])

  return (
    <div className={styles.markers ?? ''} data-earth-markers="">
      {/* The keys bubble up from the list's own focusable markers: the list is the roving group. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        role="list"
        aria-label="Earthquakes, events, fireballs and satellites on Earth. Arrow keys move between them."
        onKeyDown={(e) => {
          if (e.altKey || e.ctrlKey || e.metaKey) return
          const from = e.target instanceof HTMLElement ? e.target.dataset['marker'] : undefined
          if (from === undefined) return
          const to = stepKey(nodes.current, order.current, from, e.key)
          if (to === null) return
          e.preventDefault()
          active.current = to
          nodes.current.get(to)?.focus()
        }}
      >
        {items.map((item) => (
          <div
            key={item.key}
            ref={(node) => {
              if (node) nodes.current.set(item.key, node)
              else nodes.current.delete(item.key)
            }}
            role="listitem"
            // Focusable readouts, not controls: there is no action, so not a button. Their tabindex
            // is the list's roving tab stop, written from the frame (`settleTabStop`), not here.
            aria-label={item.label}
            data-marker={item.key}
            hidden
            className={styles.marker ?? ''}
            onFocus={(e) => {
              focused.current = item.key
              active.current = item.key
              setTip({
                label: item.label,
                x: e.currentTarget.offsetLeft + 14,
                y: e.currentTarget.offsetTop - 34,
              })
            }}
            onBlur={() => {
              focused.current = null
              setTip(null)
            }}
          />
        ))}
      </div>
      {tip && (
        <div
          className={styles.markerTip ?? ''}
          role="presentation"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.label}
        </div>
      )}
    </div>
  )
}
