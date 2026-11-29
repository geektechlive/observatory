/**
 * The Earth stop's markers on the orrery's own Earth (#283, ADR 0040 option B): the layer
 * parents the globe's objects to the skin, keeps them current, hides what is behind Earth and
 * reports where each focusable marker is, from the renderer's frame hook only.
 */
import { Mesh, PerspectiveCamera, SphereGeometry } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { GlobeLayerObjects, OVERLAY_LAYER } from '@/components/globe/three/layers'
import type { EarthFrame, EarthHook } from '@/components/orrery/three/earthHook'
import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import { vec3ToLatLon } from '@/lib/globe3d'
import type { LayerInput } from '@/lib/globeLayers'
import { planLayers } from '@/lib/globeLayers'
import { onEarthFacing } from '@/next/earth/earthFacing'
import {
  EarthMarkerLayer,
  facingLon,
  focusablesOf,
  type Placed,
} from '@/next/earth/earthMarkerLayer'

const EMPTY: LayerInput = {
  iss: null,
  trail: [],
  events: [],
  quakes: [],
  fires: [],
  fireballs: [],
  launches: [],
  disasters: [],
  satellites: [],
  aurora: [],
  tracking: false,
}

const QUAKES = [
  { lat: 0, lon: -90, mag: 6.1, place: 'Front of Earth' },
  { lat: 0, lon: 90, mag: 4.8, place: 'Back of Earth' },
]

describe('focusablesOf', () => {
  it('lists the ISS, satellites, alerts, events, then quakes strongest first, each with a label', () => {
    const plan = planLayers({
      ...EMPTY,
      quakes: QUAKES,
      events: [{ lat: 10, lon: 20, kind: 'wildfires' }],
      disasters: [{ lat: 1, lon: 2, type: 'TC', alert: 'Red', name: 'Storm' }],
      satellites: [{ name: 'Hubble', lat: 0, lon: 0, alt: 540 }],
      iss: { lat: 5, lon: 6, alt: 420 },
    })
    const list = focusablesOf(plan)
    expect(list.map((f) => f.key)).toEqual([
      'iss',
      'satellites:0',
      'disasters:0',
      'events:0',
      'quake:0',
      'quake:1',
    ])
    expect(list[0]?.label).toBe('International Space Station')
    expect(list.at(-2)?.label).toBe('Earthquake M6.1, Front of Earth')
  })

  it('orders quakes by strength, whatever order the feed gave them, and keeps their keys', () => {
    const plan = planLayers({
      ...EMPTY,
      quakes: [
        { lat: 0, lon: 0, mag: 4.6, place: 'Small' },
        { lat: 0, lon: 10, mag: 7.2, place: 'Big' },
        { lat: 0, lon: 20, mag: 5.5, place: 'Middle' },
      ],
    })
    expect(focusablesOf(plan).map((f) => f.key)).toEqual(['quake:1', 'quake:2', 'quake:0'])
  })

  it('does not list fires: hundreds of tab stops are not access', () => {
    const plan = planLayers({ ...EMPTY, fires: [{ lat: 1, lon: 1, frp: 10 }] })
    expect(focusablesOf(plan)).toEqual([])
  })

  it('puts a quake at the tip of its spike, above the surface', () => {
    const [q] = focusablesOf(planLayers({ ...EMPTY, quakes: QUAKES.slice(0, 1) }))
    const r = Math.hypot(...(q?.local ?? [0, 0, 0]))
    expect(r).toBeGreaterThan(1)
  })
})

/** A renderer that only records its hook, and a frame the test fires by hand. */
function harness() {
  let hook: EarthHook | null = null
  const renderer = {
    setEarthHook: vi.fn((h: EarthHook | null) => {
      hook = h
    }),
    invalidate: vi.fn(),
  }
  const camera = new PerspectiveCamera(30, 1, 0.1, 100)
  camera.position.set(0, 0, 4)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld(true)
  camera.updateProjectionMatrix()
  const skin = new Mesh(new SphereGeometry(1, 8, 8))
  const items: (readonly unknown[])[] = []
  const placed: Placed[][] = []
  const layer = new EarthMarkerLayer(
    renderer as unknown as OrreryRenderer,
    new GlobeLayerObjects({ bloom: false }),
    OVERLAY_LAYER,
    {
      items: (list) => items.push(list),
      placed: (p) => placed.push(p.map((s) => ({ ...s }))),
    },
  )
  const frame = (over: Partial<EarthFrame> = {}) => {
    skin.updateMatrixWorld(true)
    hook?.({ skin, camera, pixelScale: 400, width: 800, height: 800, ...over })
  }
  return { renderer, layer, skin, camera, items, placed, frame, hook: () => hook }
}

