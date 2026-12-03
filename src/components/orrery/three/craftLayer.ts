/**
 * Spacecraft in the orrery (#93): one cyan silhouette per craft (cyan is for spacecraft
 * only, palette.ts; the outlines are #115's), placed from JPL Horizons samples, and the
 * selected craft's whole-mission trajectory (spec Part 14): the past solid, the future
 * dashed. A craft with no sample covering the date is hidden, never extrapolated.
 */
import {
  type BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineSegments,
  type Object3D,
  Sprite,
  SpriteMaterial,
  type Texture,
  Vector3,
} from 'three'

import { craftModelFor, type SilhouetteKey } from '@/lib/orrery/craftModels'
import { stateAt, trajectoryPoints } from '@/lib/orrery/ephemeris'
import type { Vec3 } from '@/lib/orrery/scale'
import { ISS_HEX } from '@/lib/palette'
import type { OrreryBodyGroup, OrreryTrack } from '@/schemas/orreryBodies'

import { type CraftFilter, DEFAULT_CRAFT_FILTER } from '../craftFilter'
import { silhouetteTexture } from './craftSilhouettes'
import { Brighten, type NeonKit, type NeonPath } from './neonLines'

const TRAJECTORY_PAST_OPACITY = 0.6
const TRAJECTORY_FUTURE_OPACITY = 0.5
const TRAJECTORY_DASH = 0.18
const TRAJECTORY_GAP = 0.12

interface CraftEntry {
  key: string
  label: string
  naifId: string
  group: OrreryBodyGroup
  track: OrreryTrack
  mesh: Sprite
  /** Drawn now (data covers the date and the filter passes), model or silhouette. */
  on: boolean
  /** Sampled position now (au), or null when no data covers the date. */
  helio: Vec3 | null
  stalk: Stalk
}

/** A craft's line to the ecliptic and the tick where it lands (#93). */
interface Stalk {
  north: Line
  south: Line
  tick: LineSegments
  /** Craft end and plane end, scene space. */
  top: Vector3
  foot: Vector3
}

/**
 * The drawn whole-mission trajectory. `neon` says which lines draw it, so code past an
 * `if (t.neon)` sees the classic `Line`s without a cast (#378).
 */
type Trajectory = {
  /** Points drawn each side of the split, kept for the checks (the A1 lines have no drawRange). */
  counts: { past: number; future: number }
  jds: number[]
  /** The path's points, au, kept so the fly-in's ease can re-place them each frame. */
  points: readonly Vec3[]
} & (
  | {
      past: Object3D
      future: Object3D
      /** The A1 style's lines (#278), when it draws the path; `past` and `future` are theirs. */
      neon: { past: NeonPath; future: NeonPath }
    }
  | {
      past: Line<BufferGeometry, LineBasicMaterial>
      future: Line<BufferGeometry, LineBasicMaterial>
      neon: null
    }
)

/** What a test (or the renderer) can see of a craft's stalk. */
export interface StalkView {
  visible: boolean
  south: boolean
  top: Vector3
  foot: Vector3
}

/**
 * A craft's silhouette is this many px across at any distance (#115). The #107 sphere
 * dots needed a 3-5 px clamp (Psyche drew 20 px across beside Mars); an icon is a
 * fixed size: big enough to read its shape, never a disc.
 */
export const CRAFT_ICON_PX = 18

/** A craft sprite's scale, scene units, at `unitsPerPx` scene units per px. */
export function craftIconScale(unitsPerPx: number): number {
  return CRAFT_ICON_PX * unitsPerPx
}

const GENERIC: SilhouetteKey = 'dscovr'

/** A stalk is drawn only for craft more than this far off the ecliptic, au. */
export const STALK_MIN_OFFSET_AU = 1
/** Tick half-size as a share of the foot's distance from the Sun, scene units (min 0.05). */
const TICK_SHARE = 0.025

export interface CraftMarker {
  key: string
  label: string
  naifId: string
  group: OrreryBodyGroup
  mesh: Sprite
  /** Distance from the Sun now, au. */
  sunAu: number
}

/** Only these categories are drawn as craft; Earth and the Moon are handled elsewhere. */
const isCraft = (t: OrreryTrack) => t.category === 'spacecraft' || t.category === 'space_telescope'

