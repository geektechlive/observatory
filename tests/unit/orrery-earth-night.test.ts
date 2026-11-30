/**
 * #296: the night side on the orrery's own Earth (ADR 0040, option B's condition). The shader
 * is pixels and is proved by frames; what a unit test can pin is the Sun's direction in the
 * skin's space (against the classic globe's own subsolar point), the shader's wiring and its
 * anchors in three's Lambert source, which textures load and when, and what is released.
 */
import type { MeshLambertMaterial } from 'three'
import {
  Color,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  ShaderLib,
  SphereGeometry,
  Texture,
  Vector3,
} from 'three'
import { describe, expect, it, vi } from 'vitest'

import { earthFragment } from '@/components/globe/three/shaders'
import { BodySkins } from '@/components/orrery/three/bodySkins'
import { NIGHT_FRAGMENT, skinSunDirection } from '@/components/orrery/three/skinNight'
import type { BodyName } from '@/lib/orrery/bodies'
import { type PlanetName, PLANETS } from '@/lib/orrery/elements'
import { BODY_IMAGERY } from '@/lib/orrery/imagery'
import { heliocentric } from '@/lib/orrery/kepler'
import { earthSkinToScene } from '@/lib/orrery/satView'
import { place3d } from '@/lib/orrery/scale'
import { subsolarPoint } from '@/lib/solar'

const J2000_UNIX_MS = Date.UTC(2000, 0, 1, 12)
const jdOf = (d: Date) => 2_451_545 + (d.getTime() - J2000_UNIX_MS) / 86_400_000
const DEG = 180 / Math.PI

/** Earth's skin orientation as `BodySkins.orient` sets it. */
function skinQuaternion(jd: number): Quaternion {
  const [a, b, c, d, e, f, g, h, i] = earthSkinToScene(jd)
  const basis = new Matrix4().set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1)
  return new Quaternion().setFromRotationMatrix(basis)
}

/** Earth's scene position for a date, linear (the true-scale mode): ecliptic (x, y, z) to (x, z, -y). */
function earthScene(jd: number): Vector3 {
  const p = heliocentric('Earth', jd)
  return new Vector3(p.x, p.z, -p.y)
}

describe("the Sun in the skin's space (#296)", () => {
  // The skin's own axes: +x at longitude 0, +y north, -z at 90 E. The classic globe feeds its
  // shader `sunDirection(date)` in the same axes, so its subsolar point is the reference. That
  // point ignores the equation of time (src/lib/solar.ts: up to ~4 degrees of longitude), which
  // the ephemeris includes, so the two agree to a degree on the four days it is nil (about
  // Apr 15, Jun 13, Sep 1 and Dec 25) and differ by the equation of time elsewhere.
  const calm = [
    new Date('2026-04-15T12:00:00Z'),
    new Date('2026-06-13T03:00:00Z'),
    new Date('2026-09-01T18:30:00Z'),
    new Date('2026-12-25T09:00:00Z'),
  ]
  const toLatLon = (date: Date) => {
    const jd = jdOf(date)
    const dir = skinSunDirection(new Vector3(), earthScene(jd), skinQuaternion(jd), new Vector3())
    return { dir, lat: Math.asin(dir.y) * DEG, lon: Math.atan2(-dir.z, dir.x) * DEG }
  }
  const wrap = (d: number) => ((d + 540) % 360) - 180
  for (const date of calm) {
    it(`matches the classic globe's subsolar point at ${date.toISOString()}`, () => {
      const { dir, lat, lon } = toLatLon(date)
      const truth = subsolarPoint(date)
      expect(dir.length()).toBeCloseTo(1, 6)
      expect(Math.abs(lat - truth.lat)).toBeLessThan(1)
      expect(Math.abs(wrap(lon - truth.lon))).toBeLessThan(1)
    })
  }

  it('carries the equation of time the classic globe leaves out (16 minutes, early November)', () => {
    const date = new Date('2026-11-03T12:00:00Z')
    const { lon, lat } = toLatLon(date)
    const truth = subsolarPoint(date)
    // The Sun runs 16.4 min ahead in early November: its overhead point is about 4.1 degrees off.
    expect(Math.abs(Math.abs(wrap(lon - truth.lon)) - 4.1)).toBeLessThan(0.6)
    expect(Math.abs(lat - truth.lat)).toBeLessThan(1)
  })

  it('is the direction the scene is lit from in every drawn scale, not just true scale', () => {
    // The point light sits at the Sun's origin, so the terminator follows Earth's drawn
    // position. place3d compresses the distance but keeps the direction.
    const jd = jdOf(new Date('2026-11-30T00:00:00Z'))
    const p = heliocentric('Earth', jd)
    const placed = place3d(p)
    const compressed = new Vector3(placed.x, placed.y, placed.z)
    const q = skinQuaternion(jd)
    const a = skinSunDirection(new Vector3(), compressed, q, new Vector3())
    const b = skinSunDirection(new Vector3(), earthScene(jd), q, new Vector3())
    expect(a.angleTo(b)).toBeLessThan(1e-6)
  })

  it('uses where the Sun is drawn, so a moved origin does not tilt the terminator', () => {
    const q = new Quaternion()
    const earth = new Vector3(3, 0, 0)
    const sun = new Vector3(1, 0, 0)
    const dir = skinSunDirection(sun, earth, q, new Vector3())
    expect(dir.toArray()).toEqual([-1, 0, 0])
  })
})

