/**
 * The Today hub's scene layer (#287): the news pulse and the Deep Space Network lines. Checked
 * without a GPU: the layer only moves three.js objects, and the renderer (not under test here)
 * draws them. What matters is what it asks of the loop (it must not keep one alive when there is
 * nothing to animate, or in reduced motion), what it draws only when true (the lines, at the
 * present), and that it lets go of everything when it is disposed.
 */
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'

import type { SceneLayerFrame } from '@/components/orrery/three/sceneLayer'
import { BONE_HEX, ISS_HEX } from '@/lib/palette'
import {
  MAX_DSN_LINKS,
  MAX_PULSES,
  PULSE_PERIOD_MS,
  pulseRing,
  TodayLayer,
} from '@/next/today/todayLayer'

const camera = new PerspectiveCamera(45, 1, 0.1, 1000)
camera.position.set(0, 0, 10)

function frameOf(
  over: Partial<SceneLayerFrame> & { at?: Record<string, Vector3> } = {},
): SceneLayerFrame & { reports: Record<string, string> } {
  const reports: Record<string, string> = {}
  const at = over.at ?? {}
  return {
    now: 1000,
    camera,
    position: (key) => at[key] ?? null,
    unitsPerPx: (depth) => depth / 1000,
    radiusPx: () => 0,
    live: true,
    animate: true,
    still: false,
    report: (name, value) => {
      reports[name] = value
    },
    ...over,
    reports,
  }
}

const ringsOf = (layer: TodayLayer) => layer.object.children.filter((c) => c.name === 'news-ring')
const linesOf = (layer: TodayLayer) => layer.object.children.find((c) => c.name === 'dsn-lines')

describe('the pulse ring over time', () => {
  it('starts at full strength and small, ends faded and wide, and repeats', () => {
    const start = pulseRing(0)
    const end = pulseRing(0.999)
    expect(start.opacity).toBeGreaterThan(0.3)
    expect(start.grow).toBe(0)
    expect(end.opacity).toBeLessThan(0.02)
    expect(end.grow).toBeGreaterThan(0.95)
    expect(pulseRing(1.25).opacity).toBeCloseTo(pulseRing(0.25).opacity, 6)
  })

  it('is gentle: it never gets brighter than half strength', () => {
    for (let p = 0; p < 1; p += 0.01) expect(pulseRing(p).opacity).toBeLessThanOrEqual(0.5)
  })

  it('has a period long enough to be calm (about three seconds)', () => {
    expect(PULSE_PERIOD_MS).toBeGreaterThanOrEqual(2500)
  })
})

