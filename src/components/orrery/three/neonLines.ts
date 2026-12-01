/**
 * A1 orbit lines (#278, ADR 0040): the orrery's orbit lines drawn as subtle neon tubes.
 * Each layer builds a `NeonPath` (a Line2 with a patched LineMaterial, see neonShader.ts)
 * in place of its 1 px `Line` when the renderer's line style is `a1`; the classic style
 * builds exactly what it always did, and is the default until the flip (#292).
 *
 * Brightest wins: the material blends by MAX, so lines that cross or overlap at a joint
 * never add up to a bead, and a faded tail (dark) leaves the stars behind it as they are.
 * No line loops any motion: the fade along an orbit is placed by where its body is now, and
 * a chosen line brightens once (`Brighten`) and holds.
 */
import {
  Color,
  type ColorRepresentation,
  CustomBlending,
  type InterleavedBufferAttribute,
  type Matrix4,
  MaxEquation,
  OneFactor,
  Vector2,
  Vector3,
} from 'three'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'

import { BONE_HEX, HUD_HEX } from '@/lib/palette'

import { focusClearRadius, NEON, patchLineShaders } from './neonShader'

/** Which lines the orrery draws: today's 1 px lines, or A1 (the redesign, preview only). */
export type LineStyle = 'classic' | 'a1'

/** Default visitors keep today's lines until the flip (#292). */
export const DEFAULT_LINE_STYLE: LineStyle = 'classic'

export function resolveLineStyle(style: LineStyle | undefined): LineStyle {
  return style === 'a1' ? 'a1' : DEFAULT_LINE_STYLE
}

/**
 * A chosen line's brightening (0 to 1): one ease over `NEON.brightenMs` from where it was,
 * then it holds. Under reduced motion it is an instant change. `easing` is true only while
 * the ease runs, so the renderer asks for frames only then and the loop stops (#91).
 */
export class Brighten {
  private from = 0
  private to = 0
  private start = 0
  private running = false

  get easing(): boolean {
    return this.running
  }

  private at(now: number): number {
    if (this.from === this.to) return this.to
    const t = Math.min(1, Math.max(0, (now - this.start) / NEON.brightenMs))
    if (t >= 1) return this.to
    return this.from + (this.to - this.from) * (0.5 - Math.cos(Math.PI * t) / 2)
  }

  step(selected: boolean, now: number, reducedMotion: boolean): number {
    const to = selected ? 1 : 0
    if (reducedMotion) {
      this.from = to
      this.to = to
      this.running = false
      return to
    }
    if (to !== this.to) {
      this.from = this.at(now)
      this.to = to
      this.start = now
    }
    const value = this.at(now)
    // Exactly the target once the ease is over, so rounding can never keep the loop alive.
    this.running = now - this.start < NEON.brightenMs && this.from !== this.to
    if (!this.running) this.from = this.to
    return this.running ? value : this.to
  }
}

export type NeonKind = 'planet' | 'trail' | 'future' | 'moon' | 'near'

/**
 * Per kind: its strength against the layer's own opacity, its width against a planet
 * orbit's, how much the core whitens, and how the brightness runs along it (0 steady,
 * 1 brightest at the body's place, 2 brightening toward the craft).
 */
const KINDS: Record<NeonKind, { base: number; width: number; whiten: number; fade: number }> = {
  planet: { base: 2.6, width: 1, whiten: 0.5, fade: 1 },
  trail: { base: 1.6, width: 1, whiten: 0.15, fade: 2 },
  future: { base: 1.6, width: NEON.fineShare, whiten: 0.15, fade: 0 },
  // A closed loop seen at a tilt shows its near and far halves as two equal strokes; fading
  // behind the moon (as a planet's orbit does) makes it one line with a bright head (#355).
  moon: { base: 1.6, width: NEON.fineShare, whiten: 0.5, fade: 1 },
  near: { base: 1.2, width: NEON.fineShare, whiten: 0.5, fade: 0 },
}