describe('facingLon', () => {
  it('agrees with the globe\u2019s own inverse of latLonToVec3', () => {
    for (const v of [
      [0, 0, 4],
      [3, 1, -2],
      [-1, 2, -0.5],
      [0.3, -0.2, 0.9],
    ] as const) {
      expect(facingLon(v)).toBeCloseTo(vec3ToLatLon([...v]).lon, 9)
    }
  })
})

describe('EarthMarkerLayer', () => {
  it('asks the renderer for its frame hook, never for a frame of its own', () => {
    const h = harness()
    expect(h.renderer.setEarthHook).toHaveBeenCalledTimes(1)
    expect(h.hook()).not.toBeNull()
    h.layer.update({ ...EMPTY, quakes: QUAKES })
    // Nothing to attach to until Earth is skinned: no work, no invalidate.
    expect(h.renderer.invalidate).not.toHaveBeenCalled()
  })

  it('parents the markers to Earth on the first frame, and applies what was waiting', () => {
    const h = harness()
    h.layer.update({ ...EMPTY, quakes: QUAKES })
    expect(h.skin.children).toHaveLength(0)
    h.frame()
    expect(h.skin.children).toHaveLength(1)
    expect(h.items.at(-1)?.length).toBe(2)
    expect(h.renderer.invalidate).toHaveBeenCalled()
  })

  it("sees the markers' layer through the orrery camera", () => {
    const h = harness()
    h.layer.update(EMPTY)
    h.frame()
    // Layer 2 is the globe's overlay layer: sprites would not draw without it.
    expect(h.camera.layers.isEnabled(2)).toBe(true)
  })

  it('places the near quake on the page and marks the far one hidden', () => {
    const h = harness()
    h.layer.update({ ...EMPTY, quakes: QUAKES })
    h.frame()
    const last = h.placed.at(-1) ?? []
    const [near, far] = last
    expect(near?.visible).toBe(true)
    // The camera is on +Z, 90 degrees west is +Z: the near quake sits at the middle of the canvas.
    expect(near?.x).toBeCloseTo(400, 0)
    expect(near?.y).toBeCloseTo(400, 0)
    expect(far?.visible).toBe(false)
  })

  it('hides everything while Earth is still a flat dot', () => {
    const h = harness()
    h.layer.update({ ...EMPTY, quakes: QUAKES })
    h.frame()
    h.skin.visible = false
    h.frame()
    expect((h.placed.at(-1) ?? []).every((p) => !p.visible)).toBe(true)
  })

  it('reports the longitude Earth faces', () => {
    const h = harness()
    const heard: number[] = []
    const off = onEarthFacing((lon) => heard.push(lon))
    h.layer.update(EMPTY)
    h.frame()
    off()
    // The camera is on +Z, which is 90 degrees west.
    expect(heard.at(-1)).toBeCloseTo(-90, 0)
  })

  it("rebuilds only what a feed changed: an ISS tick alone keeps the quakes' objects", () => {
    const h = harness()
    const base = { ...EMPTY, quakes: QUAKES }
    h.layer.update({ ...base, iss: { lat: 0, lon: 0, alt: 420 } })
    h.frame()
    const objects = h.skin.children[0]?.children[0]?.children.length
    h.layer.update({ ...base, iss: { lat: 1, lon: 1, alt: 420 } })
    expect(h.skin.children[0]?.children[0]?.children.length).toBe(objects)
    // The list the page renders is the same one, so React is not asked to re-render it.
    expect(h.items).toHaveLength(1)
  })

  it('lets go of the hook, the objects and the skin on dispose', () => {
    const h = harness()
    h.layer.update({ ...EMPTY, quakes: QUAKES })
    h.frame()
    expect(h.camera.layers.isEnabled(2)).toBe(true)
    h.layer.dispose()
    expect(h.renderer.setEarthHook).toHaveBeenLastCalledWith(null)
    expect(h.skin.children).toHaveLength(0)
    // The camera layer the layer enabled is off again.
    expect(h.camera.layers.isEnabled(2)).toBe(false)
    // A late update or frame does nothing.
    h.layer.update({ ...EMPTY, quakes: QUAKES })
    h.frame()
    expect(h.skin.children).toHaveLength(0)
  })

  it('moves the markers to a rebuilt skin and leaves nothing on the old one', () => {
    const h = harness()
    h.layer.update({ ...EMPTY, quakes: QUAKES })
    h.frame()
    expect(h.skin.children).toHaveLength(1)
    const rebuilt = new Mesh(new SphereGeometry(1, 8, 8))
    h.frame({ skin: rebuilt })
    expect(h.skin.children).toHaveLength(0)
    expect(rebuilt.children).toHaveLength(1)
  })
})