describe('the news pulse', () => {
  it('draws a ring on each object with news that is drawn, and asks for another frame', () => {
    const layer = new TodayLayer()
    layer.setPulse(['Earth', 'Sun', 'sb:1'])
    const f = frameOf({ at: { Earth: new Vector3(1, 0, 0), Sun: new Vector3(0, 0, 0) } })
    expect(layer.frame(f)).toBe(true)
    const visible = ringsOf(layer).filter((r) => r.visible)
    // `sb:1` is not drawn (no position), so it gets no ring.
    expect(visible).toHaveLength(2)
    expect(f.reports['news']).toBe('Earth,Sun')
    layer.dispose()
  })

  it('keeps an object clear: the ring starts outside its drawn radius', () => {
    const layer = new TodayLayer()
    layer.setPulse(['Sun'])
    const f = frameOf({
      now: 0,
      at: { Sun: new Vector3(0, 0, 0) },
      radiusPx: () => 40,
      unitsPerPx: () => 1,
    })
    layer.frame(f)
    const ring = ringsOf(layer).find((r) => r.visible)
    expect(ring?.scale.x).toBeGreaterThan(40)
    layer.dispose()
  })

  it('shows nothing and asks for no frame when motion is off (reduced motion, or a hidden tab)', () => {
    const layer = new TodayLayer()
    layer.setPulse(['Earth'])
    const f = frameOf({ animate: false, at: { Earth: new Vector3(1, 0, 0) } })
    expect(layer.frame(f)).toBe(false)
    expect(ringsOf(layer).every((r) => !r.visible)).toBe(true)
    expect(f.reports['news']).toBe('')
    layer.dispose()
  })

  it('freezes the ring when the visitor paused motion: one still ring per place, no frame asked (#294)', () => {
    const layer = new TodayLayer()
    layer.setPulse(['Earth', 'Sun'])
    const at = { Earth: new Vector3(1, 0, 0), Sun: new Vector3(0, 0, 0) }
    const a = frameOf({ animate: false, still: true, now: 1000, at })
    expect(layer.frame(a)).toBe(false)
    expect(ringsOf(layer).filter((r) => r.visible)).toHaveLength(2)
    expect(a.reports['news']).toBe('Earth,Sun')
    // Frozen: the same ring whatever the time, mid-phase (not at full strength, not gone).
    const scale = ringsOf(layer)[0]?.scale.x
    layer.frame(frameOf({ animate: false, still: true, now: 2345, at }))
    expect(ringsOf(layer)[0]?.scale.x).toBe(scale)
    const material = ringsOf(layer)[0] as unknown as { material: { opacity: number } }
    expect(material.material.opacity).toBeGreaterThan(0.05)
    expect(material.material.opacity).toBeLessThan(0.5)
    layer.dispose()
  })

  it('shows nothing and asks for no frame away from the present: over the opening sweep or a scrubbed date', () => {
    const layer = new TodayLayer()
    layer.setPulse(['Earth'])
    const f = frameOf({ live: false, at: { Earth: new Vector3(1, 0, 0) } })
    expect(layer.frame(f)).toBe(false)
    expect(ringsOf(layer).every((r) => !r.visible)).toBe(true)
    expect(f.reports['news']).toBe('')
    // And back at the present it rings again.
    expect(layer.frame(frameOf({ at: { Earth: new Vector3(1, 0, 0) } }))).toBe(true)
    layer.dispose()
  })

  it('asks for no frame when there is no news, or when no object with news is drawn', () => {
    const layer = new TodayLayer()
    expect(layer.frame(frameOf())).toBe(false)
    layer.setPulse(['Earth'])
    expect(layer.frame(frameOf())).toBe(false)
    layer.dispose()
  })

  it('pulses at most MAX_PULSES objects', () => {
    const layer = new TodayLayer()
    const keys = Array.from({ length: MAX_PULSES + 4 }, (_, i) => `k${String(i)}`)
    layer.setPulse(keys)
    const at = Object.fromEntries(keys.map((k, i) => [k, new Vector3(i, 0, 0)]))
    layer.frame(frameOf({ at }))
    expect(ringsOf(layer).filter((r) => r.visible)).toHaveLength(MAX_PULSES)
    layer.dispose()
  })

  it('hides the rings again when the news goes', () => {
    const layer = new TodayLayer()
    layer.setPulse(['Earth'])
    const at = { Earth: new Vector3(1, 0, 0) }
    layer.frame(frameOf({ at }))
    layer.setPulse([])
    expect(layer.frame(frameOf({ at }))).toBe(false)
    expect(ringsOf(layer).every((r) => !r.visible)).toBe(true)
    layer.dispose()
  })

  it('does not request a frame of its own: it has no loop, only an answer for the renderer', () => {
    const raf = vi.spyOn(globalThis, 'requestAnimationFrame')
    const timer = vi.spyOn(globalThis, 'setInterval')
    const layer = new TodayLayer()
    layer.setPulse(['Earth'])
    layer.frame(frameOf({ at: { Earth: new Vector3(1, 0, 0) } }))
    layer.dispose()
    expect(raf).not.toHaveBeenCalled()
    expect(timer).not.toHaveBeenCalled()
    raf.mockRestore()
    timer.mockRestore()
  })
})