export interface NeonOptions {
  color: ColorRepresentation
  /** The layer's own opacity for the line: the strength scales with it, as classic's does. */
  opacity: number
  /** Dashed (the not-yet-flown part of a path), in scene units. */
  dash?: { size: number; gap: number }
  /** Points the line can hold before it grows. */
  capacity?: number
}

/**
 * The warm neutral planet orbits lean toward, halfway to their own colour: Mars's orbit in
 * its own brighter red read as hazard (ADR 0040). Bone mostly, dimmed a little by the HUD
 * grey; both are existing tokens the first load already exports, so it gains no bytes.
 */
const WARM = new Color(BONE_HEX).lerp(new Color(HUD_HEX), 0.45)
const DEFAULT_CAPACITY = 2

let patched: ReturnType<typeof patchLineShaders> | null = null
let patchFailed = false

/**
 * Give a compiling A1 line its patched shaders. If three's shader no longer matches the
 * patch's anchors it logs once and leaves LineMaterial's stock shader (a plain fat line), so
 * a throw here never reaches the frame loop. `stock` is three's own shader pair.
 */
export function applyNeonShader(
  shader: { vertexShader: string; fragmentShader: string },
  stock: { vertexShader: string; fragmentShader: string },
): void {
  if (!patchFailed) {
    try {
      patched ??= patchLineShaders(stock)
    } catch (error) {
      patchFailed = true
      console.warn(
        '[orrery] A1 line shader patch no longer matches three; using plain lines:',
        error,
      )
    }
  }
  if (patched && !patchFailed) {
    shader.vertexShader = patched.vertexShader
    shader.fragmentShader = patched.fragmentShader
    return
  }
  // Plain lines: the vertex colours carry a place along the path, not a colour.
  shader.vertexShader = stock.vertexShader
  shader.fragmentShader = stock.fragmentShader.replace('#include <color_fragment>', '')
}

/** Shared by every A1 line: the canvas size, the depth the width tapers against, the focus. */
export class NeonKit {
  /** CSS px, as the globe's fat lines: a width is a width in px. */
  readonly resolution = new Vector2(1, 1)
  private readonly depthRef = { value: 1 }
  private readonly focusTan = { value: new Vector2() }
  private readonly focusR = { value: 1 }
  private readonly scratch = new Vector3()

  setSize(width: number, height: number): void {
    this.resolution.set(Math.max(1, width), Math.max(1, height))
  }

  /** The camera's distance to its target: the depth at which a line is its stated width. */
  setDepth(depth: number): void {
    this.depthRef.value = Math.max(1e-9, depth)
  }

  /**
   * Where the chosen planet is on screen, for the clearance of its own orbit. `world` is its
   * drawn centre; null leaves no clearance.
   */
  setFocus(world: Vector3 | null, radius: number, worldToView: Matrix4): void {
    if (!world) {
      this.focusR.value = 1
      return
    }
    const view = this.scratch.copy(world).applyMatrix4(worldToView)
    const depth = -view.z
    if (!(depth > 0)) {
      this.focusR.value = 0
      return
    }
    this.focusTan.value.set(view.x / depth, view.y / depth)
    this.focusR.value = focusClearRadius(radius, depth)
  }

  create(kind: NeonKind, options: NeonOptions): NeonPath {
    return new NeonPath(this, kind, options)
  }

  /** @internal Wires the shared uniforms into a line's material. */
  share(material: LineMaterial): void {
    material.uniforms['resolution'] = { value: this.resolution }
    material.uniforms['neonDepthRef'] = this.depthRef
    material.uniforms['neonFocusTan'] = this.focusTan
    material.uniforms['neonFocusR'] = this.focusR
  }
}

/**
 * One A1 orbit line: a Line2 whose points are rewritten in place (the fly-in resamples
 * orbits every frame, #268). `vColor.r` of each vertex carries its place along the path, 0
 * to 1, which the shader fades and trims by.
 */
