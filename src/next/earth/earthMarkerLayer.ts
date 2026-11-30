/**
 * The Earth stop's markers, drawn on the orrery's own Earth (#283, ADR 0040 option B).
 *
 * The globe's own `GlobeLayerObjects` builds the objects (quake spikes, fires, the ISS and its
 * trail, tracked satellites with nameplates, events, alerts, the aurora and its reach lines); this
 * class only parents them to the orrery's Earth skin and keeps them current. It runs in the
 * orrery's one WebGL context and asks for no frame of its own: the renderer calls `frame` while it
 * draws (`OrreryRenderer.setEarthHook`), so `schedule()` stays the only place a frame is requested.
 *
 * It also works out where each marker is on the page every frame, for the focusable overlay that
 * gives keyboard and screen-reader users the markers (`EarthMarkerOverlay.tsx`).
 */
import { type Camera, Matrix4, type Mesh, Vector3 } from 'three'

import type { GlobeLayerObjects } from '@/components/globe/three/layers'
import type { EarthFrame } from '@/components/orrery/three/earthHook'
import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'
import { isOccluded } from '@/lib/globe3d'
import { type LayerInput, type LayerPlan, planLayers } from '@/lib/globeLayers'

import { setEarthFacing } from './earthFacing'

/** One marker a visitor can reach without a pointer. */
export interface Focusable {
  key: string
  label: string
  /** Where it is, in Earth's own space (radius 1). */
  local: [number, number, number]
}

/** Where a focusable is on the page now, in CSS pixels from the canvas's top left. */
export interface Placed {
  key: string
  x: number
  y: number
  /** On the near side of Earth, inside the canvas, and Earth is drawn. */
  visible: boolean
}

export interface EarthMarkerCallbacks {
  /** The list of focusable markers changed (a feed polled). */
  items: (items: readonly Focusable[]) => void
  /** Every drawn frame: where each one is. Write to the DOM, never to React state. */
  placed: (placed: readonly Placed[]) => void
}

/**
 * The markers the overlay offers, in the order a keyboard visitor meets them: the ISS and the
 * tracked satellites, then GDACS alerts, natural events and fireballs, then quakes strongest first (a spike's
 * height grows with magnitude). Keys name the plan's own indexes, so they do not move with the order.
 */
export function focusablesOf(plan: LayerPlan): Focusable[] {
  const quakes = plan.spikes
    .map((s, i) => ({
      height: s.height,
      item: {
        key: `quake:${String(i)}`,
        label: s.label,
        local: [
          s.base[0] * (1 + s.height),
          s.base[1] * (1 + s.height),
          s.base[2] * (1 + s.height),
        ] as [number, number, number],
      },
    }))
    .sort((a, b) => b.height - a.height)
    .map((q) => q.item)
  const counts = new Map<string, number>()
  const marked: Record<string, Focusable[]> = {
    satellites: [],
    disasters: [],
    events: [],
    fireballs: [],
  }
  for (const m of plan.markers) {
    const list = marked[m.layer]
    if (!list) continue
    const n = counts.get(m.layer) ?? 0
    counts.set(m.layer, n + 1)
    list.push({ key: `${m.layer}:${String(n)}`, label: m.label, local: m.position })
  }
  const iss: Focusable[] = plan.iss
    ? [{ key: 'iss', label: 'International Space Station', local: plan.iss.position }]
    : []
  return [
    ...iss,
    ...(marked['satellites'] ?? []),
    ...(marked['disasters'] ?? []),
    ...(marked['events'] ?? []),
    ...(marked['fireballs'] ?? []),
    ...quakes,
  ]
}

const sameList = (a: readonly unknown[], b: readonly unknown[]) => a === b

const IDENTITY = new Matrix4()

/**
 * The longitude under the camera, degrees east, from the camera's place in Earth's space (the
 * globe's own axes: `latLonToVec3`). Written out here, not imported from `lib/globe3d`: that
 * module is in the page's first load, and a new export used only by this lazy chunk would be kept
 * in it.
 */
export const facingLon = ([x, , z]: readonly [number, number, number]): number =>
  (Math.atan2(-z, x) * 180) / Math.PI

export class EarthMarkerLayer {
  private readonly objects: GlobeLayerObjects
  private readonly overlayLayer: number
  private skin: Mesh | null = null
  private pending: LayerInput | null = null
  private last: LayerInput | null = null
  private focusables: Focusable[] = []
  private placed: Placed[] = []
  private disposed = false
  private readonly world = new Vector3()
  private readonly cameraLocal = new Vector3()
  private readonly cam: [number, number, number] = [0, 0, 0]
  private camera: Camera | null = null

  private readonly renderer: OrreryRenderer
  private readonly callbacks: EarthMarkerCallbacks

