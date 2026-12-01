/**
 * Real imagery on the orrery's bodies (#105). Each planet keeps its flat-colour sphere as
 * the distant dot and the fallback; once it draws at least SKIN_MIN_PX across, a lit,
 * mapped sphere takes over, tilted to its IAU pole and spun at its sidereal rate. Maps
 * load on first need, so a visitor who never zooms in downloads none of them. The Sun
 * is GOES SUVI's latest frame on a camera-facing sprite (sunImage.ts).
 */
import {
  AddEquation,
  Color,
  CustomBlending,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OneFactor,
  Quaternion,
  RGBAFormat,
  RingGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  type Texture,
  Vector3,
} from 'three'

import { type BodyName } from '@/lib/orrery/bodies'
import { type PlanetName, PLANETS } from '@/lib/orrery/elements'
import { BODY_IMAGERY, poleEcliptic, SATURN_RINGS, spinAngle } from '@/lib/orrery/imagery'
import { earthSkinToScene } from '@/lib/orrery/satView'
import { SUN_CORONA_FADE, SUN_SPRITE_LIFT, SUVI_FRAME } from '@/lib/orrery/suvi'
import { BODY_HEX, HUD_HEX } from '@/lib/palette'

import { applyOpacity } from './occlusion'
import {
  createNightUniforms,
  installNight,
  type NightUniforms,
  skinSunDirection,
} from './skinNight'

/** A body draws its map once its radius on screen reaches this, px. */
export const SKIN_MIN_PX = 6
/** The live Sun is drawn at this size, px; it replaces the canvas it was cropped into. */
const SUN_TEXTURE_PX = 512
const UP = new Vector3(0, 1, 0)

/** A planet's night map, for a body whose imagery has one (`BODY_IMAGERY[body].night`, #296). */
interface NightSkin {
  readonly url: string
  readonly uniforms: NightUniforms
  state: 'idle' | 'loading' | 'ready' | 'failed'
  texture: Texture | null
  /** Bumped when the night side goes off, so a load still coming is freed, not drawn or counted. */
  epoch: number
  /** The material has been given the night shader (compiled in only when first switched on). */
  compiled: boolean
}

interface Skin {
  readonly mesh: Mesh<SphereGeometry, MeshLambertMaterial>
  readonly night?: NightSkin
  /** Ecliptic north is +y in the scene: the pole's tilt, before the spin. */
  readonly tilt: Quaternion
  readonly texture?: string
  state: 'idle' | 'loading' | 'ready' | 'failed'
  rings?: Mesh<RingGeometry, MeshBasicMaterial>
}

const FADE_FROM = SUN_CORONA_FADE.from
const FADE_TO = SUN_CORONA_FADE.to

/**
 * Darken a square RGBA frame toward its edge, so the cropped corona ends in a soft circle
 * rather than the crop's straight edges (seen zoomed in on the Sun). Alpha is untouched.
 */
export function fadeCorona(data: Uint8ClampedArray, size: number): void {
  const half = size / 2
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const r = Math.hypot(x + 0.5 - half, y + 0.5 - half) / half
      if (r <= FADE_FROM) continue
      const t = Math.min(1, (r - FADE_FROM) / (FADE_TO - FADE_FROM))
      const k = 1 - t * t * (3 - 2 * t)
      const i = (y * size + x) * 4
      data[i] = (data[i] ?? 0) * k
      data[i + 1] = (data[i + 1] ?? 0) * k
      data[i + 2] = (data[i + 2] ?? 0) * k
    }
  }
}

/**
 * Give each pixel of the Sun's frame the alpha of its brightest channel (#256). The glow is
 * blended additively, and before, it left the canvas's alpha at 0: colour over alpha 0 is
 * no valid premultiplied pixel, and Safari and desktop Chrome composite it as transparent,
 * so the Sun drew as a black disc. With alpha = brightness the pixel is valid (no channel
 * exceeds its alpha) and the frame's black corners stay clear, painting no square.
 */
export function glowAlpha(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    data[i + 3] = Math.max(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0)
  }
}

/**
 * The Sun's blend: colour and alpha both add (#256), so the canvas holds valid
 * premultiplied pixels and every browser composites the glow the same way.
 */
export const SUN_GLOW_BLEND = {
  blending: CustomBlending,
  blendEquation: AddEquation,
  blendSrc: OneFactor,
  blendDst: OneFactor,
  blendSrcAlpha: OneFactor,
  blendDstAlpha: OneFactor,
} as const

