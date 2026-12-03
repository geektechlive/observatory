/**
 * Moons in the orrery (#107): small lit spheres around their planet as drawn, placed by
 * moonScenePosition's exaggerated local scale (not to scale; the inspector says so). They
 * show only near their planet: when it is the focused planet, or, with no planet focused,
 * once it is in view and drawn at least MOON_SHOW_PX in radius. Zoomed out they would all
 * sit on the planet's dot. A moon with no sample covering the date is hidden, never
 * extrapolated.
 */
import type { BufferAttribute, Object3D, Vector3 } from 'three'
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshLambertMaterial,
  SphereGeometry,
} from 'three'

import { earthFramePosition } from '@/lib/orrery/earthFrame'
import { type PlanetName, PLANETS } from '@/lib/orrery/elements'
import { SATURN_RINGS } from '@/lib/orrery/imagery'
import { MOON_ORBIT_POINTS, moonOrbit, type MoonOrbitKind } from '@/lib/orrery/moonOrbit'
import { moonScenePosition } from '@/lib/orrery/moonPlacement'
import { type MoonBody, moonRelative } from '@/lib/orrery/moonState'
import { BODY_HEX, HUD_HEX } from '@/lib/palette'

import { type NeonKit, type NeonPath } from './neonLines'

/**
 * With no planet focused, a planet's moons show once it draws at least this radius, px.
 * Measured on the 1440 px stage (2026-11-07): presets draw planets at 26 px at most (the
 * Sun preset's Jupiter); a focused planet draws at 42.
 */
export const MOON_SHOW_PX = 36
/** A moon's radius as a share of its planet's drawn radius (the renderer keeps a px floor). */
export const MOON_SHARE = 0.14

const PLANET_NAMES = new Set<string>(PLANETS)

/**
 * Whether a planet's moons are drawn. A focused planet shows only its own: with Mars
 * focused, Jupiter still draws 42 px (exaggerated radii against compressed distances),
 * and its moons would crowd the view. Otherwise: in view and big enough.
 */
export function moonsShown(
  parent: string,
  focus: string | null,
  parentRadiusPx: number,
  inView = true,
): boolean {
  if (focus !== null && PLANET_NAMES.has(focus)) return focus === parent
  return inView && parentRadiusPx >= MOON_SHOW_PX
}

/**
 * How far out the moon zone starts, in planet radii: Saturn's rings reach 2.4 of its
 * radii, so without this Enceladus would sit inside them (it is outside in reality).
 */
export function moonClearance(parent: PlanetName): number {
  return parent === 'Saturn' ? SATURN_RINGS.outerKm / SATURN_RINGS.saturnRadiusKm : 1
}

/** Where a planet is drawn this frame. */
export interface DrawnParent {
  position: Vector3
  /** Drawn radius, scene units (after the minimum on-screen size). */
  radius: number
  radiusPx: number
  /** On the stage (in front of the camera, inside the canvas). Defaults to true. */
  inView?: boolean
}

/** The fly-in's true scale for moons (#268). */
export interface MoonTruth {
  /** Scene units per au and per km at true scale. */
  readonly unitsPerAu: number
  readonly unitsPerKm: number
  /** A moon's true radius, km, or undefined when unknown (it is then not drawn). */
  readonly radiusKm: (body: MoonBody) => number | undefined
  /** How far the ease has gone from the orrery's placement to the true one, 0 to 1. */
  readonly share: number
}

export interface MoonMarker {
  key: string
  label: string
  parent: PlanetName
  mesh: Mesh
}

/**
 * A moon's orbit loop (#107): local points at unit radius, placed and scaled each frame.
 * Under the A1 style (#278) the Line2 of `neon`, else a LineLoop; `neon` says which, so
 * code past an `if (entry.neon)` sees the LineLoop without a cast (#378).
 */
type OrbitLoop =
  | { line: Object3D; neon: NeonPath }
  | { line: LineLoop<BufferGeometry, LineBasicMaterial>; neon: null }

type Entry = OrbitLoop & {
  body: MoonBody
  mesh: Mesh
  /** The date the loop was built for, and how it was made. */
  orbitJd: number
  orbitKind: MoonOrbitKind | null
  /** The loop's vertex the moon was on when it was built (#355). */
  headIndex: number
}

const ORIGIN = { x: 0, y: 0, z: 0 }

/** The loops' strength, as the planets' orbit treatment (below); A1 scales its glow by it. */
const MOON_LINE_OPACITY = 0.32

/** Free a moon's loop: the shared classic material is the layer's to dispose. */
function disposeLine(entry: Entry): void {
  if (entry.neon) entry.neon.dispose()
  else entry.line.geometry.dispose()
}

/**
 * Where a moon sits around its planet as drawn. Earth's Moon uses the Earth frame (#92),
 * the scale the L1/L2 craft and close approaches use, so their order on screen is true;
 * the others use the moons' own log scale. Both are linear in the radius.
 */
