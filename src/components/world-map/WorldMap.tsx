import 'maplibre-gl/dist/maplibre-gl.css'

import type { GeoJSONSource, MapMouseEvent } from 'maplibre-gl'
import * as maplibregl from 'maplibre-gl'
// v6 is ESM-only and resolves its worker at runtime from `import.meta.url`,
// a form no bundler can detect statically — so the worker asset is never
// emitted and every GeoJSON source silently fails to load. Let Vite bundle
// the worker (which pulls in maplibre-gl-shared.mjs) and hand MapLibre the
// real URL. See setWorkerUrl below.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef, useState } from 'react'

import { useAircraft } from '@/hooks/useAircraft'
import { useAirQuality } from '@/hooks/useAirQuality'
import { useBuoys } from '@/hooks/useBuoys'
import { useEvents } from '@/hooks/useEvents'
import { useFires } from '@/hooks/useFires'
import { useGdacs } from '@/hooks/useGdacs'
import { useIss } from '@/hooks/useIss'
import { useNow } from '@/hooks/useNow'
import { useNwsAlerts } from '@/hooks/useNwsAlerts'
import { useQuakes } from '@/hooks/useQuakes'
import { currentAircraft } from '@/lib/aircraftAge'
import { ISS_LABEL_FONT, warmBasemapPaint } from '@/lib/basemap'
import { gibsCreditSource, modisSource, nightLightsSource, precipitationSource } from '@/lib/gibs'
import {
  altitudeColor,
  aqiColor,
  EONET_KINDS,
  eonetKind,
  fireMapColor,
  gdacsColor,
  ISS_HEX,
  LANES,
  MUTED_HEX,
  nwsColor,
  quakeMapColor,
  sstColor,
  VOID_HEX,
} from '@/lib/palette'
import type { Aircraft } from '@/schemas/aircraft'
import type { AirStation } from '@/schemas/airQuality'
import type { Buoy } from '@/schemas/buoys'
import type { EonetEvent } from '@/schemas/eonet'
import { isPointGeometry } from '@/schemas/eonet'
import type { Fire } from '@/schemas/fires'
import type { GdacsEvent } from '@/schemas/gdacs'
import type { NwsFeature } from '@/schemas/nws'
import type { Quake } from '@/schemas/quakes'
import { type LayerKey, useUiStore } from '@/store/ui'

import { AircraftStatus } from './AircraftStatus'
import { MapLegend } from './MapLegend'
import styles from './world-map.module.css'

// EONET dots share the legend's lane colours and labels (palette.ts), so the two can't disagree.
const categoryColor = (categoryId: string): string => LANES[eonetKind(categoryId).lane].emit
const categoryLabel = (categoryId: string): string =>
  categoryId in EONET_KINDS ? eonetKind(categoryId).label : 'Event'

interface EventFeatureProperties {
  color: string
  title: string
  id: string
  categoryId: string
  sourceUrl: string
  eventDate: string
}

maplibregl.setWorkerUrl(maplibreWorkerUrl)

function eventsToGeoJson(
  events: EonetEvent[],
): GeoJSON.FeatureCollection<GeoJSON.Point, EventFeatureProperties> {
  const features: GeoJSON.Feature<GeoJSON.Point, EventFeatureProperties>[] = []

  for (const event of events) {
    for (const geom of event.geometry) {
      if (!isPointGeometry(geom)) continue
      const categoryId = event.categories[0]?.id ?? ''
      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: geom.coordinates },
        properties: {
          color: categoryColor(categoryId),
          title: event.title,
          id: event.id,
          categoryId,
          sourceUrl: event.sources[0]?.url ?? '',
          eventDate: geom.date,
        },
      })
    }
  }

  return { type: 'FeatureCollection', features }
}

function quakesToGeoJson(
  quakes: Quake[],
): GeoJSON.FeatureCollection<GeoJSON.Point, { color: string; radius: number; title: string }> {
  return {
    type: 'FeatureCollection',
    features: quakes.map((q) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [q.lon, q.lat] },
      properties: {
        color: quakeMapColor(q.mag),
        radius: Math.min(9, Math.max(2.5, 2 + (q.mag ?? 2.5) * 0.9)),
        title: `M${q.mag?.toFixed(1) ?? '?'}, ${q.place}`,
      },
    })),
  }
}

