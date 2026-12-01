/**
 * A1 orbit lines (#278, ADR 0040): the line style option defaults to classic; the A1 path
 * builds fat lines (Line2) inside each layer, with the width, blending, brighten timing
 * and own-orbit clearance the spec asks for. Classic layers still build their 1 px lines.
 */
import {
  Color,
  CustomBlending,
  type InterleavedBufferAttribute,
  Line,
  LineLoop,
  MaxEquation,
  OneFactor,
  Vector3,
} from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { describe, expect, it, vi } from 'vitest'

import { AsteroidLayer } from '@/components/orrery/three/asteroidLayer'
import { CraftLayer } from '@/components/orrery/three/craftLayer'
import { EarthNeighbourhood } from '@/components/orrery/three/earthNeighbourhood'
import { MoonLayer } from '@/components/orrery/three/moonLayer'
import {
  applyNeonShader,
  Brighten,
  DEFAULT_LINE_STYLE,
  NeonKit,
  resolveLineStyle,
} from '@/components/orrery/three/neonLines'
import { NEON } from '@/components/orrery/three/neonShader'
import type { PlanetName } from '@/lib/orrery/elements'
import type { MoonBody } from '@/lib/orrery/moonState'
import { place3d } from '@/lib/orrery/scale'
import { AU_KM } from '@/lib/orrery/units'
import type { OrreryTrack } from '@/schemas/orreryBodies'

describe('the line style option', () => {
  it('defaults to classic, so the live page draws exactly what it did', () => {
    expect(DEFAULT_LINE_STYLE).toBe('classic')
    expect(resolveLineStyle(undefined)).toBe('classic')
    expect(resolveLineStyle('classic')).toBe('classic')
    expect(resolveLineStyle('a1')).toBe('a1')
  })
})

describe('Brighten: the chosen line brightens once and holds', () => {
  it('eases up over 0.6 s and returns exactly 1 after it, with no loop', () => {
    const b = new Brighten()
    expect(b.step(false, 0, false)).toBe(0)
    expect(b.easing).toBe(false)
    expect(b.step(true, 1000, false)).toBe(0)
    expect(b.easing).toBe(true)
    const half = b.step(true, 1000 + NEON.brightenMs / 2, false)
    expect(half).toBeGreaterThan(0.4)
    expect(half).toBeLessThan(0.6)
    expect(b.easing).toBe(true)
    expect(b.step(true, 1000 + NEON.brightenMs, false)).toBe(1)
    expect(b.easing).toBe(false)
    // Holds: nothing moves later, and it never asks for another frame.
    expect(b.step(true, 60_000, false)).toBe(1)
    expect(b.easing).toBe(false)
  })

  it('is an instant change under reduced motion, both ways', () => {
    const b = new Brighten()
    expect(b.step(true, 5, true)).toBe(1)
    expect(b.easing).toBe(false)
    expect(b.step(false, 6, true)).toBe(0)
    expect(b.easing).toBe(false)
  })

  it('eases back from where it was when the choice moves on mid-ease', () => {
    const b = new Brighten()
    b.step(true, 0, false)
    const up = b.step(true, 300, false)
    const down = b.step(false, 300, false)
    expect(down).toBeCloseTo(up, 6)
    expect(b.step(false, 300 + NEON.brightenMs, false)).toBe(0)
    expect(b.easing).toBe(false)
  })
})