export class CraftLayer {
  readonly markers = new Group()
  readonly paths = new Group()
  /** Out-of-plane stalks (#93), shown and hidden with the Orbits switch. */
  readonly stalks = new Group()
  private readonly entries = new Map<string, CraftEntry>()
  /** One material (and texture) per silhouette, shared by craft of the same design. */
  private readonly materials = new Map<SilhouetteKey, SpriteMaterial>()
  private readonly stalkMaterial = new LineBasicMaterial({
    color: new Color(ISS_HEX),
    transparent: true,
    opacity: 0.32,
  })
  private readonly stalkSouthMaterial = new LineDashedMaterial({
    color: new Color(ISS_HEX),
    transparent: true,
    opacity: 0.32,
    dashSize: 0.12,
    gapSize: 0.1,
  })
  private filter: CraftFilter = DEFAULT_CRAFT_FILTER
  /** The craft drawn as a 3D model now (#115): its silhouette steps aside. */
  private modelKey: string | null = null
  private dsnIds: ReadonlySet<string> = new Set()
  private trajectoryKey: string | null = null
  private trajectory: Trajectory | null = null

  private readonly toScene: (pos: Vec3) => Vector3
  private readonly neonKit: NeonKit | null
  /** The drawn path's brightening: once when its craft is chosen, then it holds (#278). */
  private trajectoryBrighten = new Brighten()

  /** `neon` draws the path as A1 lines (#278); without it, today's 1 px lines. */
  constructor(toScene: (pos: Vec3) => Vector3, neon?: NeonKit) {
    this.toScene = toScene
    this.neonKit = neon ?? null
  }

  /** Replace the craft from a new payload; markers are reused by id. */
  setTracks(tracks: readonly OrreryTrack[]): void {
    const keep = new Set<string>()
    for (const track of tracks) {
      if (!isCraft(track)) continue
      keep.add(track.id)
      const existing = this.entries.get(track.id)
      if (existing) {
        existing.track = track
        continue
      }
      const silhouette = craftModelFor(track.naifId)?.silhouette ?? GENERIC
      const mesh = new Sprite(this.materialFor(silhouette))
      mesh.userData['silhouette'] = silhouette
      mesh.name = track.id
      mesh.visible = false
      this.markers.add(mesh)
      const stalk = this.makeStalk()
      this.stalks.add(stalk.north, stalk.south, stalk.tick)
      this.entries.set(track.id, {
        key: track.id,
        label: track.name,
        naifId: track.naifId,
        group: track.group,
        track,
        mesh,
        on: false,
        helio: null,
        stalk,
      })
    }
    for (const [key, entry] of this.entries) {
      if (keep.has(key)) continue
      this.markers.remove(entry.mesh)
      this.stalks.remove(entry.stalk.north, entry.stalk.south, entry.stalk.tick)
      for (const line of [entry.stalk.north, entry.stalk.south, entry.stalk.tick]) {
        line.geometry.dispose()
      }
      this.entries.delete(key)
    }
    this.rebuildTrajectory()
  }

  private materialFor(key: SilhouetteKey): SpriteMaterial {
    const existing = this.materials.get(key)
    if (existing) return existing
    const map: Texture | null = silhouetteTexture(key)
    const material = new SpriteMaterial({
      map,
      // The silhouette is drawn in cyan already; without one (no 2D canvas) the plain
      // sprite takes the colour itself.
      color: map ? new Color(1, 1, 1) : new Color(ISS_HEX),
      transparent: true,
      depthWrite: false,
    })
    this.materials.set(key, material)
    return material
  }

  setFilter(filter: CraftFilter): void {
    this.filter = filter
  }

  setDsnIds(ids: ReadonlySet<string>): void {
    this.dsnIds = ids
  }

  private passes(entry: CraftEntry): boolean {
    const g = entry.group
    const groupOn = g === 'deep-space' || g === 'mission' || g === 'l1' ? this.filter[g] : false
    return groupOn && (!this.filter.dsnOnly || this.dsnIds.has(entry.naifId))
  }