function placementFor(parent: PlanetName): typeof moonScenePosition {
  return parent === 'Earth' ? earthFramePosition : moonScenePosition
}

export class MoonLayer {
  readonly group = new Group()
  /** Moon orbit loops, which the renderer files with the planets' orbits (Orbits switch). */
  readonly orbits = new Group()
  private readonly entries = new Map<string, Entry>()
  private readonly geometry = new SphereGeometry(1, 16, 12)
  // Lit by the Sun's point light, so each moon shows its phase.
  private readonly material = new MeshLambertMaterial({
    color: new Color(BODY_HEX['Moon'] ?? HUD_HEX),
  })
  // The planets' orbit treatment (OrreryRenderer.buildScene): the body's colour, faint.
  private readonly lineMaterial = new LineBasicMaterial({
    color: new Color(BODY_HEX['Moon'] ?? HUD_HEX),
    transparent: true,
    opacity: MOON_LINE_OPACITY,
  })

  private readonly neonKit: NeonKit | null

  /** `neon` draws the loops as A1 lines (#278); without it they are today's 1 px loops. */
  constructor(neon?: NeonKit) {
    this.neonKit = neon ?? null
  }

  /** Replace the moons; meshes are reused by key. */
  setMoons(bodies: readonly MoonBody[]): void {
    const keep = new Set<string>()
    for (const body of bodies) {
      keep.add(body.key)
      const existing = this.entries.get(body.key)
      if (existing) {
        existing.body = body
        continue
      }
      const mesh = new Mesh(this.geometry, this.material)
      mesh.name = body.key
      mesh.visible = false
      this.group.add(mesh)
      // One fixed-size buffer per loop, rewritten in place: no geometry churn as it moves.
      const neon =
        this.neonKit?.create('moon', {
          color: new Color(BODY_HEX['Moon'] ?? HUD_HEX),
          opacity: MOON_LINE_OPACITY,
          capacity: MOON_ORBIT_POINTS + 1,
        }) ?? null
      let loop: OrbitLoop
      if (neon) loop = { line: neon.object, neon }
      else {
        const geometry = new BufferGeometry()
        geometry.setAttribute(
          'position',
          new Float32BufferAttribute(new Float32Array(MOON_ORBIT_POINTS * 3), 3),
        )
        loop = { line: new LineLoop(geometry, this.lineMaterial), neon: null }
      }
      const { line } = loop
      line.name = `${body.key}:orbit`
      line.visible = false
      this.orbits.add(line)
      this.entries.set(body.key, {
        body,
        mesh,
        ...loop,
        orbitJd: Number.NaN,
        orbitKind: null,
        headIndex: 0,
      })
    }
    for (const [key, entry] of this.entries) {
      if (keep.has(key)) continue
      this.group.remove(entry.mesh)
      this.orbits.remove(entry.line)
      disposeLine(entry)
      this.entries.delete(key)
    }
  }

  /** The Orbits switch. */
  setOrbitsVisible(on: boolean): void {
    this.orbits.visible = on
  }

  /** Rewrite a moon's loop for a date, at unit radius around the origin. */
  private buildOrbit(entry: Entry, jd: number): void {
    const orbit = moonOrbit(entry.body, jd)
    entry.orbitJd = jd
    entry.orbitKind = orbit?.kind ?? null
    if (!orbit) return
    entry.headIndex = orbit.headIndex
    if (entry.neon) {
      const flat: number[] = []
      for (const rel of orbit.points) {
        const p = placementFor(entry.body.parent)(ORIGIN, rel, 1)
        flat.push(p.x, p.y, p.z)
      }
      entry.neon.setPoints(flat, orbit.points.length, true)
      return
    }
    const loop = entry.line
    const attr = loop.geometry.getAttribute('position') as BufferAttribute
    orbit.points.forEach((rel, i) => {
      // Both placements are linear in the radius: at radius 1 around the origin, then
      // the line's position and scale put it around the planet as drawn.
      const p = placementFor(entry.body.parent)(ORIGIN, rel, 1)
      attr.setXYZ(i, p.x, p.y, p.z)
    })
    attr.needsUpdate = true
    loop.geometry.setDrawRange(0, orbit.points.length)
    loop.geometry.computeBoundingSphere()
  }

