/**
 * The three.js globe (ROCI v2, #46/#47). Imperative, not React: the frame loop never
 * touches React state. Loaded only through a dynamic import from GlobeHost, so
 * three.js stays out of the entry chunk (scripts/check-bundle.mjs enforces it).
 *
 * Lifecycle: create() loads textures and builds the scene; attach()/detach() move
 * the canvas without losing the GPU context (so Earth/Sun/Sky switches don't churn
 * contexts); dispose() releases everything the spike leaked.
 */
import {
  AdditiveBlending,
  BackSide,
  type BufferGeometry,
  Group,
  type Material,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three'

import {
  type EarthTextureSet,
  facingLongitude,
  GLOBE_SPIN_DEG_PER_SEC,
  isSurfaceVisible,
  rotationForFacing,
  sunDirection,
  terminatorFacing,
} from '@/lib/globe3d'
import { layerCounts, type LayerInput, planLayers } from '@/lib/globeLayers'
import { GLOBE_GRADE, hexToLinear, ISS_HEX } from '@/lib/palette'

import { SelectiveBloom } from './bloom'
import { BLOOM_LAYER, GlobeLayerObjects, OVERLAY_LAYER } from './layers'

// The Earth stop (#283) draws these markers on the orrery's Earth. It reaches them through this
// chunk, not `layers.ts` itself: a second importer would split `layers.ts` into a file of its own
// that the classic Earth console then fetches too.
export { GlobeLayerObjects, OVERLAY_LAYER }
import {
  atmosphereFragment,
  atmosphereVertex,
  earthBloomFragment,
  earthFragment,
  earthVertex,
} from './shaders'

/** Layers that rebuild when their contents change. Satellites move in place instead. */
const STATIC_KEYS = [
  'events',
  'quakes',
  'fires',
  'fireballs',
  'launches',
  'disasters',
  'aurora',
] as const

/**
 * Same items in the same order. App re-renders at 5 Hz and hands over fresh arrays
 * (a new `[]` for every layer that's off), so array identity alone rebuilt every
 * marker five times a second (#60).
 */
function sameItems(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a === b || (a.length === b.length && a.every((item, i) => item === b[i]))
}

/** A focusable item's position on the canvas this frame (CSS px from the top left). */
export interface ProjectedItem {
  layer: 'events' | 'quakes'
  index: number
  x: number
  y: number
  /** False when the item is behind the Earth's limb. */
  visible: boolean
}

/** The slice of WebGLRenderer the globe uses; tests pass a fake. */
export interface WebGLRendererLike {
  domElement: HTMLCanvasElement
  setPixelRatio(ratio: number): void
  setSize(width: number, height: number, updateStyle?: boolean): void
  render(scene: Scene, camera: PerspectiveCamera): void
  /** The overlay pass draws over the bloom without clearing (#50). */
  autoClear?: boolean | undefined
  dispose(): void
  forceContextLoss(): void
  capabilities: { getMaxAnisotropy(): number }
}

/** The high tier's bloom post-process (#50); tests pass a fake, since it needs a GPU. */
export interface BloomLike {
  /** Adds the glow onto the canvas; call right after the scene is drawn. */
  render(): void
  /** Device pixels. */
  setSize(width: number, height: number): void
  dispose(): void
}

export interface RendererDeps {
  createRenderer: () => WebGLRendererLike
  loadTexture: (url: string) => Promise<Texture>
  requestFrame: (cb: (t: number) => void) => number
  cancelFrame: (id: number) => void
  /** Only called when options.bloom is on. Width and height are device pixels. */
  createBloom?: (
    renderer: WebGLRendererLike,
    scene: Scene,
    camera: PerspectiveCamera,
    width: number,
    height: number,
  ) => BloomLike
  /**
   * Calls back with whether the canvas is on screen; returns a function that stops
   * watching (#84). The default wraps IntersectionObserver.
   */
  observeVisibility?: (el: Element, cb: (visible: boolean) => void) => () => void
}

export interface GlobeRendererOptions {
  size: number
  /** Drawn first; create() resolves once this pair is in. */
  textures: EarthTextureSet
  /** High tier (#85): a larger pair loaded after the first one and swapped in. */
  upgrade?: EarthTextureSet | undefined
  dprCap: number
  reducedMotion: boolean
  /** Copper grade on; the ORBIT tracking view turns it off. */
  warm: boolean
  showTerminator?: boolean | undefined
  /** Longitude to open on; defaults to the evening terminator (#62). Tests pin it. */
  startFacing?: number | undefined
  /** High tier: selective bloom. Low tier (phones, weak GPUs): additive sprites (#50). */
  bloom?: boolean | undefined
  onContextLost?: (() => void) | undefined
}

/** Shared with the SVG globe, so the crossfade does not jump (#62). */
const DEGREES_PER_MS = GLOBE_SPIN_DEG_PER_SEC / 1000
const CAMERA_DISTANCE = 4.1
const SUN_REFRESH_MS = 60_000
/**
 * Least time between drawn frames while spinning (#84): about 30 fps. Not 33.3, because
 * on a 60 Hz display the second frame lands at 33.3 ms give or take jitter, and a
 * slightly early one would be skipped down to 20 fps. At 3.4 deg/s the edge moves
 * under a pixel per frame, so the spin looks the same.
 */
const MIN_FRAME_MS = 30

/** Without IntersectionObserver (jsdom, very old browsers) the globe counts as on screen. */
function observeWithIntersection(el: Element, cb: (visible: boolean) => void): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => undefined
  const observer = new IntersectionObserver((entries) => {
    const entry = entries.at(-1)
    if (entry) cb(entry.isIntersecting)
  })
  observer.observe(el)
  return () => {
    observer.disconnect()
  }
}