describe('the Deep Space Network lines', () => {
  const at = {
    Earth: new Vector3(1, 2, 3),
    'naif:-31': new Vector3(10, 0, 0),
    'naif:-32': new Vector3(0, 20, 0),
  }

  it('draws one line from Earth to each craft in contact that is drawn', () => {
    const layer = new TodayLayer()
    layer.setDsn(['naif:-31', 'naif:-32', 'naif:-98'])
    const f = frameOf({ at })
    layer.frame(f)
    const lines = linesOf(layer)
    expect(lines?.visible).toBe(true)
    const geometry = (
      lines as unknown as {
        geometry: {
          drawRange: { count: number }
          attributes: { position: { array: Float32Array } }
        }
      }
    ).geometry
    expect(geometry.drawRange.count).toBe(4)
    const p = geometry.attributes.position.array
    expect(Array.from(p.slice(0, 6))).toEqual([1, 2, 3, 10, 0, 0])
    expect(Array.from(p.slice(6, 12))).toEqual([1, 2, 3, 0, 20, 0])
    expect(f.reports['dsn']).toBe('naif:-31,naif:-32')
    layer.dispose()
  })

  it('draws them only at the present: not while the clock is elsewhere or the sweep runs', () => {
    const layer = new TodayLayer()
    layer.setDsn(['naif:-31'])
    const f = frameOf({ at, live: false })
    layer.frame(f)
    expect(linesOf(layer)?.visible).toBe(false)
    expect(f.reports['dsn']).toBe('')
    layer.dispose()
  })

  it('draws none when Earth is not drawn, and never animates (a line is a fact, not a signal)', () => {
    const layer = new TodayLayer()
    layer.setDsn(['naif:-31'])
    const noEarth = { 'naif:-31': new Vector3(10, 0, 0) }
    expect(layer.frame(frameOf({ at: noEarth }))).toBe(false)
    expect(linesOf(layer)?.visible).toBe(false)
    expect(layer.frame(frameOf({ at }))).toBe(false)
    layer.dispose()
  })

  it('draws them in reduced motion too: they are still, and the contact is still true', () => {
    const layer = new TodayLayer()
    layer.setDsn(['naif:-31'])
    layer.frame(frameOf({ at, animate: false }))
    expect(linesOf(layer)?.visible).toBe(true)
    layer.dispose()
  })

  it('draws at most MAX_DSN_LINKS', () => {
    const layer = new TodayLayer()
    const keys = Array.from({ length: MAX_DSN_LINKS + 5 }, (_, i) => `naif:-${String(i)}`)
    layer.setDsn(keys)
    const all = {
      Earth: new Vector3(),
      ...Object.fromEntries(keys.map((k, i) => [k, new Vector3(i + 1, 0, 0)])),
    }
    const f = frameOf({ at: all })
    layer.frame(f)
    expect(f.reports['dsn']?.split(',')).toHaveLength(MAX_DSN_LINKS)
    layer.dispose()
  })

  it('is cyan, the colour of spacecraft and telemetry (the palette token), and not the pulse colour', () => {
    const layer = new TodayLayer()
    layer.setPulse(['Earth'])
    layer.frame(frameOf({ at: { Earth: new Vector3(1, 0, 0) } }))
    type Coloured = { material: { color: { getHexString: () => string } } }
    const lines = linesOf(layer) as unknown as Coloured
    const ring = ringsOf(layer)[0] as unknown as Coloured
    expect(`#${lines.material.color.getHexString()}`).toBe(ISS_HEX.toLowerCase())
    expect(`#${ring.material.color.getHexString()}`).toBe(BONE_HEX.toLowerCase())
    expect(ISS_HEX).not.toBe(BONE_HEX)
    layer.dispose()
  })
})

describe('disposal', () => {
  it('disposes every geometry and material it made, and empties its object', () => {
    const layer = new TodayLayer()
    layer.setPulse(['Earth'])
    layer.setDsn(['naif:-31'])
    layer.frame(frameOf({ at: { Earth: new Vector3(), 'naif:-31': new Vector3(1, 1, 1) } }))
    const disposables: { dispose: () => void }[] = []
    layer.object.traverse((o) => {
      const m = o as unknown as {
        geometry?: { dispose: () => void }
        material?: { dispose: () => void }
      }
      if (m.geometry) disposables.push(m.geometry)
      if (m.material) disposables.push(m.material)
    })
    const spies = disposables.map((d) => vi.spyOn(d, 'dispose'))
    layer.dispose()
    expect(spies.length).toBeGreaterThan(0)
    for (const s of spies) expect(s).toHaveBeenCalled()
    expect(layer.object.children).toHaveLength(0)
  })

  it('does nothing after it is disposed (a late frame from the renderer is safe)', () => {
    const layer = new TodayLayer()
    layer.setPulse(['Earth'])
    layer.dispose()
    expect(layer.frame(frameOf({ at: { Earth: new Vector3() } }))).toBe(false)
  })
})