  /**
   * Place every moon for a date around its planet as drawn now. With `truth` (the fly-in,
   * #268) every moon with data is at its true place and size around its planet's true place,
   * whatever its planet's size on screen, and the loops are not drawn.
   */
  place(
    jd: number,
    parentOf: (name: PlanetName) => DrawnParent | null,
    focus: string | null,
    truth?: MoonTruth,
  ): void {
    if (truth && truth.share > 0) {
      this.placeTrue(jd, parentOf, truth, focus)
      return
    }
    for (const entry of this.entries.values()) {
      const { body, mesh, line } = entry
      const parent = parentOf(body.parent)
      const state =
        parent && moonsShown(body.parent, focus, parent.radiusPx, parent.inView ?? true)
          ? moonRelative(body, jd)
          : null
      mesh.visible = state !== null && parent !== null
      line.visible = false
      if (!state || !parent) continue
      const r = parent.radius * moonClearance(body.parent)
      const p = placementFor(body.parent)(parent.position, state.position, r)
      mesh.position.set(p.x, p.y, p.z)
      mesh.scale.setScalar(parent.radius * MOON_SHARE)
      // Rebuild the loop once the date has moved a grid step, so the moon stays on it.
      const step = body.periodDays / MOON_ORBIT_POINTS
      if (!(Math.abs(jd - entry.orbitJd) < step)) this.buildOrbit(entry, jd)
      line.visible = entry.orbitKind !== null
      // The A1 line is brightest at the moon: its vertex when built, carried on by the time
      // since (under one grid step, so the moon is never far from it).
      const head = (entry.headIndex + (jd - entry.orbitJd) / step) / MOON_ORBIT_POINTS
      entry.neon?.setPhase(((head % 1) + 1) % 1)
      line.position.copy(parent.position)
      line.scale.setScalar(r)
    }
  }

  private placeTrue(
    jd: number,
    parentOf: (name: PlanetName) => DrawnParent | null,
    truth: MoonTruth,
    focus: string | null,
  ): void {
    const s = truth.share
    for (const { body, mesh, line } of this.entries.values()) {
      line.visible = false
      const parent = parentOf(body.parent)
      const state = parent ? moonRelative(body, jd) : null
      const radiusKm = truth.radiusKm(body)
      // At true scale every moon with data shows; on the way there, as the orrery shows them.
      const shown =
        s >= 1 ||
        (parent !== null && moonsShown(body.parent, focus, parent.radiusPx, parent.inView ?? true))
      mesh.visible = shown && parent !== null && state !== null && radiusKm !== undefined
      if (!mesh.visible || !parent || !state || radiusKm === undefined) continue
      // Ecliptic au to scene (x, z, -y), at the scene's true units per au.
      const k = truth.unitsPerAu
      const p = state.position
      const trueAt = {
        x: parent.position.x + p.x * k,
        y: parent.position.y + p.z * k,
        z: parent.position.z - p.y * k,
      }
      const trueRadius = radiusKm * truth.unitsPerKm
      if (s >= 1) {
        mesh.position.set(trueAt.x, trueAt.y, trueAt.z)
        mesh.scale.setScalar(trueRadius)
        continue
      }
      // The fly-in's ease (#268): part way from the orrery's placement to the true one.
      const r = parent.radius * moonClearance(body.parent)
      const from = placementFor(body.parent)(parent.position, p, r)
      const fromRadius = parent.radius * MOON_SHARE
      mesh.position.set(
        from.x + (trueAt.x - from.x) * s,
        from.y + (trueAt.y - from.y) * s,
        from.z + (trueAt.z - from.z) * s,
      )
      mesh.scale.setScalar(fromRadius ** (1 - s) * trueRadius ** s)
    }
  }

  /** Moon loops drawn now (the Orbits switch included). */
  drawnOrbits(): number {
    if (!this.orbits.visible) return 0
    let n = 0
    for (const e of this.entries.values()) if (e.line.visible) n += 1
    return n
  }

  /** A moon's orbit loop, for tests and checks. */
  orbitLine(key: string): LineLoop<BufferGeometry, LineBasicMaterial> | undefined {
    const line = this.entries.get(key)?.line
    return line instanceof LineLoop
      ? (line as LineLoop<BufferGeometry, LineBasicMaterial>)
      : undefined
  }

  /** A moon's orbit loop whatever its style: the LineLoop, or under A1 the Line2. */
  orbitObject(key: string): Object3D | undefined {
    return this.entries.get(key)?.line
  }

  /** How a moon's loop was made: sampled from Horizons, or the osculating ellipse. */
  orbitKind(key: string): MoonOrbitKind | null {
    return this.entries.get(key)?.orbitKind ?? null
  }

  visible(): MoonMarker[] {
    const out: MoonMarker[] = []
    for (const { body, mesh } of this.entries.values()) {
      if (mesh.visible) out.push({ key: body.key, label: body.name, parent: body.parent, mesh })
    }
    return out
  }

  /** Every moon, drawn or not, to `fn`: a per-frame walk that allocates nothing (#360). */
  eachMoon(fn: (key: string, parent: PlanetName, mesh: Mesh) => void): void {
    for (const { body, mesh } of this.entries.values()) fn(body.key, body.parent, mesh)
  }

  /** Where a moon is drawn now, or null when it is hidden. */
  position(key: string): Vector3 | null {
    const e = this.entries.get(key)
    return e?.mesh.visible ? e.mesh.position.clone() : null
  }

  parentOf(key: string): PlanetName | undefined {
    return this.entries.get(key)?.body.parent
  }

  has(key: string): boolean {
    return this.entries.has(key)
  }

  dispose(): void {
    this.geometry.dispose()
    this.material.dispose()
    for (const e of this.entries.values()) disposeLine(e)
    this.lineMaterial.dispose()
  }
}