const defaultDeps: RendererDeps = {
  createRenderer: () => new WebGLRenderer({ antialias: true, alpha: true }),
  loadTexture: (url) => {
    // Must match the crossorigin on the texture preloads (texturePreload.ts, #85): a different
    // CORS mode makes the browser ignore the preload and download the file again.
    const loader = new TextureLoader()
    loader.setCrossOrigin('anonymous')
    return loader.loadAsync(url)
  },
  requestFrame: (cb) => requestAnimationFrame(cb),
  cancelFrame: (id) => {
    cancelAnimationFrame(id)
  },
  // createRenderer above makes a real WebGLRenderer; only the tests narrow it.
  createBloom: (renderer, scene, camera, width, height) =>
    new SelectiveBloom(renderer as WebGLRenderer, scene, camera, width, height),
  observeVisibility: observeWithIntersection,
}

const vec = (rgb: readonly number[]): Vector3 => new Vector3(rgb[0], rgb[1], rgb[2])

/** Earth textures are sRGB colour, sampled with up to 4x anisotropy. */
function prepareEarthTextures(textures: readonly Texture[], renderer: WebGLRendererLike): void {
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  for (const t of textures) {
    t.colorSpace = SRGBColorSpace
    t.anisotropy = anisotropy
  }
}

export class GlobeRenderer {
  readonly canvas: HTMLCanvasElement
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(30, 1, 0.1, 100)
  private readonly globe = new Group()
  private readonly sun = new Vector3()
  private readonly meshes: Mesh[] = []
  private readonly layers: GlobeLayerObjects
  private readonly bloom: BloomLike | null
  /**
   * Aurora shimmer clock in seconds; it runs only while the globe turns (spec section 6).
   * The aurora field uses this object as its `time` uniform, so it is the only copy (#70).
   */
  private readonly auroraTime = { value: 0 }
  private lastInput: LayerInput | null = null
  private onFrame: ((items: readonly ProjectedItem[]) => void) | null = null
  private onRotate: ((facingLon: number) => void) | null = null
  private focusables: { layer: 'events' | 'quakes'; index: number; local: Vector3 }[] = []
  private projected: ProjectedItem[] = []
  private readonly scratch = new Vector3()
  private earthUniforms: Record<string, { value: unknown }> | null = null
  private rotation: number
  /** Current CSS size in px; starts at options.size and follows resize(). */
  private size: number
  private frameId = 0
  private lastFrame: number | null = null
  /** Wall-clock ms of the last sun update; the draw path refreshes it, paused or not. */
  private lastSun = 0
  private rotationPaused = false
  /** False while the canvas is scrolled out of view (#84). */
  private onScreen = true
  private readonly unobserve: () => void
  private readonly sunTimer: ReturnType<typeof setInterval>
  /** Static-layer rebuilds so far, mirrored on the canvas for e2e (#60). */
  private builds = 0
  private attached = false
  private disposed = false

  private readonly renderer: WebGLRendererLike
  /** The Earth's day and night textures; replaced once by the high tier's upgrade (#85). */
  private textures: readonly Texture[]
  private readonly options: GlobeRendererOptions
  private readonly deps: RendererDeps

