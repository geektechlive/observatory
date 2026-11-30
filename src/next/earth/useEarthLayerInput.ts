import { useMemo } from 'react'

import { useAurora } from '@/hooks/useAurora'
import { useEvents } from '@/hooks/useEvents'
import { useFireball } from '@/hooks/useFireball'
import { useFires } from '@/hooks/useFires'
import { useGdacs } from '@/hooks/useGdacs'
import { useIss } from '@/hooks/useIss'
import { useQuakes } from '@/hooks/useQuakes'
import { useSatellites } from '@/hooks/useSatellites'
import type { LayerInput } from '@/lib/globeLayers'
import { isPointGeometry } from '@/schemas/eonet'

import { fireballMarkers } from './fireballMarkers'

const NONE: readonly never[] = []

/** The layers a tab adds to the ones Earth always shows (quakes, fires, the ISS, satellites). */
export interface EarthLayerSwitches {
  /** Natural events and disaster alerts: the Hazards and weather tab. */
  hazards: boolean
  /** Fireballs, with the events and alerts (#286); the list itself is in Near Earth. */
  fireballs: boolean
  /** The aurora and its reach lines: the Aurora and Kp tab. */
  aurora: boolean
}

export function switchesFor(tab: string): EarthLayerSwitches {
  return { hazards: tab === 'hazards', fireballs: tab === 'hazards', aurora: tab === 'aurora' }
}

/**
 * Everything the Earth stop draws on the orrery's Earth, as the globe's own `LayerInput`, from
 * the same hooks and mappings the Earth console's globe uses (`useGlobeData`): quakes, fires, the
 * ISS and its trail and the tracked satellites always; events and GDACS alerts on the Hazards tab;
 * the aurora on the Aurora tab. Identities are stable between polls, so the layers rebuild only
 * when a feed does (#60).
 */
export function useEarthLayerInput(tab: string): LayerInput {
  const on = switchesFor(tab)
  const { position, trail } = useIss(true)
  const quakeData = useQuakes().data
  const firesData = useFires(true).data
  const satellites = useSatellites(true)
  const eventsData = useEvents().data
  const gdacsData = useGdacs(on.hazards).data
  const auroraData = useAurora(on.aurora).data
  const fireballData = useFireball(on.fireballs).data
  const fireballs = useMemo(() => fireballMarkers(fireballData), [fireballData])

  const quakes = useMemo(
    () =>
      (quakeData?.quakes ?? []).map((q) => ({
        lat: q.lat,
        lon: q.lon,
        mag: q.mag,
        place: q.place,
      })),
    [quakeData],
  )
  const events = useMemo(
    () =>
      (eventsData?.events ?? []).flatMap((ev) => {
        const geom = ev.geometry.find(isPointGeometry)
        if (!geom) return []
        return [
          {
            lat: geom.coordinates[1],
            lon: geom.coordinates[0],
            kind: ev.categories[0]?.id ?? 'other',
          },
        ]
      }),
    [eventsData],
  )
  const disasters = useMemo(
    () =>
      (gdacsData?.events ?? []).map((d) => ({
        lat: d.lat,
        lon: d.lon,
        type: d.type,
        alert: d.alert,
        name: d.name,
      })),
    [gdacsData],
  )

  const issLat = position?.lat
  const issLon = position?.lon
  const issAlt = position?.alt
  return useMemo(
    () => ({
      iss:
        issLat !== undefined && issLon !== undefined
          ? { lat: issLat, lon: issLon, alt: issAlt ?? 420 }
          : null,
      trail,
      events: on.hazards ? events : NONE,
      quakes,
      fires: firesData?.fires ?? NONE,
      fireballs: on.fireballs ? fireballs : NONE,
      launches: NONE,
      disasters: on.hazards ? disasters : NONE,
      satellites,
      aurora: on.aurora ? (auroraData?.points ?? NONE) : NONE,
      auroraReach: on.aurora ? auroraData?.reach : undefined,
      tracking: false,
    }),
    [
      issLat,
      issLon,
      issAlt,
      trail,
      quakes,
      firesData,
      satellites,
      events,
      disasters,
      auroraData,
      fireballs,
      on.hazards,
      on.fireballs,
      on.aurora,
    ],
  )
}