// How often the aircraft's age on the map is brought up to date.
const AIRCRAFT_AGE_TICK_MS = 30_000

// Gap between the credits corner and the legend above it (#384).
const CREDIT_GAP_PX = 10

// Credits that sources' terms ask for, shown by the attribution control while a layer of
// that source is visible (#179). OpenAQ: "Attribution to OpenAQ as the source data is also
// required" (docs.openaq.org/about/terms); adsb.lol publishes its data under ODbL.
const OPENAQ_CREDIT =
  'Air quality: <a href="https://openaq.org/" target="_blank" rel="noreferrer">OpenAQ</a> and its data providers'
const ADSB_CREDIT =
  'Aircraft: <a href="https://adsb.lol/" target="_blank" rel="noreferrer">adsb.lol</a> (ODbL)'

// NASA GIBS true-color tiles lag a few hours; use yesterday (UTC).
function gibsDate(): string {
  const d = new Date(Date.now() - 24 * 3600 * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
}

function gdacsToGeoJson(
  events: GdacsEvent[],
): GeoJSON.FeatureCollection<GeoJSON.Point, { color: string; title: string }> {
  return {
    type: 'FeatureCollection',
    features: events.map((e) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [e.lon, e.lat] },
      properties: {
        color: gdacsColor(e.alert),
        title: `${e.alert} · ${e.name}`,
      },
    })),
  }
}

function firesToGeoJson(
  fires: Fire[],
): GeoJSON.FeatureCollection<GeoJSON.Point, { color: string; radius: number }> {
  return {
    type: 'FeatureCollection',
    features: fires.map((f) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [f.lon, f.lat] },
      properties: { color: fireMapColor(), radius: Math.min(6, 2 + Math.sqrt(f.frp) * 0.25) },
    })),
  }
}

function airToGeoJson(
  stations: AirStation[],
): GeoJSON.FeatureCollection<GeoJSON.Point, { color: string }> {
  return {
    type: 'FeatureCollection',
    features: stations.map((s) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [s.lon, s.lat] },
      properties: { color: aqiColor(s.pm25) },
    })),
  }
}

function nwsToGeoJson(features: NwsFeature[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: features.map((f) => ({
      type: 'Feature',
      geometry: f.geometry as GeoJSON.Geometry,
      properties: { color: nwsColor(f.severity), event: f.event },
    })),
  }
}

function aircraftToGeoJson(
  list: Aircraft[],
): GeoJSON.FeatureCollection<GeoJSON.Point, { color: string }> {
  return {
    type: 'FeatureCollection',
    features: list.map((a) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [a.lon, a.lat] },
      properties: { color: altitudeColor(a.altM) },
    })),
  }
}

function buoysToGeoJson(list: Buoy[]): GeoJSON.FeatureCollection<GeoJSON.Point, { color: string }> {
  return {
    type: 'FeatureCollection',
    features: list.map((b) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [b.lon, b.lat] },
      properties: { color: sstColor(b.waterTemp) },
    })),
  }
}

interface WorldMapProps {
  /**
   * The layers to draw, in place of the saved ones. The Earth stop's Expand (#283) keeps its own
   * layer choices, so a visitor's toggles there never rewrite what the classic console saved.
   */
  layers?: Record<LayerKey, boolean> | undefined
}