  /**
   * `objects` and `overlayLayer` come from the globe's chunk (`GlobeLayerObjects` and
   * `OVERLAY_LAYER`), loaded by the caller: this file imports them as types only, so it shares no
   * code with the classic globe's chunk.
   */
  constructor(
    renderer: OrreryRenderer,
    objects: GlobeLayerObjects,
    overlayLayer: number,
    callbacks: EarthMarkerCallbacks,
  ) {
    this.renderer = renderer
    this.objects = objects
    this.overlayLayer = overlayLayer
    this.callbacks = callbacks
    renderer.setEarthHook(this.frame)
  }

  /** The feeds changed: rebuild what moved. Applied at once, or when Earth's skin exists. */
  update(input: LayerInput): void {
    if (this.disposed) return
    this.pending = input
    if (this.skin) this.apply()
  }

  private apply(): void {
    const cur = this.pending
    if (!cur) return
    this.pending = null
    const prev = this.last
    const plan = planLayers(cur)
    const staticChanged =
      !prev ||
      !sameList(prev.quakes, cur.quakes) ||
      !sameList(prev.fires, cur.fires) ||
      !sameList(prev.events, cur.events) ||
      !sameList(prev.disasters, cur.disasters) ||
      !sameList(prev.aurora, cur.aurora) ||
      prev.auroraReach !== cur.auroraReach
    const satellitesChanged = !prev || !sameList(prev.satellites, cur.satellites)
    if (staticChanged || (satellitesChanged && !this.objects.moveSpacecraft(plan))) {
      this.objects.buildStatic(plan)
    }
    this.objects.updateIss(plan)
    this.last = cur
    const next = focusablesOf(plan)
    // The list changes with a feed, not with every ISS tick: tell the page only when it does.
    if (this.changed(next)) {
      this.focusables = next
      this.placed = next.map((f) => ({ key: f.key, x: 0, y: 0, visible: false }))
      this.callbacks.items(next)
    } else {
      this.focusables = next
    }
    this.renderer.invalidate()
  }

  private changed(next: readonly Focusable[]): boolean {
    const now = this.focusables
    return (
      now.length !== next.length ||
      next.some((f, i) => {
        const cur = now[i]
        return !cur || cur.key !== f.key || cur.label !== f.label
      })
    )
  }

  /** Runs inside the renderer's draw, once per drawn frame, before the draw. */
  private readonly frame = (f: EarthFrame): void => {
    const skin = f.skin
    if (this.disposed || !skin) return
    if (this.skin !== skin) {
      // Earth's skin was rebuilt (a context restore, a new renderer): the markers move to the new
      // one, and the old skin keeps nothing.
      this.skin?.remove(this.objects.group)
      this.skin = skin
      skin.add(this.objects.group)
      this.camera = f.camera
      // The glyph sprites sit on their own layer so the globe's bloom pass can skip them; the
      // orrery has no bloom pass, so its camera just has to see that layer.
      f.camera.layers.enable(this.overlayLayer)
      this.apply()
    }
    if (!skin.visible) {
      this.hideAll()
      return
    }
    this.objects.setPixelScale(f.pixelScale)
    this.objects.setResolution(f.width)
    skin.updateWorldMatrix(true, false)
    this.cameraLocal.copy(f.camera.position)
    skin.worldToLocal(this.cameraLocal)
    const cam = this.cam
    cam[0] = this.cameraLocal.x
    cam[1] = this.cameraLocal.y
    cam[2] = this.cameraLocal.z
    // Plates hide behind the limb before the draw (#60): their sprites skip the depth test.
    this.objects.updateOcclusion(IDENTITY, cam)
    setEarthFacing(facingLon(cam))
    this.place(f, skin, cam)
  }

  private place(f: EarthFrame, skin: Mesh, cam: [number, number, number]): void {
    const out = this.placed
    for (let i = 0; i < this.focusables.length; i += 1) {
      const item = this.focusables[i]
      const slot = out[i]
      if (!item || !slot) continue
      this.world.set(item.local[0], item.local[1], item.local[2])
      const hidden = isOccluded(item.local, cam)
      this.world.applyMatrix4(skin.matrixWorld).project(f.camera)
      slot.x = ((this.world.x + 1) / 2) * f.width
      slot.y = ((1 - this.world.y) / 2) * f.height
      slot.visible =
        !hidden &&
        this.world.z < 1 &&
        slot.x >= 0 &&
        slot.x <= f.width &&
        slot.y >= 0 &&
        slot.y <= f.height
    }
    this.callbacks.placed(out)
  }

  private hideAll(): void {
    for (const slot of this.placed) slot.visible = false
    this.callbacks.placed(this.placed)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.renderer.setEarthHook(null)
    this.skin?.remove(this.objects.group)
    // The layer this enabled on the camera in `frame()`: nothing else draws on it.
    this.camera?.layers.disable(this.overlayLayer)
    this.objects.dispose()
    this.skin = null
    this.camera = null
  }
}