describe('the night shader (#296)', () => {
  it("keeps the classic globe's terminator and light curve", () => {
    // The orrery copies two expressions from globe/three/shaders.ts (it must not import that
    // file: it lives in the globe's chunk). They are pinned equal here.
    for (const expr of ['smoothstep(-0.08, 0.12, ndl)', 'pow(city, 1.6) * 1.8']) {
      expect(earthFragment).toContain(expr)
      expect(NIGHT_FRAGMENT).toContain(expr)
    }
  })

  it("hooks into anchors three's Lambert shader still has", () => {
    expect(ShaderLib.lambert.vertexShader).toContain('#include <begin_vertex>')
    expect(ShaderLib.lambert.fragmentShader).toContain('#include <opaque_fragment>')
    expect(ShaderLib.lambert.fragmentShader).toContain('vec3 outgoingLight =')
  })
})

function flatBodies() {
  const bodies = new Map<BodyName, Mesh>()
  for (const name of ['Sun', ...PLANETS] as BodyName[]) {
    bodies.set(
      name,
      new Mesh(new SphereGeometry(1), new MeshBasicMaterial({ color: new Color('#888888') })),
    )
  }
  return bodies
}
const flush = () => new Promise((r) => setTimeout(r, 0))
const earthOf = (bodies: Map<BodyName, Mesh>) =>
  bodies.get('Earth')?.children.find((c) => c.name === 'Earth:skin') as
    Mesh<SphereGeometry, MeshLambertMaterial> | undefined
const BIG = (p: PlanetName) => (p === 'Earth' ? 40 : 0)

function setup(holdNight = false) {
  const requested: string[] = []
  const made = new Map<string, Texture>()
  const failing = new Set<string>()
  const held: (() => void)[] = []
  const load = vi.fn((url: string) => {
    requested.push(url)
    if (failing.has(url)) return Promise.reject(new Error('404'))
    if (url.includes('night') && holdNight) {
      return new Promise<Texture>((_, reject) => {
        held.push(() => {
          reject(new Error('late 404'))
        })
      })
    }
    const t = new Texture()
    made.set(url, t)
    return Promise.resolve(t)
  })
  const onReady = vi.fn()
  const skins = new BodySkins(load, onReady)
  const bodies = flatBodies()
  bodies.get('Earth')?.position.set(2, 0, 0)
  skins.build(bodies)
  skins.orient(2_461_000)
  return { skins, bodies, requested, made, failing, held, onReady }
}

describe('which textures the Earth skin loads (#296)', () => {
  it('loads the day map alone while the night side is off (the classic orrery)', async () => {
    const { skins, bodies, requested } = setup()
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies)
    expect(requested).toEqual([BODY_IMAGERY.Earth.texture])
  })

  it('loads the 2048 night map after the day map once the night side is on, and never a 4096 one', async () => {
    const { skins, bodies, requested } = setup()
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies)
    await flush()
    expect(requested).toEqual(['/textures/day-2048.webp', '/textures/night-2048.webp'])
    expect(requested.some((u) => u.includes('4096'))).toBe(false)
  })

  it('loads the night map when it is switched on after the day skin is already up', async () => {
    const { skins, bodies, requested } = setup()
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies)
    expect(requested).toHaveLength(1)
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    expect(requested).toEqual(['/textures/day-2048.webp', '/textures/night-2048.webp'])
  })

  it('does not fetch the night map while Earth is a flat dot', async () => {
    const { skins, bodies, requested } = setup()
    skins.setNightSides(true)
    skins.apply(() => 2, bodies)
    await flush()
    expect(requested).toEqual([])
  })

  it('fetches the night map once, however many frames draw', async () => {
    const { skins, bodies, requested } = setup()
    skins.setNightSides(true)
    for (let i = 0; i < 5; i += 1) {
      skins.apply(BIG, bodies)
      await flush()
    }
    expect(requested.filter((u) => u.includes('night'))).toHaveLength(1)
  })

  it('keeps the day skin when the night map fails', async () => {
    const { skins, bodies, failing } = setup()
    failing.add('/textures/night-2048.webp')
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies)
    await flush()
    expect(earthOf(bodies)?.visible).toBe(true)
    expect(earthOf(bodies)?.material.map).not.toBeNull()
    expect(skins.nightUniforms('Earth').nightAmt.value).toBe(0)
  })

  it('tells the renderer to draw again when the night map arrives', async () => {
    const { skins, bodies, onReady } = setup()
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    const afterDay = onReady.mock.calls.length
    skins.apply(BIG, bodies)
    await flush()
    expect(onReady.mock.calls.length).toBe(afterDay + 1)
  })
})