export function WorldMap({ layers: given }: WorldMapProps = {}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const popupRef = useRef<maplibregl.Popup | null>(null)
  const clickPopupRef = useRef<maplibregl.Popup | null>(null)
  const [mapLoaded, setMapLoaded] = useState(false)

  const saved = useUiStore((s) => s.layers)
  const layers = given ?? saved
  const { data: events } = useEvents()
  const { position, trail } = useIss()
  const { data: quakeData } = useQuakes()
  const { data: gdacsData } = useGdacs(layers.disasters)
  const { data: firesData } = useFires(layers.fires)
  const { data: airData } = useAirQuality(layers.air)
  const { data: nwsData } = useNwsAlerts(layers.nws)
  const { data: aircraftData, isError: aircraftFailed } = useAircraft(layers.aircraft)
  const now = useNow(AIRCRAFT_AGE_TICK_MS).getTime()
  const planes = currentAircraft(aircraftData, now)
  const { data: buoysData } = useBuoys(layers.buoys)
  const eonetFailed = useUiStore((s) => s.sourceErrors['eonet'] === true)

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: 'https://basemaps.cartocdn.com/gl/dark-matter-nolabels-gl-style/style.json',
      center: [0, 20],
      zoom: 1.5,
      interactive: true,
      // MapLibre adds its own credits control unless told not to; ours below is the
      // only one (#94).
      attributionControl: false,
    })

    // Bottom-left, with the legend stacked above it (#384). Never compact: CARTO's credit must not be "hidden,
    // faded or behind a click", and MapLibre folds a compact control (or, left unset, any
    // control on a narrow map) behind a button after the first drag (#179).
    map.addControl(new maplibregl.AttributionControl({ compact: false }), 'bottom-left')

    mapRef.current = map

    const resizeObserver = new ResizeObserver(() => map.resize())
    resizeObserver.observe(containerRef.current)

    // The legend stacks above the credits, whose height changes as a layer adds its credit
    // and as the corner's width changes (#384): hand it the measured clearance.
    const wrap = containerRef.current.parentElement
    const corner = containerRef.current.querySelector('.maplibregl-ctrl-bottom-left')
    const creditObserver = new ResizeObserver(() => {
      if (!wrap || !corner) return
      const clearance = Math.max(corner.getBoundingClientRect().height + CREDIT_GAP_PX, 44)
      wrap.style.setProperty('--map-credit-clearance', `${String(Math.ceil(clearance))}px`)
    })
    if (corner) creditObserver.observe(corner)

    map.on('load', () => {
      // CARTO is a vector style: repaint its own layers warm instead of filtering the
      // whole container (which also tinted every data layer). Runs before our layers exist.
      for (const layer of map.getStyle().layers) {
        for (const { property, value } of warmBasemapPaint(layer)) {
          map.setPaintProperty(layer.id, property, value)
        }
      }

      // NASA GIBS MODIS true-color imagery (bottom layer, hidden until toggled).
      map.addSource('gibs-truecolor', modisSource(gibsDate()))
      map.addLayer({
        id: 'gibs-layer',
        type: 'raster',
        source: 'gibs-truecolor',
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0.85 },
      })

      // GIBS night lights and precipitation (#211), above the imagery and under every marker.
      // Neither is graded: ROCI v2 never grades emissive matter (city lights) or data (IMERG's
      // colour scale), so both keep GIBS's colours. Black Marble is opaque, IMERG's dry areas
      // are transparent; opacity is the only paint applied.
      map.addSource('gibs-night-lights', nightLightsSource())
      map.addLayer({
        id: 'gibs-night-lights-layer',
        type: 'raster',
        source: 'gibs-night-lights',
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0.9 },
      })
      map.addSource('gibs-precipitation', precipitationSource())
      map.addLayer({
        id: 'gibs-precipitation-layer',
        type: 'raster',
        source: 'gibs-precipitation',
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0.7 },
      })
      // GIBS's acknowledgment, shown once while any GIBS layer is on: MapLibre lists a
      // source's credit while one of its layers is visible, and this layer draws nothing.
      map.addSource('gibs-credit', gibsCreditSource())
      map.addLayer({
        id: 'gibs-credit-anchor',
        type: 'circle',
        source: 'gibs-credit',
        layout: { visibility: 'none' },
      })

      map.addSource('iss-trail', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: [] },
          properties: {},
        },
      })
      map.addLayer({
        id: 'iss-trail-line',
        type: 'line',
        source: 'iss-trail',
        paint: {
          'line-color': ISS_HEX,
          'line-width': 1.5,
          'line-opacity': 0.35,
          'line-dasharray': [3, 3],
        },
      })

      // NWS alert polygons (bottom of the marker stack, hidden until toggled).
      map.addSource('nws', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'nws-fill',
        type: 'fill',
        source: 'nws',
        layout: { visibility: 'none' },
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.22 },
      })
      map.addLayer({
        id: 'nws-outline',
        type: 'line',
        source: 'nws',
        layout: { visibility: 'none' },
        paint: { 'line-color': ['get', 'color'], 'line-width': 1, 'line-opacity': 0.7 },
      })

      map.addSource('buoys', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'buoy-dots',
        type: 'circle',
        source: 'buoys',
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': 3,
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.8,
          'circle-stroke-width': 0.5,
          'circle-stroke-color': VOID_HEX,
        },
      })

      map.addSource('aircraft', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        attribution: ADSB_CREDIT,
      })
      map.addLayer({
        id: 'aircraft-dots',
        type: 'circle',
        source: 'aircraft',
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 3, 5, 4.5, 9, 7],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.95,
          'circle-stroke-width': 1,
          'circle-stroke-color': VOID_HEX,
        },
      })

      map.addSource('air-quality', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        attribution: OPENAQ_CREDIT,
      })
      map.addLayer({
        id: 'air-dots',
        type: 'circle',
        source: 'air-quality',
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': 4,
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.55,
          'circle-blur': 0.5,
        },
      })

      map.addSource('fires', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'fire-dots',
        type: 'circle',
        source: 'fires',
        paint: {
          'circle-radius': ['get', 'radius'],
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.85,
          'circle-blur': 0.3,
        },
      })

      map.addSource('quakes', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'quake-rings',
        type: 'circle',
        source: 'quakes',
        paint: {
          'circle-radius': ['get', 'radius'],
          'circle-opacity': 0,
          'circle-stroke-width': 1.1,
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-opacity': 0.85,
        },
      })

      map.addSource('eonet-events', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'eonet-halos',
        type: 'circle',
        source: 'eonet-events',
        paint: {
          'circle-radius': 12,
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.15,
          'circle-blur': 0.6,
        },
      })
      map.addLayer({
        id: 'eonet-dots',
        type: 'circle',
        source: 'eonet-events',
        paint: {
          'circle-radius': 5,
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.9,
          'circle-stroke-width': 1,
          'circle-stroke-color': VOID_HEX,
        },
      })

      map.addSource('gdacs', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'gdacs-alerts',
        type: 'circle',
        source: 'gdacs',
        paint: {
          'circle-radius': 6,
          'circle-color': ['get', 'color'],
          'circle-opacity': 0.85,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': VOID_HEX,
        },
      })

      map.addSource('iss-position', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      })
      map.addLayer({
        id: 'iss-halo',
        type: 'circle',
        source: 'iss-position',
        paint: {
          'circle-radius': 16,
          'circle-color': ISS_HEX,
          'circle-opacity': 0.12,
          'circle-stroke-width': 1,
          'circle-stroke-color': ISS_HEX,
          'circle-stroke-opacity': 0.3,
        },
      })
      map.addLayer({
        id: 'iss-dot',
        type: 'circle',
        source: 'iss-position',
        paint: {
          'circle-radius': 5,
          'circle-color': ISS_HEX,
          'circle-stroke-width': 2,
          'circle-stroke-color': VOID_HEX,
        },
      })
      map.addLayer({
        id: 'iss-label',
        type: 'symbol',
        source: 'iss-position',
        layout: {
          'text-field': 'ISS',
          'text-size': 11,
          'text-offset': [0, -1.6],
          'text-anchor': 'bottom',
          'text-font': ISS_LABEL_FONT,
        },
        paint: {
          'text-color': ISS_HEX,
          'text-halo-color': VOID_HEX,
          'text-halo-width': 1.5,
        },
      })

      map.on(
        'click',
        'eonet-dots',
        (e: MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
          const feature = e.features?.[0]
          if (!feature) return
          const geom = feature.geometry as GeoJSON.Point
          const coords = geom.coordinates as [number, number]
          const title = (feature.properties['title'] as string | undefined) ?? ''
          const catId = (feature.properties['categoryId'] as string | undefined) ?? ''
          const color = (feature.properties['color'] as string | undefined) ?? MUTED_HEX
          const sourceUrl = (feature.properties['sourceUrl'] as string | undefined) ?? ''
          const eventDate = (feature.properties['eventDate'] as string | undefined) ?? ''

          if (popupRef.current) {
            popupRef.current.remove()
            popupRef.current = null
          }

          const inner = document.createElement('div')
          inner.className = 'eonet-popup-inner'

          const labelEl = document.createElement('div')
          labelEl.className = 'eonet-popup-label'
          const swatchEl = document.createElement('span')
          swatchEl.className = 'eonet-popup-swatch'
          swatchEl.style.background = color
          labelEl.append(swatchEl, categoryLabel(catId))
          inner.appendChild(labelEl)

          const titleEl = document.createElement('div')
          titleEl.className = 'eonet-popup-title'
          titleEl.textContent = title
          inner.appendChild(titleEl)

          if (eventDate) {
            const dateEl = document.createElement('div')
            dateEl.className = 'eonet-popup-date'
            dateEl.textContent = new Date(eventDate).toLocaleDateString()
            inner.appendChild(dateEl)
          }

          if (sourceUrl && sourceUrl.startsWith('https://')) {
            const linkEl = document.createElement('a')
            linkEl.className = 'eonet-popup-link'
            linkEl.href = sourceUrl
            linkEl.target = '_blank'
            linkEl.rel = 'noopener noreferrer'
            linkEl.textContent = 'View source →'
            inner.appendChild(linkEl)
          }

          if (clickPopupRef.current) clickPopupRef.current.remove()

          clickPopupRef.current = new maplibregl.Popup({
            closeButton: true,
            closeOnClick: true,
            offset: 10,
            className: 'eonet-popup',
          })
            .setLngLat(coords)
            .setDOMContent(inner)
            .addTo(map)

          const clickPopupEl = clickPopupRef.current.getElement()
          const mapWrap = containerRef.current?.parentElement
          if (mapWrap) mapWrap.appendChild(clickPopupEl)
        },
      )

      // Hover popup
      map.on(
        'mouseenter',
        'eonet-dots',
        (e: MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
          map.getCanvas().style.cursor = 'pointer'
          const feature = e.features?.[0]
          if (!feature) return
          const geom = feature.geometry as GeoJSON.Point
          const coords = geom.coordinates as [number, number]
          const title = (feature.properties['title'] as string | undefined) ?? ''
          const catId = (feature.properties['categoryId'] as string | undefined) ?? ''
          const color = (feature.properties['color'] as string | undefined) ?? MUTED_HEX

          const inner = document.createElement('div')
          inner.className = 'eonet-popup-inner'

          const labelEl = document.createElement('div')
          labelEl.className = 'eonet-popup-label'
          const swatchEl = document.createElement('span')
          swatchEl.className = 'eonet-popup-swatch'
          swatchEl.style.background = color
          labelEl.append(swatchEl, categoryLabel(catId))
          inner.appendChild(labelEl)

          const titleEl = document.createElement('div')
          titleEl.className = 'eonet-popup-title'
          titleEl.textContent = title
          inner.appendChild(titleEl)

          if (popupRef.current) popupRef.current.remove()

          popupRef.current = new maplibregl.Popup({
            closeButton: false,
            closeOnClick: false,
            offset: 10,
            className: 'eonet-popup',
          })
            .setLngLat(coords)
            .setDOMContent(inner)
            .addTo(map)

          // Move popup element to mapWrap so it isn't clipped by the container's overflow:hidden
          const popupEl = popupRef.current.getElement()
          const mapWrap = containerRef.current?.parentElement
          if (mapWrap) mapWrap.appendChild(popupEl)
        },
      )

      map.on('mouseleave', 'eonet-dots', () => {
        map.getCanvas().style.cursor = ''
        if (popupRef.current) {
          popupRef.current.remove()
          popupRef.current = null
        }
      })

      setMapLoaded(true)
    })

    return () => {
      resizeObserver.disconnect()
      creditObserver.disconnect()
      popupRef.current?.remove()
      clickPopupRef.current?.remove()
      map.remove()
      mapRef.current = null
      setMapLoaded(false)
    }
  }, [])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('eonet-events')
    if (!src) return
    const data = eventsToGeoJson(events?.events ?? [])
    void src.setData(data)
  }, [mapLoaded, events])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('quakes')
    if (!src) return
    void src.setData(quakesToGeoJson(quakeData?.quakes ?? []))
  }, [mapLoaded, quakeData])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('gdacs')
    if (!src) return
    void src.setData(gdacsToGeoJson(gdacsData?.events ?? []))
  }, [mapLoaded, gdacsData])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('fires')
    if (!src) return
    void src.setData(firesToGeoJson(firesData?.fires ?? []))
  }, [mapLoaded, firesData])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('air-quality')
    if (src) void src.setData(airToGeoJson(airData?.stations ?? []))
  }, [mapLoaded, airData])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('nws')
    if (src) void src.setData(nwsToGeoJson(nwsData?.features ?? []))
  }, [mapLoaded, nwsData])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('aircraft')
    if (src) void src.setData(aircraftToGeoJson(planes))
  }, [mapLoaded, planes])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('buoys')
    if (src) void src.setData(buoysToGeoJson(buoysData?.buoys ?? []))
  }, [mapLoaded, buoysData])

  // Layer visibility driven by the shared LayerControl (store).
  useEffect(() => {
    const map = mapRef.current
    if (!mapLoaded || !map) return
    const vis: [string, boolean][] = [
      ['gibs-layer', layers.gibs],
      ['gibs-night-lights-layer', layers.nightLights],
      ['gibs-precipitation-layer', layers.precipitation],
      ['gibs-credit-anchor', layers.gibs || layers.nightLights || layers.precipitation],
      ['air-dots', layers.air],
      ['nws-fill', layers.nws],
      ['nws-outline', layers.nws],
      ['aircraft-dots', layers.aircraft],
      ['buoy-dots', layers.buoys],
      ['eonet-halos', layers.events],
      ['eonet-dots', layers.events],
      ['quake-rings', layers.quakes],
      ['fire-dots', layers.fires],
      ['gdacs-alerts', layers.disasters],
      ['iss-trail-line', layers.iss],
      ['iss-halo', layers.iss],
      ['iss-dot', layers.iss],
      ['iss-label', layers.iss],
    ]
    for (const [id, on] of vis) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
    }
  }, [mapLoaded, layers])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('iss-trail')
    if (!src) return
    void src.setData({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: trail },
      properties: {},
    })
  }, [mapLoaded, trail])

  useEffect(() => {
    if (!mapLoaded || !mapRef.current) return
    const src = mapRef.current.getSource<GeoJSONSource>('iss-position')
    if (!src) return
    void src.setData({
      type: 'FeatureCollection',
      features: position
        ? [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [position.lon, position.lat] },
              properties: {},
            },
          ]
        : [],
    })
  }, [mapLoaded, position])

  const selectedEventId = useUiStore((s) => s.selectedEventId)
  useEffect(() => {
    if (!mapLoaded || !mapRef.current || !selectedEventId) return
    if (!selectedEventId.startsWith('eonet-')) return
    const rawId = selectedEventId.slice('eonet-'.length)
    const event = events?.events.find((e) => e.id === rawId)
    if (!event) return
    const geom = event.geometry.find(isPointGeometry)
    if (!geom) return
    mapRef.current.flyTo({ center: geom.coordinates, zoom: 3, duration: 1000 })
  }, [mapLoaded, selectedEventId, events])

  return (
    <div className={styles.mapWrap ?? ''}>
      <div ref={containerRef} className={styles.container ?? ''} />
      <MapLegend events={events?.events ?? []} issVisible={position !== null} />
      {layers.aircraft && <AircraftStatus data={aircraftData} failed={aircraftFailed} now={now} />}
      {eonetFailed && (
        <div className={styles.eonetBadge ?? ''} role="status" aria-live="polite">
          EONET unavailable
        </div>
      )}
    </div>
  )
}