export class NeonPath {
  readonly object: Line2
  readonly material: LineMaterial
  readonly kind: NeonKind
  private readonly dashed: boolean
  private readonly baseWidth: number
  private capacity = 0
  private pointCount = 0
  private segs = 0
  private drawLimit = Number.POSITIVE_INFINITY

  constructor(kit: NeonKit, kind: NeonKind, options: NeonOptions) {
    const spec = KINDS[kind]
    this.kind = kind
    this.baseWidth = NEON.widthPx * spec.width
    this.dashed = options.dash !== undefined
    const material = new LineMaterial({
      color: new Color(options.color),
      linewidth: this.baseWidth,
      vertexColors: true,
      transparent: true,
      opacity: options.opacity,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: MaxEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      // Alpha by max as well, stated outright: the shader writes premultiplied alpha, so only
      // the brightest part of the line shows on the transparent canvas.
      blendEquationAlpha: MaxEquation,
      blendSrcAlpha: OneFactor,
      blendDstAlpha: OneFactor,
      dashed: this.dashed,
      dashSize: options.dash?.size ?? 1,
      gapSize: options.dash?.gap ?? 1,
    })
    if (kind === 'planet') material.color.lerp(WARM, 0.5)
    kit.share(material)
    const uniforms: Record<string, number> = {
      neonBase: spec.base,
      neonEmph: 0,
      neonWhiten: spec.whiten,
      neonFade: spec.fade,
      neonPhase: 0,
      neonHeadU: 1,
      neonLo: -1,
      neonClear: 0,
    }
    for (const [name, value] of Object.entries(uniforms)) material.uniforms[name] = { value }
    material.onBeforeCompile = (shader) => {
      applyNeonShader(shader, {
        vertexShader: material.vertexShader,
        fragmentShader: material.fragmentShader,
      })
    }
    material.customProgramCacheKey = () => 'orrery-neon-a1'
    this.material = material
    this.object = new Line2(this.buildGeometry(options.capacity ?? DEFAULT_CAPACITY), material)
    this.object.frustumCulled = false
    // After the opaque and the other see-through things.
    this.object.renderOrder = 10
    // Nothing in the orrery raycasts its lines; a Line2 would complain without a camera.
    this.object.raycast = () => undefined
  }

  private buildGeometry(capacity: number): LineGeometry {
    const geometry = new LineGeometry()
    geometry.setPositions(new Float32Array(capacity * 3))
    geometry.setColors(new Float32Array(capacity * 3))
    this.capacity = capacity
    this.pointCount = 0
    this.segs = 0
    geometry.instanceCount = 0
    return geometry
  }

  private uniform(name: string): { value: number } {
    return this.material.uniforms[name] as { value: number }
  }

  /** Segments drawn now. */
  get segments(): number {
    return this.segs
  }

  /** Points drawn now (a closed loop counts its closing point). */
  get points(): number {
    return this.pointCount
  }

  /**
   * Write `count` points from a flat xyz array, in place unless it outgrows the buffer.
   * `loop` draws back to the first point, as a LineLoop did.
   */
  setPoints(flat: ArrayLike<number>, count: number = flat.length / 3, loop = false): void {
    const n = count + (loop && count > 0 ? 1 : 0)
    if (n < 2) {
      this.pointCount = n
      this.segs = 0
      this.object.geometry.instanceCount = 0
      return
    }
    let geometry = this.object.geometry
    if (n > this.capacity) {
      geometry.dispose()
      geometry = this.buildGeometry(n)
      this.object.geometry = geometry
    }
    const start = geometry.getAttribute('instanceStart') as InterleavedBufferAttribute
    const end = geometry.getAttribute('instanceEnd') as InterleavedBufferAttribute
    const pos = start.data.array as Float32Array
    const point = (i: number) => (i < count ? i : 0) * 3
    for (let s = 0; s < n - 1; s += 1) {
      const a = point(s)
      const b = point(s + 1)
      const o = s * 6
      pos[o] = flat[a] ?? 0
      pos[o + 1] = flat[a + 1] ?? 0
      pos[o + 2] = flat[a + 2] ?? 0
      pos[o + 3] = flat[b] ?? 0
      pos[o + 4] = flat[b + 1] ?? 0
      pos[o + 5] = flat[b + 2] ?? 0
    }
    start.data.needsUpdate = true
    end.data.needsUpdate = true
    if (n !== this.pointCount) this.writePlaces(geometry, n)
    this.pointCount = n
    this.segs = n - 1
    this.applyDrawCount()
    if (this.dashed) this.writeDistances(geometry, n - 1)
  }