describe('NeonKit and NeonPath', () => {
  it('builds a Line2 with a ~4 px width and brightest-wins (max) blending', () => {
    const kit = new NeonKit()
    const path = kit.create('planet', { color: new Color('#888888'), opacity: 0.32 })
    expect(path.object).toBeInstanceOf(Line2)
    expect(path.material.linewidth).toBe(NEON.widthPx)
    expect(path.material.blending).toBe(CustomBlending)
    expect(path.material.blendEquation).toBe(MaxEquation)
    expect(path.material.transparent).toBe(true)
    expect(path.material.depthWrite).toBe(false)
    expect(path.material.opacity).toBe(0.32)
  })

  it('blends alpha by max too, with explicit factors, so the canvas stays see-through', () => {
    const m = new NeonKit().create('planet', { color: new Color(), opacity: 0.3 }).material
    expect(m.blendEquationAlpha).toBe(MaxEquation)
    expect(m.blendSrcAlpha).toBe(OneFactor)
    expect(m.blendDstAlpha).toBe(OneFactor)
  })

  it('falls back to the stock shader, warning once, when the patch cannot match', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {
      // swallowed: the test counts the calls
    })
    const stock = { vertexShader: 'void main() {}', fragmentShader: 'void main() {}' }
    const shader = { ...stock, uniforms: {} }
    expect(() => {
      applyNeonShader(shader, stock)
    }).not.toThrow()
    expect(shader.vertexShader).toBe(stock.vertexShader)
    expect(shader.fragmentShader).toBe(stock.fragmentShader)
    const again = { ...stock, uniforms: {} }
    applyNeonShader(again, stock)
    expect(warn).toHaveBeenCalledTimes(1)
    warn.mockRestore()
  })

  it('draws moon and near lines a little finer than planet orbits, and widens the chosen one', () => {
    const kit = new NeonKit()
    const planet = kit.create('planet', { color: new Color(), opacity: 0.3 })
    const moon = kit.create('moon', { color: new Color(), opacity: 0.3 })
    expect(moon.material.linewidth).toBeLessThan(planet.material.linewidth)
    const before = planet.material.linewidth
    planet.setBrighten(1)
    expect(planet.material.linewidth).toBeCloseTo(before * (1 + NEON.brightenWiden), 8)
    planet.setBrighten(0)
    expect(planet.material.linewidth).toBe(before)
  })

  it('shares one resolution (CSS px) across every line', () => {
    const kit = new NeonKit()
    const a = kit.create('planet', { color: new Color(), opacity: 0.3 })
    const b = kit.create('moon', { color: new Color(), opacity: 0.3 })
    kit.setSize(390, 844)
    expect(a.material.resolution.x).toBe(390)
    expect(b.material.resolution.y).toBe(844)
  })

  it('rewrites points in place, with no new buffers', () => {
    const kit = new NeonKit()
    const path = kit.create('planet', { color: new Color(), opacity: 0.3 })
    path.setPoints([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0])
    expect(path.segments).toBe(3)
    const start = path.object.geometry.getAttribute('instanceStart')
    path.setPoints([0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 2, 0])
    expect(path.object.geometry.getAttribute('instanceStart')).toBe(start)
    expect(path.segments).toBe(3)
  })

  it('closes a loop by drawing back to the first point', () => {
    const kit = new NeonKit()
    const path = kit.create('moon', { color: new Color(), opacity: 0.3, capacity: 8 })
    path.setPoints([0, 0, 0, 1, 0, 0, 1, 1, 0], 3, true)
    expect(path.segments).toBe(3)
    const attr = path.object.geometry.getAttribute('instanceEnd')
    expect([attr.getX(2), attr.getY(2), attr.getZ(2)]).toEqual([0, 0, 0])
  })
})

/** A moon on a 2-day circle with data for jd in [0, 10] (as the moon layer's own test). */
function moon(name: string, parent: PlanetName, km: number): MoonBody {
  const r = km / AU_KM
  const w = Math.PI
  return {
    key: `naif:${name}`,
    name,
    parent,
    periodDays: 2,
    semiMajorAxisKm: km,
    center: 'test',
    target: null,
    spans: [{ start: 0, step: 1, samples: new Array(11 * 6).fill(0) }],
    relative: (jd) =>
      jd >= 0 && jd <= 10
        ? {
            position: { x: r * Math.cos(w * jd), y: r * Math.sin(w * jd), z: 0 },
            velocity: { x: -r * w * Math.sin(w * jd), y: r * w * Math.cos(w * jd), z: 0 },
            resolution: 'fine',
          }
        : null,
  }
}

const PARENT = { position: new Vector3(10, 0, 0), radius: 1, radiusPx: 80 }

