/**
 * The Today hub's scene layer (#287, ADR 0040): two things drawn in the orrery's own scene.
 *
 * - The news pulse: one gentle ring on each object that has news (a quake of note on Earth, a
 *   flare on the Sun, a close pass). It is the only looping motion on the site. Its frames go
 *   through the renderer's `schedule()` (the renderer reads `frame`'s answer), never a loop of its
 *   own, and it answers "not animating" in reduced motion and when the tab is hidden, so it cannot
 *   keep the loop alive then.
 * - The Deep Space Network links: a still line from Earth to each spacecraft the DSN is talking to
 *   right now, in the spacecraft cyan. Lines never animate (spec, "Motion"); they are drawn only at
 *   the present, because who is in contact is a fact about now.
 *
 * It runs in the orrery's one WebGL context and is driven by `OrreryRenderer.setSceneLayer`. React
 * hands it keys (`setPulse`, `setDsn`) and never per-frame state: positions are read here, each
 * drawn frame, from the renderer.
 */
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
} from 'three'

import type { SceneLayer, SceneLayerFrame } from '@/components/orrery/three/sceneLayer'
import { BONE_HEX, ISS_HEX } from '@/lib/palette'

export const PULSE_PERIOD_MS = 3200
export const MAX_PULSES = 5
export const MAX_DSN_LINKS = 16
/** Where the ring starts, outside the object's drawn edge, and how far it travels, CSS px. */
const RING_GAP_PX = 6
const RING_MIN_PX = 12
const RING_TRAVEL_PX = 18
/** "Gentle": never brighter than this, fading to nothing as it spreads. */
const RING_PEAK_OPACITY = 0.5
/** Where the ring is frozen when the visitor pauses motion: part way out, still readable. */
const STILL_PHASE = 0.35
/** A thin ring: inner radius as a fraction of the outer. */
const RING_INNER = 0.88

/**
 * One ring's state at a phase (any number; the whole part is dropped): `grow` goes from 0 to 1
 * with an ease-out, `opacity` from the peak to 0.
 */
export function pulseRing(phase: number): { grow: number; opacity: number } {
  const p = phase - Math.floor(phase)
  return {
    grow: 1 - (1 - p) ** 2,
    opacity: RING_PEAK_OPACITY * (1 - p) ** 1.5,
  }
}

export class TodayLayer implements SceneLayer {
  readonly object = new Group()
  private pulseKeys: readonly string[] = []
  private dsnKeys: readonly string[] = []
  private disposed = false
  private readonly rings: Mesh[] = []
  private readonly ringGeometry = new RingGeometry(RING_INNER, 1, 48)
  private readonly ringMaterial = new MeshBasicMaterial({
    color: BONE_HEX,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: DoubleSide,
  })
  private readonly lineGeometry = new BufferGeometry()
  private readonly linePositions = new Float32Array(MAX_DSN_LINKS * 6)
  private readonly positionAttribute = new BufferAttribute(this.linePositions, 3)
  private readonly lineMaterial = new LineBasicMaterial({
    color: ISS_HEX,
    transparent: true,
    opacity: 0.7,
  })
  private readonly lines: LineSegments

  constructor() {
    this.lineGeometry.setAttribute('position', this.positionAttribute)
    this.lineGeometry.setDrawRange(0, 0)
    this.lines = new LineSegments(this.lineGeometry, this.lineMaterial)
    this.lines.name = 'dsn-lines'
    this.lines.visible = false
    // The endpoints move every frame; the geometry's bounds are never recomputed.
    this.lines.frustumCulled = false
    this.object.add(this.lines)
  }

  /** The objects with news, by scene key (at most `MAX_PULSES` are drawn). */
  setPulse(keys: readonly string[]): void {
    this.pulseKeys = keys.slice(0, MAX_PULSES)
  }

  /** The craft the Deep Space Network is in contact with, by scene key (`naif:-32`). */
  setDsn(keys: readonly string[]): void {
    this.dsnKeys = keys.slice(0, MAX_DSN_LINKS)
  }

  private ring(i: number): Mesh {
    let ring = this.rings[i]
    if (!ring) {
      ring = new Mesh(this.ringGeometry, this.ringMaterial)
      ring.name = 'news-ring'
      ring.renderOrder = 10
      ring.frustumCulled = false
      this.rings[i] = ring
      this.object.add(ring)
    }
    return ring
  }

  frame(f: SceneLayerFrame): boolean {
    if (this.disposed) return false
    const pulsing = this.drawPulse(f)
    this.drawLinks(f)
    return pulsing
  }

  /** Whether any ring is showing (so the renderer keeps drawing to move it). */
  private drawPulse(f: SceneLayerFrame): boolean {
    const shown: string[] = []
    // News is about now: not over the opening sweep's clear stage, and not on a date the visitor
    // scrubbed to (the same rule as the home drift, which needs LIVE).
    // Paused by the visitor (#294): the same ring, frozen mid-phase, so the cue stays.
    if ((f.animate || f.still) && f.live) {
      const { grow, opacity } = pulseRing(f.animate ? f.now / PULSE_PERIOD_MS : STILL_PHASE)
      this.ringMaterial.opacity = opacity
      for (const key of this.pulseKeys) {
        const at = f.position(key)
        if (!at) continue
        const ring = this.ring(shown.length)
        const depth = at.distanceTo(f.camera.position)
        const start = Math.max(f.radiusPx(key) + RING_GAP_PX, RING_MIN_PX)
        ring.visible = true
        ring.position.copy(at)
        ring.quaternion.copy(f.camera.quaternion)
        ring.scale.setScalar((start + grow * RING_TRAVEL_PX) * f.unitsPerPx(depth))
        shown.push(key)
      }
    }
    for (let i = shown.length; i < this.rings.length; i += 1) {
      const ring = this.rings[i]
      if (ring) ring.visible = false
    }
    f.report('news', shown.join(','))
    // A frozen ring needs no more frames: only a moving one keeps the loop going.
    return f.animate && shown.length > 0
  }

  private drawLinks(f: SceneLayerFrame): void {
    const earth = f.live ? f.position('Earth') : null
    const linked: string[] = []
    if (earth) {
      for (const key of this.dsnKeys) {
        const craft = f.position(key)
        if (!craft) continue
        const o = linked.length * 6
        this.linePositions.set([earth.x, earth.y, earth.z, craft.x, craft.y, craft.z], o)
        linked.push(key)
      }
    }
    this.lineGeometry.setDrawRange(0, linked.length * 2)
    this.positionAttribute.needsUpdate = true
    this.lines.visible = linked.length > 0
    f.report('dsn', linked.join(','))
  }

  dispose(): void {
    this.disposed = true
    this.object.clear()
    this.ringGeometry.dispose()
    this.ringMaterial.dispose()
    this.lineGeometry.dispose()
    this.lineMaterial.dispose()
    this.rings.length = 0
  }
}