  private makeStalk(): Stalk {
    const line = (material: LineBasicMaterial | LineDashedMaterial) => {
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(6), 3))
      const l = new Line(geometry, material)
      l.visible = false
      return l
    }
    const tickGeometry = new BufferGeometry()
    tickGeometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(12), 3))
    const tick = new LineSegments(tickGeometry, this.stalkMaterial)
    tick.visible = false
    return {
      north: line(this.stalkMaterial),
      south: line(this.stalkSouthMaterial),
      tick,
      top: new Vector3(),
      foot: new Vector3(),
    }
  }

  /** Point a craft's stalk from its marker straight to the ecliptic (scene y = 0). */
  private placeStalk(entry: CraftEntry): void {
    const { stalk, helio, mesh } = entry
    const show = entry.on && helio !== null && Math.abs(helio.z) > STALK_MIN_OFFSET_AU
    const south = helio !== null && helio.z < 0
    stalk.north.visible = show && !south
    stalk.south.visible = show && south
    stalk.tick.visible = show
    if (!show) return
    stalk.top.copy(mesh.position)
    stalk.foot.set(mesh.position.x, 0, mesh.position.z)
    const line = south ? stalk.south : stalk.north
    const pos = line.geometry.getAttribute('position') as BufferAttribute
    pos.setXYZ(0, stalk.top.x, stalk.top.y, stalk.top.z)
    pos.setXYZ(1, stalk.foot.x, stalk.foot.y, stalk.foot.z)
    pos.needsUpdate = true
    line.geometry.computeBoundingSphere()
    if (south) line.computeLineDistances()
    // A small cross where the stalk lands, in the plane.
    const s = Math.max(0.05, TICK_SHARE * Math.hypot(stalk.foot.x, stalk.foot.z))
    const t = stalk.tick.geometry.getAttribute('position') as BufferAttribute
    const { x, z } = stalk.foot
    t.setXYZ(0, x - s, 0, z)
    t.setXYZ(1, x + s, 0, z)
    t.setXYZ(2, x, 0, z - s)
    t.setXYZ(3, x, 0, z + s)
    t.needsUpdate = true
    stalk.tick.geometry.computeBoundingSphere()
  }

  /** The Orbits switch hides the stalks with the orbit lines. */
  setStalksVisible(on: boolean): void {
    this.stalks.visible = on
  }

  /** A craft's stalk, for tests and checks. */
  stalkFor(key: string): StalkView | undefined {
    const e = this.entries.get(key)
    if (!e) return undefined
    const { stalk } = e
    return {
      visible: stalk.north.visible || stalk.south.visible,
      south: stalk.south.visible,
      top: stalk.top.clone(),
      foot: stalk.foot.clone(),
    }
  }

  /** Move every craft to a Julian date; hide those with no data or filtered out. */
  place(jd: number): void {
    for (const entry of this.entries.values()) {
      const s = stateAt(entry.track, jd)
      entry.helio = s ? s.position : null
      entry.on = s !== null && this.passes(entry)
      entry.mesh.visible = entry.on && entry.key !== this.modelKey
      if (s) entry.mesh.position.copy(this.toScene(s.position))
      this.placeStalk(entry)
    }
    this.updateSplit(jd)
    if (this.trails.length > 0) this.updateTrails(jd)
  }

  /**
   * Move drawn craft into the Earth frame (#92): `move` gets each one's sampled
   * heliocentric position and returns its scene position, or null to leave it where
   * `place` put it (anything not near Earth).
   */
  placeNear(move: (helio: Vec3) => Vector3 | null): void {
    for (const e of this.entries.values()) {
      if (!e.on || !e.helio) continue
      const p = move(e.helio)
      if (p) e.mesh.position.copy(p)
    }
  }

  /** The craft whose 3D model is drawn now, or null: its silhouette steps aside (#115). */
  setModelKey(key: string | null): void {
    if (key === this.modelKey) return
    this.modelKey = key
    for (const e of this.entries.values()) e.mesh.visible = e.on && e.key !== key
  }

  /** A craft's NAIF id, or null for an unknown key. */
  naifIdOf(key: string): string | null {
    return this.entries.get(key)?.naifId ?? null
  }

  /** A drawn craft's sampled position now, heliocentric ecliptic au, or null. */
  helioOf(key: string): Vec3 | null {
    const e = this.entries.get(key)
    return e?.on ? e.helio : null
  }

  /** The craft drawn now, as a model or a silhouette. */
  visible(): CraftMarker[] {
    const out: CraftMarker[] = []
    for (const e of this.entries.values()) {
      if (!e.on || !e.helio) continue
      out.push({
        key: e.key,
        label: e.label,
        naifId: e.naifId,
        group: e.group,
        mesh: e.mesh,
        sunAu: Math.hypot(e.helio.x, e.helio.y, e.helio.z),
      })
    }
    return out
  }

  /** Every craft, drawn or not, to `fn`: a per-frame walk that allocates nothing (#360). */
  eachCraft(fn: (key: string, mesh: Sprite) => void): void {
    for (const e of this.entries.values()) fn(e.key, e.mesh)
  }

  /** Where a craft is drawn now, or null when it is hidden. */
  position(key: string): Vector3 | null {
    const e = this.entries.get(key)
    return e?.on ? e.mesh.position.clone() : null
  }

  has(key: string): boolean {
    return this.entries.has(key)
  }

  /** Draw (or stop drawing) a craft's whole-mission trajectory. */
  setTrajectory(key: string | null): void {
    if (key === this.trajectoryKey) return
    this.trajectoryKey = key
    // A new choice brightens once; the rebuilds at the fly-in's ends keep the state.
    this.trajectoryBrighten = new Brighten()
    this.rebuildTrajectory()
  }

  /**
   * Move the drawn trajectory to the current scale in place: the fly-in's ease calls this
   * each frame (#268), so it rewrites the two lines' points rather than making new ones.
   * With nothing drawn yet, a full rebuild.
   */
  retraceTrajectory(): void {
    const t = this.trajectory
    if (!t) {
      this.rebuildTrajectory()
      return
    }
    if (t.neon) {
      const flat = this.flatPoints(t.points)
      t.neon.past.setPoints(flat)
      t.neon.future.setPoints(flat)
      return
    }
    const pastLine = t.past
    const futureLine = t.future
    const past = pastLine.geometry.getAttribute('position') as BufferAttribute
    const future = futureLine.geometry.getAttribute('position') as BufferAttribute
    t.points.forEach((p, i) => {
      const v = this.toScene(p)
      past.setXYZ(i, v.x, v.y, v.z)
      future.setXYZ(i, v.x, v.y, v.z)
    })
    past.needsUpdate = true
    future.needsUpdate = true
    pastLine.geometry.computeBoundingSphere()
    futureLine.geometry.computeBoundingSphere()
    futureLine.computeLineDistances()
  }

  /** The path's points in scene units, in a buffer kept between calls (the fly-in's ease asks every frame). */
  private flat = new Float32Array(0)

  private flatPoints(points: readonly Vec3[]): Float32Array {
    if (this.flat.length !== points.length * 3) this.flat = new Float32Array(points.length * 3)
    const flat = this.flat
    points.forEach((p, i) => {
      const v = this.toScene(p)
      flat[i * 3] = v.x
      flat[i * 3 + 1] = v.y
      flat[i * 3 + 2] = v.z
    })
    return flat
  }

  /** Re-place the trajectory through the current scale (call on a scale-mode change). */
  rebuildTrajectory(): void {
    this.disposeTrajectory()
    const entry = this.trajectoryKey ? this.entries.get(this.trajectoryKey) : undefined
    if (!entry) return
    const points = trajectoryPoints(entry.track)
    if (points.length < 2) return
    const flat = this.flatPoints(points)
    const jds = points.map((p) => p.jd)
    const color = new Color(ISS_HEX)
    if (this.neonKit) {
      const past = this.neonKit.create('trail', {
        color,
        opacity: TRAJECTORY_PAST_OPACITY,
        capacity: points.length,
      })
      const future = this.neonKit.create('future', {
        color,
        opacity: TRAJECTORY_FUTURE_OPACITY,
        dash: { size: TRAJECTORY_DASH, gap: TRAJECTORY_GAP },
        capacity: points.length,
      })
      past.setPoints(flat)
      future.setPoints(flat)
      past.object.name = 'trajectory-past'
      future.object.name = 'trajectory-future'
      this.paths.add(past.object, future.object)
      this.trajectory = {
        past: past.object,
        future: future.object,
        neon: { past, future },
        counts: { past: points.length, future: points.length },
        jds,
        points,
      }
      return
    }
    const pastGeometry = new BufferGeometry()
    pastGeometry.setAttribute('position', new Float32BufferAttribute(flat, 3))
    const futureGeometry = new BufferGeometry()
    futureGeometry.setAttribute('position', new Float32BufferAttribute(flat, 3))
    const past = new Line(
      pastGeometry,
      new LineBasicMaterial({ color, transparent: true, opacity: TRAJECTORY_PAST_OPACITY }),
    )
    const future = new Line(
      futureGeometry,
      new LineDashedMaterial({
        color,
        dashSize: TRAJECTORY_DASH,
        gapSize: TRAJECTORY_GAP,
        transparent: true,
        opacity: TRAJECTORY_FUTURE_OPACITY,
      }),
    )
    future.computeLineDistances()
    past.name = 'trajectory-past'
    future.name = 'trajectory-future'
    this.paths.add(past, future)
    this.trajectory = {
      past,
      future,
      neon: null,
      counts: { past: points.length, future: points.length },
      jds,
      points,
    }
  }

  /** Split the path at the sim date: solid behind it, dashed ahead. */
  private updateSplit(jd: number): void {
    const t = this.trajectory
    if (!t) return
    let k = 0
    while (k < t.jds.length && (t.jds[k] ?? Infinity) <= jd) k += 1
    const n = t.jds.length
    const from = Math.max(0, k - 1)
    t.counts = { past: k, future: n - from }
    if (t.neon) {
      // One vertex's place along the path is its index over the last index.
      const place = (i: number) => (n > 1 ? i / (n - 1) : 0)
      t.neon.past.setDrawCount(k)
      t.neon.past.setHead(place(Math.max(0, k - 1)))
      // Instancing cannot start part way in: the part behind the split is trimmed instead.
      t.neon.future.setFrom(place(from))
      return
    }
    t.past.geometry.setDrawRange(0, k)
    t.future.geometry.setDrawRange(from, n - from)
  }

  /**
   * Step the A1 path's one-time brightening (#278): true while it eases, so the renderer
   * asks for frames only then. The path drawn is the chosen craft's, so it is always chosen.
   */
  styleNeon(now: number, reducedMotion: boolean): boolean {
    const t = this.trajectory
    if (!t?.neon) return false
    const value = this.trajectoryBrighten.step(true, now, reducedMotion)
    t.neon.past.setBrighten(value)
    t.neon.future.setBrighten(value)
    return this.trajectoryBrighten.easing
  }

  /** For the e2e checks: how many points each half of the path draws. */
  trajectoryCounts(): { past: number; future: number } | null {
    const t = this.trajectory
    if (!t) return null
    if (t.neon) return { ...t.counts }
    return {
      past: t.past.geometry.drawRange.count,
      future: t.future.geometry.drawRange.count,
    }
  }

  private disposeTrajectory(): void {
    const t = this.trajectory
    if (!t) return
    for (const line of [t.past, t.future]) this.paths.remove(line)
    if (t.neon) {
      t.neon.past.dispose()
      t.neon.future.dispose()
    } else {
      for (const line of [t.past, t.future]) {
        line.geometry.dispose()
        line.material.dispose()
      }
    }
    this.trajectory = null
  }

  /** The opening's trails (#280): craft paths drawn out behind the craft as the clock runs. */
  private trails: { path: NeonPath; jds: number[]; drawn: number }[] = []

  /**
   * Draw the past of these craft's paths as trails (the redesign's opening sweep, #280), or
   * none. A1 lines only: the preview is the only caller. Each reveals as the sim date passes
   * its points (`place` moves the head), the same path the chosen craft's trajectory draws.
   */
  setTrails(keys: readonly string[]): void {
    for (const t of this.trails) {
      this.paths.remove(t.path.object)
      t.path.dispose()
    }
    this.trails = []
    const kit = this.neonKit
    if (!kit) return
    for (const key of keys) {
      const entry = this.entries.get(key)
      const points = entry ? trajectoryPoints(entry.track) : []
      if (points.length < 2) continue
      const path = kit.create('trail', {
        color: new Color(ISS_HEX),
        opacity: TRAJECTORY_PAST_OPACITY,
        capacity: points.length,
      })
      path.setPoints(this.flatPoints(points))
      path.setDrawCount(0)
      path.object.name = `opening-trail-${key}`
      this.paths.add(path.object)
      this.trails.push({ path, jds: points.map((p) => p.jd), drawn: 0 })
    }
  }

  /** The opening's trails now, "drawn trails:points drawn" (the e2e hook `data-orrery-trails`). */
  trailStats(): string {
    let drawn = 0
    for (const t of this.trails) drawn += t.drawn
    return `${String(this.trails.length)}:${String(drawn)}`
  }

  private updateTrails(jd: number): void {
    for (const t of this.trails) {
      let k = 0
      while (k < t.jds.length && (t.jds[k] ?? Infinity) <= jd) k += 1
      t.drawn = k
      t.path.setDrawCount(k)
      t.path.setHead(t.jds.length > 1 ? Math.max(0, k - 1) / (t.jds.length - 1) : 0)
    }
  }

  dispose(): void {
    this.disposeTrajectory()
    this.setTrails([])
    for (const e of this.entries.values()) {
      for (const line of [e.stalk.north, e.stalk.south, e.stalk.tick]) line.geometry.dispose()
    }
    for (const material of this.materials.values()) {
      material.map?.dispose()
      material.dispose()
    }
    this.stalkMaterial.dispose()
    this.stalkSouthMaterial.dispose()
  }
}