describe('layers build the style they are given', () => {
  it('moon loops: classic is a LineLoop, A1 is a Line2 that closes and sits where the loop sat', () => {
    const classic = new MoonLayer()
    classic.setMoons([moon('Io', 'Jupiter', 400_000)])
    classic.place(1, () => PARENT, 'Jupiter')
    expect(classic.orbitLine('naif:Io')).toBeInstanceOf(LineLoop)

    const a1 = new MoonLayer(new NeonKit())
    a1.setMoons([moon('Io', 'Jupiter', 400_000)])
    a1.place(1, () => PARENT, 'Jupiter')
    expect(a1.orbitLine('naif:Io')).toBeUndefined()
    const obj = a1.orbitObject('naif:Io')
    expect(obj).toBeInstanceOf(Line2)
    expect(obj?.visible).toBe(true)
    expect(a1.drawnOrbits()).toBe(1)
    expect(obj?.position.x).toBe(10)
  })

  it('moon loops: one Line2 per moon, brightest at the moon and fading behind it (#355)', () => {
    const layer = new MoonLayer(new NeonKit())
    layer.setMoons([moon('Io', 'Jupiter', 400_000), moon('Europa', 'Jupiter', 600_000)])

    layer.place(1.3, () => PARENT, 'Jupiter')

    // One orbit line object per moon, never two (a doubled stroke would be two objects).
    expect(layer.orbits.children.filter((o) => o instanceof Line2)).toHaveLength(2)
    expect(layer.drawnOrbits()).toBe(2)
    const io = layer.orbitObject('naif:Io') as Line2
    const material = io.material as unknown as { uniforms: Record<string, { value: number }> }
    // The fade along the path is on (planet orbits use 1: brightest at the body, dimming behind).
    expect(material.uniforms['neonFade']?.value).toBe(1)
    // The brightest place is the moon's own: the vertex at that place is where the moon is.
    const phase = material.uniforms['neonPhase']?.value ?? Number.NaN
    const start = io.geometry.getAttribute('instanceStart') as InterleavedBufferAttribute
    const array = start.data.array as Float32Array
    const vertices = io.geometry.instanceCount
    const i = Math.round(phase * vertices)
    const head = new Vector3(array[i * 6], array[i * 6 + 1], array[i * 6 + 2])
      .multiplyScalar(io.scale.x)
      .add(io.position)
    const moonAt = layer.position('naif:Io')
    expect(moonAt).not.toBeNull()
    expect(head.distanceTo(moonAt as Vector3)).toBeLessThan(io.scale.x * 1e-4)
  })

  it('moon loops keep the brightest place on the moon as the date moves between rebuilds (#355)', () => {
    const layer = new MoonLayer(new NeonKit())
    layer.setMoons([moon('Io', 'Jupiter', 400_000)])
    layer.place(1.3, () => PARENT, 'Jupiter')
    const io = layer.orbitObject('naif:Io') as Line2
    const material = io.material as unknown as { uniforms: Record<string, { value: number }> }
    const before = material.uniforms['neonPhase']?.value ?? Number.NaN

    // A fraction of a grid step later: no rebuild, but the moon has moved along its loop.
    layer.place(1.3 + 2 / 128 / 2, () => PARENT, 'Jupiter')

    const after = material.uniforms['neonPhase']?.value ?? Number.NaN
    expect(after).toBeGreaterThan(before)
    expect(after - before).toBeLessThan(1 / 128)
  })

  it('sun-earth and asteroid-path lines: classic Line, A1 Line2', () => {
    const classic = new EarthNeighbourhood()
    expect(classic.group.getObjectByName('sun-earth-line')).toBeInstanceOf(Line)
    const a1 = new EarthNeighbourhood(new NeonKit())
    expect(a1.group.getObjectByName('sun-earth-line')).toBeInstanceOf(Line2)
    expect(a1.group.getObjectByName('asteroid-path')).toBeInstanceOf(Line2)
    expect(new AsteroidLayer().group.getObjectByName('asteroid-path')).toBeInstanceOf(Line)
  })

  it('craft trajectory: classic Lines, A1 Line2 pair; counts and the split stay readable', () => {
    const classic = craft(undefined)
    classic.setTrajectory('naif:-31')
    expect(classic.paths.getObjectByName('trajectory-past')).toBeInstanceOf(Line)

    const a1 = craft(new NeonKit())
    a1.setTrajectory('naif:-31')
    const past = a1.paths.getObjectByName('trajectory-past')
    const future = a1.paths.getObjectByName('trajectory-future')
    expect(past).toBeInstanceOf(Line2)
    expect(future).toBeInstanceOf(Line2)
    const counts = a1.trajectoryCounts()
    expect(counts).not.toBeNull()
    expect((counts?.past ?? 0) + (counts?.future ?? 0)).toBeGreaterThan(2)
  })
})

const JD = 2461350.5
const toScene = (p: { x: number; y: number; z: number }) => {
  const s = place3d(p)
  return new Vector3(s.x, s.y, s.z)
}

function craft(kit: NeonKit | undefined): CraftLayer {
  const layer = new CraftLayer(toScene, kit)
  const sample = (i: number) => [1 + i * 0.01, 0.2, 0.1, 0, 0, 0]
  const samples = Array.from({ length: 12 }, (_, i) => sample(i)).flat()
  const track: OrreryTrack = {
    id: 'naif:-31',
    naifId: '-31',
    name: 'Voyager 1',
    mission: 'test',
    category: 'spacecraft',
    group: 'deep-space',
    target: null,
    observedUntil: null,
    availableFrom: null,
    availableTo: null,
    fine: { start: JD - 1, step: 1, samples: samples.slice(0, 18) },
    coarse: { start: JD - 6, step: 1, samples },
  }
  layer.setTracks([track])
  layer.place(JD)
  return layer
}

describe('the A1 trajectory splits at the sim date without rebuilding', () => {
  it('draws the past up to the split, trims the future behind it, and brightens once', () => {
    const layer = craft(new NeonKit())
    layer.setTrajectory('naif:-31')
    layer.place(JD)
    const past = layer.paths.getObjectByName('trajectory-past') as Line2
    const future = layer.paths.getObjectByName('trajectory-future') as Line2
    const counts = layer.trajectoryCounts()
    // Points drawn behind the split: segments are one fewer.
    expect(past.geometry.instanceCount).toBe((counts?.past ?? 0) - 1)
    const lo = (future.material as { uniforms: Record<string, { value: number }> }).uniforms[
      'neonLo'
    ]?.value
    expect(lo).toBeGreaterThan(0)
    expect(lo).toBeLessThan(1)
    // The brightening runs, then ends and asks for no more frames.
    expect(layer.styleNeon(1000, false)).toBe(true)
    expect(layer.styleNeon(1000 + NEON.brightenMs, false)).toBe(false)
    expect(layer.styleNeon(99_000, false)).toBe(false)
    // Rebuilding at the fly-in's ends keeps it held, not replayed.
    layer.rebuildTrajectory()
    expect(layer.styleNeon(100_000, false)).toBe(false)
  })

  it('under reduced motion the chosen line is bright at once', () => {
    const layer = craft(new NeonKit())
    layer.setTrajectory('naif:-31')
    expect(layer.styleNeon(5, true)).toBe(false)
  })
})