  private constructor(
    renderer: WebGLRendererLike,
    textures: readonly Texture[],
    options: GlobeRendererOptions,
    deps: RendererDeps,
  ) {
    this.renderer = renderer
    this.textures = textures
    this.options = options
    this.deps = deps
    this.rotation = rotationForFacing(options.startFacing ?? terminatorFacing(new Date()))
    this.size = options.size
    this.layers = new GlobeLayerObjects({
      bloom: options.bloom === true,
      auroraTime: this.auroraTime,
    })
    this.canvas = renderer.domElement
    this.canvas.setAttribute('aria-hidden', 'true')
    // Tests and the host find this canvas by name; the SVG globe and starfield have canvases too.
    this.canvas.dataset['globeWebgl'] = ''
    // Which texture pair is drawn; the cold-load measurement waits on it (#85).
    this.canvas.dataset['globeTextures'] = String(options.textures.width)
    renderer.setPixelRatio(this.pixelRatio())
    renderer.setSize(options.size, options.size, false)
    this.camera.position.set(0, 0, CAMERA_DISTANCE)
    this.camera.lookAt(0, 0, 0)
    this.buildScene()
    const px = this.devicePixels(options.size)
    this.bloom =
      options.bloom === true && deps.createBloom
        ? deps.createBloom(renderer, this.scene, this.camera, px, px)
        : null
    this.canvas.dataset['globeBloom'] = this.bloom ? 'bloom' : 'sprites'
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost)
    document.addEventListener('visibilitychange', this.handleVisibility)
    this.unobserve = deps.observeVisibility?.(this.canvas, this.handleOnScreen) ?? (() => undefined)
    // With the loop stopped (paused, reduced motion) nothing else would move the Sun.
    this.sunTimer = setInterval(this.handleSunTimer, SUN_REFRESH_MS)
  }

  /**
   * Builds the renderer and resolves once the first Earth texture pair is loaded. With
   * options.upgrade it then fetches the larger pair and swaps it in (#85).
   */
  static async create(
    options: GlobeRendererOptions,
    deps: RendererDeps = defaultDeps,
  ): Promise<GlobeRenderer> {
    const renderer = deps.createRenderer()
    let globe: GlobeRenderer
    try {
      const textures = await Promise.all([
        deps.loadTexture(options.textures.day),
        deps.loadTexture(options.textures.night),
      ])
      prepareEarthTextures(textures, renderer)
      globe = new GlobeRenderer(renderer, textures, options, deps)
    } catch (error) {
      renderer.dispose()
      renderer.forceContextLoss()
      throw error
    }
    if (options.upgrade) void globe.upgradeTextures(options.upgrade)
    return globe
  }

  /**
   * Swap in a larger pair once both files are in. A failure keeps the pair already
   * drawn; a pair that lands after dispose() is freed, never drawn.
   */
  private async upgradeTextures(set: EarthTextureSet): Promise<void> {
    const results = await Promise.allSettled([
      this.deps.loadTexture(set.day),
      this.deps.loadTexture(set.night),
    ])
    const loaded = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
    const [day, night] = loaded
    if (this.disposed || !day || !night) {
      for (const t of loaded) t.dispose()
      const failure = results.find((r) => r.status === 'rejected')
      if (failure && !this.disposed) {
        console.warn(
          `[globe] keeping the ${String(this.options.textures.width)} textures:`,
          failure.reason,
        )
      }
      return
    }
    prepareEarthTextures(loaded, this.renderer)
    const previous = this.textures
    this.textures = loaded
    // The bloom twin shares these uniforms, so one assignment covers both passes.
    const uniforms = this.earthUniforms
    if (uniforms?.['dayTex']) uniforms['dayTex'].value = day
    if (uniforms?.['nightTex']) uniforms['nightTex'].value = night
    for (const t of previous) t.dispose()
    this.canvas.dataset['globeTextures'] = String(set.width)
    if (this.frameId === 0 && this.attached) this.renderOnce()
  }

  private buildScene(): void {
    const [day, night] = this.textures
    this.sun.fromArray(sunDirection(new Date()))
    const earth = new Mesh(
      new SphereGeometry(1, 128, 96),
      new ShaderMaterial({
        uniforms: {
          dayTex: { value: day },
          nightTex: { value: night },
          sunDir: { value: this.sun },
          gShadow: { value: vec(GLOBE_GRADE.shadow) },
          gDeep: { value: vec(GLOBE_GRADE.deep) },
          gMid: { value: vec(GLOBE_GRADE.mid) },
          gHigh: { value: vec(GLOBE_GRADE.high) },
          gNight: { value: vec(GLOBE_GRADE.night) },
          gMix: { value: this.options.warm ? GLOBE_GRADE.mix : 0 },
          showTerminator: { value: this.options.showTerminator === false ? 0 : 1 },
        },
        vertexShader: earthVertex,
        fragmentShader: earthFragment,
      }),
    )
    const atmosphere = new Mesh(
      new SphereGeometry(1.055, 96, 64),
      new ShaderMaterial({
        uniforms: {
          sunDir: { value: this.sun },
          dayCol: { value: vec(GLOBE_GRADE.high) },
          nightCol: { value: vec(hexToLinear(ISS_HEX)) },
        },
        vertexShader: atmosphereVertex,
        fragmentShader: atmosphereFragment,
        side: BackSide,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    )
    // The Earth as the bloom pass sees it (#50): city lights only, sharing the Earth's
    // geometry and uniforms. It writes depth, so far-side glows stay hidden.
    const bloomTwin = new Mesh(
      earth.geometry,
      new ShaderMaterial({
        uniforms: earth.material.uniforms,
        vertexShader: earthVertex,
        fragmentShader: earthBloomFragment,
      }),
    )
    bloomTwin.layers.set(BLOOM_LAYER)
    this.meshes.push(earth, atmosphere, bloomTwin)
    this.globe.add(earth, atmosphere, bloomTwin)
    this.globe.rotation.y = this.rotation
    this.scene.add(this.globe)
    this.globe.add(this.layers.group)
    this.applyPixelScale()
    this.earthUniforms = earth.material.uniforms
  }

  private pixelRatio(): number {
    return Math.min(globalThis.devicePixelRatio || 1, this.options.dprCap)
  }

  /** The drawing buffer's side for a CSS size; WebGLRenderer.setSize floors it the same way. */
  private devicePixels(size: number): number {
    return Math.floor(size * this.pixelRatio())
  }

  /** Point sprites are sized in globe units; convert at the camera's focal length. */
  private applyPixelScale(): void {
    const pixels = this.size * this.pixelRatio()
    this.layers.setPixelScale(pixels / (2 * Math.tan((this.camera.fov * Math.PI) / 360)))
    // Fat lines (#77) size in CSS pixels against the canvas's CSS size.
    this.layers.setResolution(this.size)
  }

  /**
   * Draw at a new CSS size (#63): the layout gives the globe whatever the lens can hold.
   * Keeps the GPU context; the a11y overlay reads the same size, so positions agree.
   */
  resize(size: number): void {
    if (this.disposed || size === this.size) return
    this.size = size
    this.renderer.setSize(size, size, false)
    this.bloom?.setSize(this.devicePixels(size), this.devicePixels(size))
    this.applyPixelScale()
    if (this.frameId === 0 && this.attached) this.renderOnce()
  }

  /**
   * Data layers (#49). Static layers rebuild only when one of their arrays changes
   * (they poll every few minutes); the ISS and its trail move in place (5 Hz).
   */
  setLayers(input: LayerInput): void {
    if (this.disposed) return
    const plan = planLayers(input)
    const last = this.lastInput
    const staticChanged =
      !last ||
      last.tracking !== input.tracking ||
      // The reach is one object per aurora fetch, so identity is the change test (#77).
      last.auroraReach !== input.auroraReach ||
      STATIC_KEYS.some((key) => !sameItems(last[key], input[key]))
    const satellitesChanged = !last || !sameItems(last.satellites, input.satellites)
    // The satellite feed refreshes every 2 s with new objects; move the plates if the
    // same spacecraft are named, rebuild only when the set changes.
    if (staticChanged || (satellitesChanged && !this.layers.moveSpacecraft(plan))) {
      this.layers.buildStatic(plan)
      this.builds += 1
      this.canvas.dataset['globeBuilds'] = String(this.builds)
    }
    this.layers.updateIss(plan)
    this.lastInput = input
    this.focusables = [
      ...plan.markers.flatMap((m) =>
        m.focusIndex === undefined
          ? []
          : [
              {
                layer: 'events' as const,
                index: m.focusIndex,
                local: new Vector3().fromArray(m.position),
              },
            ],
      ),
      ...plan.spikes.map((s) => ({
        layer: 'quakes' as const,
        index: s.focusIndex,
        local: new Vector3().fromArray(s.base),
      })),
    ]
    this.projected = this.focusables.map((f) => ({
      layer: f.layer,
      index: f.index,
      x: 0,
      y: 0,
      visible: false,
    }))
    // What is drawn, per layer: e2e asserts parity (#44) on this, not on props.
    this.canvas.dataset['globeLayers'] = JSON.stringify(layerCounts(plan))
    if (this.frameId === 0 && this.attached) this.renderOnce()
  }

  /** Copper grade on or off (the ORBIT tracking view is cool). */
  setWarm(warm: boolean): void {
    const mix = this.earthUniforms?.['gMix']
    if (mix) mix.value = warm ? GLOBE_GRADE.mix : 0
    if (this.frameId === 0 && this.attached) this.renderOnce()
  }

  setShowTerminator(show: boolean): void {
    const uniform = this.earthUniforms?.['showTerminator']
    if (uniform) uniform.value = show ? 1 : 0
    if (this.frameId === 0 && this.attached) this.renderOnce()
  }

  /** Longitude currently facing the camera, in degrees. */
  facing(): number {
    return facingLongitude(this.rotation)
  }

  /**
   * Turn to face a longitude. GlobeHost passes the SVG globe's facing just before the
   * crossfade, so the two line up, including after a console switch (#62).
   */
  setFacing(lon: number): void {
    this.rotation = rotationForFacing(lon)
    this.globe.rotation.y = this.rotation
    this.lastFrame = null
    if (this.frameId === 0 && this.attached) this.renderOnce()
  }

  attach(parent: HTMLElement): void {
    if (this.disposed) return
    parent.appendChild(this.canvas)
    this.attached = true
    this.renderOnce()
    this.schedule()
  }

  detach(): void {
    this.stopLoop()
    this.attached = false
    this.canvas.remove()
  }

  /**
   * Called after every render with the screen position of each focusable item, from
   * the same camera and pose that frame was drawn with (#48, Codex finding 1). The
   * array is reused between frames; copy it to keep it.
   */
  setOnFrame(callback: ((items: readonly ProjectedItem[]) => void) | null): void {
    this.onFrame = callback
    if (callback && this.attached) this.emitFrame()
  }

  /** Called after every render with the facing longitude, for the bezel's bearing scale. */
  setOnRotate(callback: ((facingLon: number) => void) | null): void {
    this.onRotate = callback
    callback?.(this.facing())
  }

  setRotationPaused(paused: boolean): void {
    this.rotationPaused = paused
    this.lastFrame = null
    // Nothing moves while paused, so there is no loop: data, resize and the sun draw
    // on demand through renderOnce (#84).
    if (paused) this.stopLoop()
    else this.schedule()
  }

  /** For tests: every spacecraft nameplate, the ISS first. */
  debugNameplates(): ReturnType<GlobeLayerObjects['debugNameplates']> {
    return this.layers.debugNameplates()
  }

  /** For lifecycle tests: the meshes whose geometry and material dispose() must free. */
  debugMeshes(): readonly Mesh<BufferGeometry, Material>[] {
    return this.meshes as Mesh<BufferGeometry, Material>[]
  }

  /** For tests: the aurora shimmer clock, in seconds. */
  debugAuroraTime(): number {
    return this.auroraTime.value
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.detach()
    this.unobserve()
    clearInterval(this.sunTimer)
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    document.removeEventListener('visibilitychange', this.handleVisibility)
    // The bloom twin shares the Earth's geometry, so free each geometry once (#74).
    for (const geometry of new Set(this.meshes.map((m) => m.geometry))) geometry.dispose()
    for (const mesh of this.meshes) (mesh.material as Material).dispose()
    for (const t of this.textures) t.dispose()
    this.layers.dispose()
    this.bloom?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  /** Whether anything on the globe moves on its own right now. */
  private running(): boolean {
    return (
      this.attached &&
      !this.disposed &&
      !this.options.reducedMotion &&
      !document.hidden &&
      !this.rotationPaused &&
      this.onScreen
    )
  }

  private schedule(): void {
    if (this.frameId !== 0 || !this.running()) return
    this.frameId = this.deps.requestFrame(this.frame)
  }

  private stopLoop(): void {
    this.deps.cancelFrame(this.frameId)
    this.frameId = 0
    this.lastFrame = null
  }

  private readonly frame = (now: number): void => {
    this.frameId = 0
    // A frame already in flight when the globe paused or left the screen.
    if (!this.running()) return
    // About 30 fps while spinning (#84). Rotation is time-based, so skipped display
    // frames don't slow the spin.
    if (this.lastFrame !== null && now - this.lastFrame < MIN_FRAME_MS) {
      this.schedule()
      return
    }
    if (this.lastFrame !== null) {
      const elapsed = now - this.lastFrame
      this.rotation += elapsed * DEGREES_PER_MS * (Math.PI / 180)
      this.globe.rotation.y = this.rotation
      // The aurora shimmers only while the globe turns: §6 allows no other motion.
      this.auroraTime.value += elapsed / 1000
    }
    this.lastFrame = now
    this.draw()
    this.schedule()
  }

  /** One still draw for a change while the loop is stopped; skipped when nobody can see it. */
  private renderOnce(): void {
    if (!this.onScreen || document.hidden) return
    this.draw()
  }

  /** Moves the Sun once a minute, from any draw, so a paused globe keeps a current terminator. */
  private refreshSun(): void {
    const now = Date.now()
    if (now - this.lastSun < SUN_REFRESH_MS) return
    this.sun.fromArray(sunDirection(new Date(now)))
    this.lastSun = now
  }

  /**
   * High tier: scene, then the glow, then glyphs and nameplates on top, so no halo
   * washes out a letter or a void outline (#50). The overlay keeps the scene's depth,
   * so the Earth still hides glyphs behind it. Low tier: one pass with both layers.
   */
  private draw(): void {
    this.refreshSun()
    // #60: occlusion runs for the pose about to be drawn, never after the draw.
    this.syncOcclusion()
    const { camera, renderer } = this
    if (!this.bloom) {
      camera.layers.set(0)
      camera.layers.enable(OVERLAY_LAYER)
      renderer.render(this.scene, camera)
      this.emitFrame()
      return
    }
    camera.layers.set(0)
    renderer.render(this.scene, camera)
    this.bloom.render()
    camera.layers.set(OVERLAY_LAYER)
    const autoClear = renderer.autoClear
    renderer.autoClear = false
    try {
      renderer.render(this.scene, camera)
    } finally {
      renderer.autoClear = autoClear
      camera.layers.set(0)
    }
    this.emitFrame()
  }

  /**
   * Hide the nameplates behind the Earth for the pose about to be drawn. It must run
   * before the draw: their sprites skip the depth test, so hiding them after the draw
   * let each frame show the previous pose's mistakes, and a freshly built plate
   * showed through the Earth for one frame (#60).
   */
  private syncOcclusion(): void {
    this.globe.updateMatrixWorld()
    this.camera.updateMatrixWorld()
    this.layers.updateOcclusion(this.globe.matrixWorld, this.camera.position.toArray())
  }

  private emitFrame(): void {
    this.onRotate?.(this.facing())
    // A real render updates these; update them here too so the projection never lags a frame.
    this.globe.updateMatrixWorld()
    this.camera.updateMatrixWorld()
    const cam = this.camera.position.toArray()
    if (!this.onFrame || this.focusables.length === 0) return
    const size = this.size
    this.focusables.forEach((f, i) => {
      const item = this.projected[i]
      if (!item) return
      this.scratch.copy(f.local).applyMatrix4(this.globe.matrixWorld)
      item.visible = isSurfaceVisible(this.scratch.toArray(), cam)
      this.scratch.project(this.camera)
      item.x = ((this.scratch.x + 1) / 2) * size
      item.y = ((1 - this.scratch.y) / 2) * size
    })
    this.onFrame(this.projected)
  }

  private readonly handleVisibility = (): void => {
    if (document.hidden) this.stopLoop()
    else this.resume()
  }

  /** While spinning the loop draws anyway (frameId is set between frames). */
  private readonly handleSunTimer = (): void => {
    if (this.frameId === 0 && this.attached && !this.disposed) this.renderOnce()
  }

  private readonly handleOnScreen = (visible: boolean): void => {
    this.onScreen = visible
    if (visible) this.resume()
    else this.stopLoop()
  }

  /**
   * Back in view: restart the loop if the globe spins, otherwise draw once, since
   * changes that arrived while it was hidden were not drawn.
   */
  private resume(): void {
    if (!this.attached || this.disposed) return
    this.schedule()
    if (this.frameId === 0) this.renderOnce()
  }

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault()
    this.stopLoop()
    this.options.onContextLost?.()
  }
}
