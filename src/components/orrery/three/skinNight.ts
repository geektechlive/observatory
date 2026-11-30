/**
 * The night side of a planet's skin (#296, ADR 0040 option B's condition; today only Earth has
 * a night map, `BODY_IMAGERY[body].night`): city lights and the day/night terminator, added to
 * the skin's Lambert material so the scene's own light stays the one light. The curves are the classic globe's (docs/reference/
 * globe-and-design.md): the terminator is `smoothstep(-0.08, 0.12, ndl)` and the lights are
 * `pow(city, 1.6) * 1.8` in the palette's brass. They are copied, not imported: the
 * globe's shaders live in the globe's chunk, and a shared import would pull them onto the
 * classic orrery (a test pins the two copies equal). The copper grade is not ported: the
 * orrery's Earth is the true-colour map. The map's URL is the imagery table's, not a copy.
 */
import { Quaternion, type Texture, Vector3 } from 'three'

import { GLOBE_GRADE } from '@/lib/palette'

export interface NightUniforms {
  nightTex: { value: Texture | null }
  /** Unit vector from the planet to the Sun, in the skin's own axes. */
  sunDirObj: { value: Vector3 }
  /** 1 once the map is in and the night side is on; 0 draws exactly what the day skin did. */
  nightAmt: { value: number }
}

export function createNightUniforms(): NightUniforms {
  return {
    nightTex: { value: null },
    sunDirObj: { value: new Vector3(1, 0, 0) },
    nightAmt: { value: 0 },
  }
}

const inverse = new Quaternion()

/**
 * The unit vector from a planet to the Sun, in the skin's axes (+x at longitude 0, +y north, -z at
 * 90 E): the drawn Sun's position minus Earth's, turned by the inverse of the skin's rotation.
 * It is the direction the scene's point light shines from, so the terminator lies where the
 * lit side ends in every scale and framing (place3d keeps direction). The skin's parent, the
 * Earth body, is only translated and scaled, so the skin's quaternion is its whole rotation.
 */
export function skinSunDirection(
  sun: Vector3,
  planet: Vector3,
  skinQuaternion: Quaternion,
  out: Vector3,
): Vector3 {
  out.copy(sun).sub(planet)
  if (out.lengthSq() === 0) return out.set(1, 0, 0)
  return out.normalize().applyQuaternion(inverse.copy(skinQuaternion).invert())
}

const NIGHT_BRASS = GLOBE_GRADE.night

/** The fragment code, spliced before the Lambert shader's `opaque_fragment`. */
export const NIGHT_FRAGMENT = /* glsl */ `
  if (nightAmt > 0.0) {
    float ndl = dot(normalize(vNormalObj), sunDirObj);
    float dayAmt = smoothstep(-0.08, 0.12, ndl);
    float city = texture2D(nightTex, vNightUv).r;
    outgoingLight += vec3(${NIGHT_BRASS.map((c) => c.toFixed(5)).join(', ')}) * pow(city, 1.6) * 1.8 * (1.0 - dayAmt) * nightAmt;
  }
`

interface ShaderSource {
  uniforms: Record<string, unknown>
  vertexShader: string
  fragmentShader: string
}

/**
 * Splice the night side into a Lambert shader. Only a planet with a night map is passed through
 * this, so no other planet compiles the extra code. `nightAmt` switches it, so toggling the
 * night side never recompiles.
 */
export function installNight(shader: ShaderSource, uniforms: NightUniforms): void {
  shader.uniforms['nightTex'] = uniforms.nightTex
  shader.uniforms['sunDirObj'] = uniforms.sunDirObj
  shader.uniforms['nightAmt'] = uniforms.nightAmt
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vNormalObj;\nvarying vec2 vNightUv;',
    )
    .replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvNormalObj = normal;\nvNightUv = uv;',
    )
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      '#include <common>\nuniform sampler2D nightTex;\nuniform vec3 sunDirObj;\nuniform float nightAmt;\nvarying vec3 vNormalObj;\nvarying vec2 vNightUv;',
    )
    .replace('#include <opaque_fragment>', `${NIGHT_FRAGMENT}\n#include <opaque_fragment>`)
}