  /** Draw only the first `points` points (a path flown so far); the buffer is untouched. */
  setDrawCount(points: number): void {
    this.drawLimit = points
    this.applyDrawCount()
  }

  private applyDrawCount(): void {
    this.object.geometry.instanceCount = Math.max(0, Math.min(this.segs, this.drawLimit - 1))
  }

  /** Each vertex's place along the path, 0 to 1, in the colour attribute's red. */
  private writePlaces(geometry: LineGeometry, n: number): void {
    const attr = geometry.getAttribute('instanceColorStart') as InterleavedBufferAttribute
    const arr = attr.data.array as Float32Array
    const last = Math.max(1, n - 1)
    for (let s = 0; s < n - 1; s += 1) {
      arr[s * 6] = s / last
      arr[s * 6 + 3] = (s + 1) / last
    }
    attr.data.needsUpdate = true
  }

  /** A dashed line's distance along it, kept anchored to the path's start. */
  private writeDistances(geometry: LineGeometry, segs: number): void {
    if (!geometry.hasAttribute('instanceDistanceStart')) this.object.computeLineDistances()
    const attr = geometry.getAttribute('instanceDistanceStart') as InterleavedBufferAttribute
    const dist = attr.data.array as Float32Array
    const start = (geometry.getAttribute('instanceStart') as InterleavedBufferAttribute).data
      .array as Float32Array
    let run = 0
    for (let s = 0; s < segs; s += 1) {
      const o = s * 6
      const length = Math.hypot(
        (start[o + 3] ?? 0) - (start[o] ?? 0),
        (start[o + 4] ?? 0) - (start[o + 1] ?? 0),
        (start[o + 5] ?? 0) - (start[o + 2] ?? 0),
      )
      dist[s * 2] = run
      run += length
      dist[s * 2 + 1] = run
    }
    attr.data.needsUpdate = true
  }

  /** A chosen line's brightening, 0 to 1: brighter, and a little wider. */
  setBrighten(value: number): void {
    this.uniform('neonEmph').value = value
    this.material.linewidth = this.baseWidth * (1 + NEON.brightenWiden * value)
  }

  /** Where the body is along a planet orbit, 0 to 1: the line is brightest there. */
  setPhase(phase: number): void {
    this.uniform('neonPhase').value = Number.isFinite(phase) ? phase : 0
  }

  /** A trail's head: the place along the path (0 to 1) where the craft is. */
  setHead(place: number): void {
    this.uniform('neonHeadU').value = place
  }

  /** Draw only from this place along the path on (the dashed part still ahead). */
  setFrom(place: number): void {
    this.uniform('neonLo').value = place
  }

  /** The planet's own orbit clears round it on screen while it is the chosen body. */
  setClears(on: boolean): void {
    this.uniform('neonClear').value = on ? 1 : 0
  }

  setColor(color: ColorRepresentation): void {
    this.material.color.set(color)
    if (this.kind === 'planet') this.material.color.lerp(WARM, 0.5)
  }

  dispose(): void {
    this.object.geometry.dispose()
    this.material.dispose()
  }
}