export class BodySkins {
  private readonly skins = new Map<PlanetName, Skin>()
  private readonly geometry = new SphereGeometry(1, 48, 32)
  private readonly textures: Texture[] = []
  private readonly spin = new Quaternion()
  private readonly basis = new Matrix4()
  private readonly toCamera = new Vector3()
  private sun: Sprite | null = null
  private sunMaterial: SpriteMaterial | null = null
  /** Preview only (#296): night sides on. Off on the classic orrery, which never fetches a night map. */
  private nightsOn = false
  private bodies: ReadonlyMap<BodyName, Mesh> | null = null

  private readonly loadTexture: (url: string) => Promise<Texture>
  /** A map arrived: the renderer draws once more. */
  private readonly onReady: () => void

  /** Whether the Sun draws its live image (wider than the sphere: sunDrawnReach, #253). */
  get hasSunImage(): boolean {
    return this.sun !== null
  }

  constructor(loadTexture: (url: string) => Promise<Texture>, onReady: () => void) {
    this.loadTexture = loadTexture
    this.onReady = onReady
  }

  /** Give each planet mesh its mapped twin, hidden until it is big enough to show. */
  build(bodies: ReadonlyMap<BodyName, Mesh>): void {
    this.bodies = bodies
    for (const planet of PLANETS) {
      const parent = bodies.get(planet)
      if (!parent) continue
      const imagery = BODY_IMAGERY[planet]
      // A mapped body's colour multiplies its map, so it is plain white (no tint).
      const material = new MeshLambertMaterial({
        color: imagery.texture ? new Color(1, 1, 1) : new Color(BODY_HEX[planet] ?? HUD_HEX),
      })
      const mesh = new Mesh(this.geometry, material)
      mesh.visible = false
      mesh.name = `${planet}:skin`
      const p = poleEcliptic(planet)
      const tilt = new Quaternion().setFromUnitVectors(UP, new Vector3(p.x, p.z, -p.y))
      const night: NightSkin | undefined = imagery.night
        ? {
            url: imagery.night.texture,
            uniforms: createNightUniforms(),
            state: 'idle',
            texture: null,
            epoch: 0,
            compiled: false,
          }
        : undefined
      const skin: Skin = {
        mesh,
        ...(night ? { night } : {}),
        tilt,
        state: imagery.texture ? 'idle' : 'ready',
        ...(imagery.texture ? { texture: imagery.texture } : {}),
      }
      if (planet === 'Saturn') skin.rings = this.buildRings(mesh)
      parent.add(mesh)
      this.skins.set(planet, skin)
    }
  }

  private buildRings(saturn: Mesh): Mesh<RingGeometry, MeshBasicMaterial> {
    const inner = SATURN_RINGS.innerKm / SATURN_RINGS.saturnRadiusKm
    const outer = SATURN_RINGS.outerKm / SATURN_RINGS.saturnRadiusKm
    const geometry = new RingGeometry(inner, outer, 160, 1)
    // The strip runs inner edge to outer edge: u is the radius, not the planar x.
    const pos = geometry.getAttribute('position')
    const uv: number[] = []
    for (let i = 0; i < pos.count; i += 1) {
      const r = Math.hypot(pos.getX(i), pos.getY(i))
      uv.push((r - inner) / (outer - inner), 0.5)
    }
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    // RingGeometry lies in xy; the equator is the skin's xz plane (its pole is +y).
    geometry.rotateX(-Math.PI / 2)
    const material = new MeshBasicMaterial({
      transparent: true,
      side: DoubleSide,
      depthWrite: false,
      visible: false,
    })
    const rings = new Mesh(geometry, material)
    rings.name = 'Saturn:rings'
    saturn.add(rings)
    return rings
  }

