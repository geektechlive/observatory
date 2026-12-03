/**
 * What may glow (#50, spec section 5): the ISS, aurora, city lights and active hazards.
 * Copper never glows, and neither do glyphs or nameplates: bloom would smear their
 * void halo (Codex finding 13) and the 11px names. High tier marks a small emissive
 * core per hazard on the bloom layer; low tier draws an additive sprite instead.
 */
import {
  AdditiveBlending,
  Layers,
  Mesh,
  type Object3D,
  Points,
  type ShaderMaterial,
  Sprite,
} from 'three'
import { describe, expect, it } from 'vitest'

import { BLOOM_LAYER, GlobeLayerObjects, OVERLAY_LAYER } from '@/components/globe/three/layers'
import { planLayers } from '@/lib/globeLayers'

const EMPTY = {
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

const PLAN = planLayers({
  ...EMPTY,
  iss: { lat: 0, lon: 0, alt: 420 },
  events: [{ lat: 10, lon: 20, kind: 'wildfires' }],
  disasters: [
    { lat: 1, lon: 1, type: 'FL', alert: 'Green', name: 'quiet' },
    { lat: 2, lon: 2, type: 'TC', alert: 'Red', name: 'storm' },
  ],
  quakes: [{ lat: 30, lon: 40, mag: 6.2, place: 'x' }],
  launches: [{ lat: 28, lon: -80, name: 'pad' }],
  satellites: [{ name: 'Hubble', lat: 5, lon: 5, alt: 540 }],
  aurora: [
    [0, 70, 20],
    [1, 70, 12],
  ],
})

const bloomOnly = new Layers()
bloomOnly.set(BLOOM_LAYER)
const overlayOnly = new Layers()
overlayOnly.set(OVERLAY_LAYER)
const mainOnly = new Layers()

function build(bloom: boolean): GlobeLayerObjects {
  const objects = new GlobeLayerObjects({ bloom })
  objects.buildStatic(PLAN)
  objects.updateIss(PLAN)
  return objects
}

function all(objects: GlobeLayerObjects): Object3D[] {
  const out: Object3D[] = []
  objects.group.traverse((o) => out.push(o))
  return out
}

const drawsIn = (o: Object3D, layers: Layers) => o.layers.test(layers)

describe('GlobeLayerObjects bloom set, high tier', () => {
  const objects = build(true)
  const inBloom = all(objects).filter(
    (o) =>
      (o instanceof Mesh || o instanceof Sprite || o instanceof Points) && drawsIn(o, bloomOnly),
  )

  it('never puts a sprite (glyph, nameplate or name glow) on the bloom layer', () => {
    expect(inBloom.filter((o) => o instanceof Sprite)).toEqual([])
  })

  it('draws glyphs and nameplates only in the overlay pass, after the glow is added', () => {
    // The bloom add lands on every pixel under a halo; a glyph drawn before it washed
    // out (the white "S" event letters vanished on an M5 Pro, 2026-10-23).
    const overlay = all(objects).filter(
      (o): o is Sprite => o instanceof Sprite && drawsIn(o, overlayOnly),
    )
    // 5 markers (event, 2 GDACS, launch pad, Hubble plate) + the ISS name.
    expect(overlay).toHaveLength(6)
    for (const s of overlay) {
      expect(drawsIn(s, mainOnly)).toBe(false)
      expect(drawsIn(s, bloomOnly)).toBe(false)
      expect(s.material.blending).not.toBe(AdditiveBlending)
    }
  })

  it('blooms one emissive core per active hazard, drawn only in the bloom pass', () => {
    const cores = objects.debugHazardCores()
    // Event + red GDACS + M6.2 quake; the green alert and the launch pad do not glow.
    expect(cores).toHaveLength(3)
    for (const core of cores) {
      expect(drawsIn(core, bloomOnly)).toBe(true)
      expect(drawsIn(core, mainOnly)).toBe(false)
    }
  })

  it('blooms the ISS core but not its name or its sprite glow', () => {
    const iss = objects.debugIss()
    expect(iss?.core && drawsIn(iss.core, bloomOnly)).toBe(true)
    expect(iss?.core && drawsIn(iss.core, mainOnly)).toBe(true)
    for (const s of iss?.sprites ?? []) expect(drawsIn(s, bloomOnly)).toBe(false)
  })

  it('draws the aurora field in both passes, as one shell mesh, not a point cloud', () => {
    const field = objects.debugAuroraField()
    expect(field).toBeInstanceOf(Mesh)
    expect(field && drawsIn(field, mainOnly)).toBe(true)
    expect(field && drawsIn(field, bloomOnly)).toBe(true)
    expect(all(objects).filter((o) => o instanceof Points)).toEqual([])
  })

  it('adds no hazard glow sprites: bloom replaces them', () => {
    expect(objects.debugHazardSprites()).toEqual([])
  })
})

describe('GlobeLayerObjects bloom set, low tier (sprites, owner default for phones)', () => {
  const objects = build(false)

  it('draws an additive glow sprite at each active hazard instead of a core', () => {
    expect(objects.debugHazardCores()).toEqual([])
    const sprites = objects.debugHazardSprites()
    expect(sprites).toHaveLength(3)
    for (const s of sprites) {
      expect(s.material.blending).toBe(AdditiveBlending)
      expect(drawsIn(s, mainOnly)).toBe(true)
    }
  })
})

describe('GlobeLayerObjects aurora time (#70)', () => {
  it('reads the clock it was given: one clock, no copy to drift', () => {
    const clock = { value: 0 }
    const objects = new GlobeLayerObjects({ bloom: false, auroraTime: clock })
    objects.buildStatic(PLAN)
    clock.value = 12.5
    const material = objects.debugAuroraField()?.material as ShaderMaterial
    expect(material.uniforms['time']).toBe(clock)
    expect(objects).not.toHaveProperty('setTime')
  })
})

describe('GlobeLayerObjects aurora reach (#77)', () => {
  const line = (lat: number): [number, number][] =>
    Array.from({ length: 30 }, (_, i): [number, number] => [-120 + i, lat])
  const reachPlan = planLayers({
    ...EMPTY,
    auroraReach: { likely: { n: line(55), s: [] }, possible: { n: line(50), s: [] } },
  })

  it('draws one line per reach run, in the main pass only: amber data never glows', () => {
    const objects = new GlobeLayerObjects({ bloom: true })
    objects.buildStatic(reachPlan)
    const lines = objects.debugReachLines()
    expect(lines).toHaveLength(2)
    for (const l of lines) {
      expect(drawsIn(l, mainOnly)).toBe(true)
      expect(drawsIn(l, bloomOnly)).toBe(false)
      // 30 points make 29 segments.
      expect(l.geometry.getAttribute('instanceStart').count).toBe(29)
    }
  })

  it('draws real pixel widths: 1 px WebGL lines vanished on the dark limb (M5 Pro, 2026-10-27)', () => {
    const objects = new GlobeLayerObjects({ bloom: true })
    objects.setResolution(460)
    objects.buildStatic(reachPlan)
    const [likely, possible] = objects.debugReachLines()
    expect(likely?.material.linewidth).toBe(2)
    expect(possible?.material.linewidth).toBe(1)
    expect(likely?.material.resolution.x).toBe(460)
    objects.setResolution(680)
    expect(likely?.material.resolution.toArray()).toEqual([680, 680])
  })

  it('drops the lines when the reach goes away', () => {
    const objects = new GlobeLayerObjects({ bloom: true })
    objects.buildStatic(reachPlan)
    objects.buildStatic(planLayers(EMPTY))
    expect(objects.debugReachLines()).toEqual([])
  })
})