describe('the night uniforms (#296)', () => {
  it('are off until the map is in, on once it is, and off again when the night side is', async () => {
    const { skins, bodies } = setup()
    const u = skins.nightUniforms('Earth')
    skins.setNightSides(true)
    expect(u.nightAmt.value).toBe(0)
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies)
    await flush()
    expect(u.nightAmt.value).toBe(1)
    expect(u.nightTex.value).not.toBeNull()
    skins.setNightSides(false)
    expect(u.nightAmt.value).toBe(0)
  })

  it("carry the Sun's direction in the skin's space, set each frame the skin draws", async () => {
    const { skins, bodies } = setup()
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies)
    const skin = earthOf(bodies)
    expect(skin).toBeDefined()
    const want = skinSunDirection(
      bodies.get('Sun')?.position ?? new Vector3(),
      bodies.get('Earth')?.position ?? new Vector3(),
      skin?.quaternion ?? new Quaternion(),
      new Vector3(),
    )
    expect(skins.nightUniforms('Earth').sunDirObj.value.distanceTo(want)).toBeLessThan(1e-9)
  })

  it('leave the Earth material plain Lambert until the night side is switched on', () => {
    const { bodies } = setup()
    const material = earthOf(bodies)?.material
    const shader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    }
    material?.onBeforeCompile(shader as never, undefined as never)
    expect(shader.uniforms).toEqual({})
    expect(shader.fragmentShader).toBe(ShaderLib.lambert.fragmentShader)
  })

  it("are handed to the Earth material and to no other planet's", () => {
    const { bodies, skins } = setup()
    skins.setNightSides(true)
    const run = (name: PlanetName) => {
      const skin = bodies.get(name)?.children.find((c) => c.name === `${name}:skin`) as
        Mesh<SphereGeometry, MeshLambertMaterial> | undefined
      const shader = {
        uniforms: {} as Record<string, unknown>,
        vertexShader: ShaderLib.lambert.vertexShader,
        fragmentShader: ShaderLib.lambert.fragmentShader,
      }
      skin?.material.onBeforeCompile(shader as never, undefined as never)
      return shader
    }
    const earth = run('Earth')
    expect(Object.keys(earth.uniforms).sort()).toEqual(['nightAmt', 'nightTex', 'sunDirObj'])
    expect(earth.fragmentShader).toContain('nightTex')
    expect(earth.fragmentShader).toContain('#include <opaque_fragment>')
    expect(earth.vertexShader).toContain('vNormalObj')
    const mars = run('Mars')
    expect(mars.uniforms).toEqual({})
    expect(mars.fragmentShader).toBe(ShaderLib.lambert.fragmentShader)
  })
})

describe('what the night side releases (#296)', () => {
  it('disposes the night map with the skins', async () => {
    const { skins, bodies, made } = setup()
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies)
    await flush()
    const night = made.get('/textures/night-2048.webp')
    const spy = vi.spyOn(night as Texture, 'dispose')
    skins.dispose()
    expect(spy).toHaveBeenCalled()
  })

  it('frees the night map when the night side goes off, and fetches again if it returns', async () => {
    const { skins, bodies, made, requested } = setup()
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies)
    await flush()
    const spy = vi.spyOn(made.get('/textures/night-2048.webp') as Texture, 'dispose')
    skins.setNightSides(false)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(skins.nightUniforms('Earth').nightTex.value).toBeNull()
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    expect(requested.filter((u) => u.includes('night'))).toHaveLength(2)
  })

  it('frees a night map that arrives after the night side was switched off', async () => {
    const { skins, bodies, made } = setup()
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies) // the night load is now in flight
    skins.setNightSides(false)
    const night = made.get('/textures/night-2048.webp') as Texture
    const spy = vi.spyOn(night, 'dispose')
    await flush()
    expect(spy).toHaveBeenCalled()
    expect(skins.nightUniforms('Earth').nightTex.value).toBeNull()
    expect(skins.nightUniforms('Earth').nightAmt.value).toBe(0)
  })

  it('does not let a load that fails after the night side went off lock it off for good', async () => {
    const { skins, bodies, requested, held } = setup(true)
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies) // the night load is in flight, held
    expect(held).toHaveLength(1)
    skins.setNightSides(false)
    skins.setNightSides(true)
    held[0]?.() // the first load now rejects, a stale one
    await flush()
    skins.apply(BIG, bodies)
    await flush()
    // The stale failure must not have marked the new epoch failed: it asks again.
    expect(requested.filter((u) => u.includes('night'))).toHaveLength(2)
  })

  it('is keyed on the imagery table, not on Earth: a body with no night map has no night uniforms', () => {
    const { skins } = setup()
    expect(() => skins.nightUniforms('Mars')).toThrow(/no night map/)
    expect(
      Object.keys(BODY_IMAGERY).filter((b) => 'night' in BODY_IMAGERY[b as PlanetName]),
    ).toEqual(['Earth'])
  })

  it("loads exactly the imagery table's night file", async () => {
    const { skins, bodies, requested } = setup()
    skins.setNightSides(true)
    skins.apply(BIG, bodies)
    await flush()
    skins.apply(BIG, bodies)
    await flush()
    expect(requested).toContain(BODY_IMAGERY.Earth.night?.texture)
  })
})