  /**
   * Tilt and spin every skin for a date. Only a moving clock changes it. Earth turns with
   * Greenwich in the satellites' frame (#138), so they are drawn over the right place.
   */
  orient(jd: number): void {
    for (const [planet, skin] of this.skins) {
      if (planet === 'Earth') {
        const [a, b, c, d, e, f, g, h, i] = earthSkinToScene(jd)
        this.basis.set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1)
        skin.mesh.quaternion.setFromRotationMatrix(this.basis)
        continue
      }
      this.spin.setFromAxisAngle(UP, spinAngle(planet, jd))
      skin.mesh.quaternion.copy(skin.tilt).multiply(this.spin)
    }
  }

  /**
   * Each frame, per body: the map once it is big enough and loaded, else the flat dot.
   * Returns the bodies drawing their skin, for the canvas's data attribute.
   */
  apply(radiusPx: (planet: PlanetName) => number, flat: ReadonlyMap<BodyName, Mesh>): string[] {
    const shown: string[] = []
    for (const [planet, skin] of this.skins) {
      const big = radiusPx(planet) >= SKIN_MIN_PX
      if (big && skin.state === 'idle') this.load(skin)
      const show = big && skin.state === 'ready'
      skin.mesh.visible = show
      if (this.nightsOn && show && skin.night) this.lightNight(planet, skin, skin.night)
      if (skin.rings) skin.rings.material.visible = show && skin.rings.material.map !== null
      const dot = flat.get(planet)?.material
      if (dot && !Array.isArray(dot)) dot.visible = !show
      if (show) shown.push(planet)
    }
    return shown
  }

  /**
   * A planet's map and rings at `opacity`, 1 drawn to 0 gone (#347: a body that covers the stop
   * fades). Only 1 is opaque: below it the map blends and stops writing depth, so what is
   * behind it shows.
   */
  setOpacity(planet: PlanetName, opacity: number): void {
    const skin = this.skins.get(planet)
    if (!skin) return
    applyOpacity(skin.mesh.material, opacity)
    // The rings are see-through already and never write depth.
    if (skin.rings) skin.rings.material.opacity = opacity
  }

  /** A planet's night uniforms (shared by reference with its material, so they stay live). */
  nightUniforms(planet: PlanetName): NightUniforms {
    const night = this.skins.get(planet)?.night
    if (!night) throw new Error(`${planet} has no night map`)
    return night.uniforms
  }

  /** Whether any planet is drawing its night map now. */
  get nightDrawn(): boolean {
    for (const skin of this.skins.values()) {
      if (skin.night && skin.night.uniforms.nightAmt.value > 0) return true
    }
    return false
  }

  /**
   * Preview only (#296, ADR 0040): draw the night side (city lights and the terminator) of every
   * planet whose imagery has a night map; today that is Earth. The classic orrery never turns it
   * on, so it fetches no night map and the material stays plain Lambert. Turning it off frees
   * the maps (11 MB of GPU memory at 2048 for Earth's).
   */
  setNightSides(on: boolean): void {
    if (on === this.nightsOn) return
    this.nightsOn = on
    for (const [planet, skin] of this.skins) {
      const night = skin.night
      if (!night) continue
      if (on) this.compileNight(planet, skin, night)
      else this.releaseNight(night)
    }
  }

  /** Compiled in only now: until then the material is plain Lambert, as before. */
  private compileNight(planet: PlanetName, skin: Skin, night: NightSkin): void {
    if (night.compiled) return
    skin.mesh.material.onBeforeCompile = (shader) => {
      installNight(shader, night.uniforms)
    }
    skin.mesh.material.customProgramCacheKey = () => `${planet}-night`
    skin.mesh.material.needsUpdate = true
    night.compiled = true
  }

  private releaseNight(night: NightSkin): void {
    night.uniforms.nightAmt.value = 0
    night.uniforms.nightTex.value = null
    if (night.texture) {
      night.texture.dispose()
      this.textures.splice(this.textures.indexOf(night.texture), 1)
      night.texture = null
    }
    // A load still in flight is dropped when it settles (its epoch is no longer current).
    night.epoch += 1
    night.state = 'idle'
  }

  /** Each frame a skin draws with night sides on: its Sun direction, and its map. */
  private lightNight(planet: PlanetName, skin: Skin, night: NightSkin): void {
    const sun = this.bodies?.get('Sun')
    const body = this.bodies?.get(planet)
    if (sun && body) {
      skinSunDirection(
        sun.position,
        body.position,
        skin.mesh.quaternion,
        night.uniforms.sunDirObj.value,
      )
    }
    if (night.state === 'idle') this.loadNight(night)
  }

  private loadNight(night: NightSkin): void {
    night.state = 'loading'
    const epoch = night.epoch
    this.loadTexture(night.url)
      .then((map) => {
        if (epoch !== night.epoch) {
          // Switched off while it was coming: free it, draw nothing.
          map.dispose()
          return
        }
        this.adopt(map)
        night.texture = map
        night.uniforms.nightTex.value = map
        night.uniforms.nightAmt.value = 1
        night.state = 'ready'
        this.onReady()
      })
      .catch(() => {
        // A failure from a stale load says nothing about the current one.
        if (epoch !== night.epoch) return
        // The day skin stays as it is: the night side is an addition, never a requirement.
        night.state = 'failed'
      })
  }

  private load(skin: Skin): void {
    if (!skin.texture) return
    skin.state = 'loading'
    const wanted = [this.loadTexture(skin.texture)]
    if (skin.rings) wanted.push(this.loadTexture(SATURN_RINGS.texture))
    Promise.all(wanted)
      .then(([map, ringMap]) => {
        if (!map) throw new Error('no map')
        this.adopt(map)
        skin.mesh.material.map = map
        skin.mesh.material.needsUpdate = true
        if (skin.rings && ringMap) {
          this.adopt(ringMap)
          skin.rings.material.map = ringMap
          skin.rings.material.needsUpdate = true
        }
        skin.state = 'ready'
        this.onReady()
      })
      .catch(() => {
        // The flat dot stays: it is the fallback.
        skin.state = 'failed'
      })
  }

  private adopt(texture: Texture): void {
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    this.textures.push(texture)
  }

  /**
   * Show a live SUVI frame on the Sun: cropped to the disc and its corona (dropping the
   * caption), on an additive sprite sized so the disc matches the sphere. The sphere
   * writes only depth, so orbits and planets behind the Sun stay hidden; faceCamera()
   * keeps the sprite just in front of it.
   */
  setSunImage(sunMesh: Mesh, image: CanvasImageSource): void {
    const canvas = document.createElement('canvas')
    canvas.width = SUN_TEXTURE_PX
    canvas.height = SUN_TEXTURE_PX
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const { size, crop } = SUVI_FRAME
    const from = size / 2 - crop
    ctx.drawImage(image, from, from, crop * 2, crop * 2, 0, 0, SUN_TEXTURE_PX, SUN_TEXTURE_PX)
    const pixels = ctx.getImageData(0, 0, SUN_TEXTURE_PX, SUN_TEXTURE_PX)
    fadeCorona(pixels.data, SUN_TEXTURE_PX)
    glowAlpha(pixels.data)
    // Uploaded as pixels, not through the canvas: a 2D canvas stores premultiplied colour,
    // and a round-trip would darken every pixel by its own alpha.
    const texture = new DataTexture(
      new Uint8Array(pixels.data.buffer),
      SUN_TEXTURE_PX,
      SUN_TEXTURE_PX,
      RGBAFormat,
    )
    texture.colorSpace = SRGBColorSpace
    texture.flipY = true
    texture.magFilter = LinearFilter
    texture.minFilter = LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.needsUpdate = true
    if (!this.sun || !this.sunMaterial) {
      // Additive, colour and alpha both (#256): the frame's black corners carry alpha 0,
      // so they add nothing over the stage and paint no opaque square.
      this.sunMaterial = new SpriteMaterial({
        ...SUN_GLOW_BLEND,
        depthWrite: false,
        transparent: true,
      })
      this.sun = new Sprite(this.sunMaterial)
      this.sun.name = 'Sun:suvi'
      // The disc spans 2 * discRadius of the 2 * crop px drawn: scale it to the sphere.
      this.sun.scale.setScalar((2 * SUVI_FRAME.crop) / SUVI_FRAME.discRadius)
      sunMesh.add(this.sun)
    }
    this.sunMaterial.map?.dispose()
    this.sunMaterial.map = texture
    this.sunMaterial.needsUpdate = true
    const flat = sunMesh.material
    if (!Array.isArray(flat)) flat.colorWrite = false
  }

  /**
   * Each frame: move the Sun's sprite from its centre to just past the sphere's near
   * side, toward the camera, so the sphere's depth no longer hides the disc.
   */
  faceCamera(camera: Vector3): void {
    const sun = this.sun
    const parent = sun?.parent
    if (!sun || !parent) return
    this.toCamera.copy(camera).sub(parent.position).normalize()
    sun.position.copy(this.toCamera).multiplyScalar(SUN_SPRITE_LIFT)
  }

  /** Earth's mapped sphere, for a preview layer drawn on it (#283); null before it is built. */
  earthSkin(): Mesh | null {
    return this.skins.get('Earth')?.mesh ?? null
  }

  dispose(): void {
    for (const skin of this.skins.values()) if (skin.night) skin.night.epoch += 1
    this.geometry.dispose()
    for (const skin of this.skins.values()) {
      skin.mesh.material.dispose()
      skin.rings?.geometry.dispose()
      skin.rings?.material.dispose()
    }
    for (const t of this.textures) t.dispose()
    this.sunMaterial?.map?.dispose()
    this.sunMaterial?.dispose()
  }
}
