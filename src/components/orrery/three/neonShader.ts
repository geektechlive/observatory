/**
 * A1 orbit lines' numbers and shader patch (#278, ADR 0040; the look is in
 * docs/design-history/orrery-home-2026-11/README.md, "A1 orbit lines").
 *
 * A1 draws each orbit as a fat line (three's LineMaterial) with a profile across its width:
 * a bright core and a soft glow that falls to nothing at the edge. LineMaterial's own
 * fragment colour is replaced by that profile, the line's width tapers gently with depth,
 * and the brightness fades along the orbit. This file holds the GLSL patch and the constants;
 * `patchLineShaders` throws on any anchor that is missing or doubled, and a unit test runs
 * it against the real shader so a three upgrade that changes the shader fails loudly.
 *
 * No imports: the pure parts (taper, clearance) are tested without a renderer.
 */

/** The look's numbers. Widths are CSS px; the strengths are shader gains. */
export const NEON = {
  /** A planet orbit's width, px. Moon and near lines are `fineShare` of it. */
  widthPx: 4.2,
  fineShare: 0.75,
  /** The profile across the width: core is the bright middle, glow the soft skirt. */
  core: 1.35,
  glow: 0.32,
  /** Width against depth, in screen px: 1.3x nearer than the focus, 0.75x farther. */
  taperNear: 1.3,
  taperFar: 0.75,
  taperPower: 0.3,
  /** A chosen line brightens once over this long, then holds. */
  brightenMs: 600,
  brightenGain: 0.9,
  brightenWiden: 0.3,
  /** A body's own orbit clears from `clearInner` to full at 1x its angular radius. */
  clearInner: 0.7,
  clearScale: 3.4,
  /** No line is brighter than this before the chosen boost. */
  maxGain: 1.1,
} as const

/** How wide the taper makes a line at `depth` when the focus is at `ref` (screen px share). */
export function depthTaper(ref: number, depth: number): number {
  const ratio = ref / Math.max(depth, 1e-6)
  return Math.min(NEON.taperNear, Math.max(NEON.taperFar, ratio ** NEON.taperPower))
}

/**
 * The angular radius (tangent of the angle from the view axis) a chosen planet's own orbit
 * clears round it: a few planet radii, so the orbit never runs through the planet (Saturn's
 * did) but still shows beyond it.
 */
export function focusClearRadius(radius: number, depth: number): number {
  return (NEON.clearScale * radius) / Math.max(depth, 1e-9)
}

/**
 * The own-orbit fade at an on-screen angular `distance` from the planet (tangent units,
 * the same as `focusClearRadius`): 0 inside the inner edge, 1 from the radius out, smooth
 * between. The shader runs the same smoothstep.
 */
export function ownOrbitClearance(distance: number, radius: number): number {
  const lo = NEON.clearInner * radius
  if (!(radius > lo)) return distance >= radius ? 1 : 0
  const t = Math.min(1, Math.max(0, (distance - lo) / (radius - lo)))
  return t * t * (3 - 2 * t)
}

export interface LineShaders {
  vertexShader: string
  fragmentShader: string
}

interface Anchor {
  stage: 'vertex' | 'fragment'
  text: string
}

/**
 * Everything the patch finds or relies on in three's LineMaterial shader, each exactly once.
 * The first five are rewritten; the rest are read by the injected code.
 */
export const NEON_ANCHORS: readonly Anchor[] = [
  { stage: 'vertex', text: 'void main() {' },
  { stage: 'vertex', text: 'offset *= linewidth;' },
  { stage: 'vertex', text: '#include <fog_vertex>' },
  { stage: 'fragment', text: 'void main() {' },
  { stage: 'fragment', text: 'gl_FragColor = vec4( diffuseColor.rgb, alpha );' },
  {
    stage: 'vertex',
    text: 'vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;',
  },
  { stage: 'fragment', text: 'uniform vec3 diffuse;' },
  { stage: 'fragment', text: 'uniform float opacity;' },
  { stage: 'fragment', text: '#include <color_pars_fragment>' },
  { stage: 'vertex', text: '#include <color_pars_vertex>' },
  { stage: 'fragment', text: '#include <premultiplied_alpha_fragment>' },
]

function occurrences(text: string, needle: string): number {
  return text.split(needle).length - 1
}

function replaceOnce(source: string, stage: string, needle: string, replacement: string): string {
  const n = occurrences(source, needle)
  if (n === 0) {
    throw new Error(`A1 line shader patch: ${stage} anchor not found in three's shader: ${needle}`)
  }
  if (n > 1) {
    throw new Error(`A1 line shader patch: ${stage} anchor appears more than once: ${needle}`)
  }
  return source.replace(needle, () => replacement)
}

/** A float as GLSL source, always with a decimal point. */
function glsl(n: number, digits: number): string {
  return n.toFixed(digits)
}

/** The uniforms the patched shader reads, with the values a line starts with. */
export const NEON_UNIFORM_NAMES = [
  'neonDepthRef',
  'neonBase',
  'neonEmph',
  'neonWhiten',
  'neonFade',
  'neonPhase',
  'neonHeadU',
  'neonLo',
  'neonClear',
  'neonFocusTan',
  'neonFocusR',
] as const

/**
 * The fragment's neon profile. `vColor.r` carries the position along the path, 0 to 1
 * (the colour attribute is free: the line's colour is the `diffuse` uniform). `neonFade`
 * picks how the brightness runs along it: 0 steady, 1 brightest at a planet's place and
 * fading behind it, 2 brightening toward a craft's head.
 */
const FRAGMENT_BODY = `
        float nu = vColor.r;
        if ( nu < neonLo ) discard;
        float na = vUv.x;
        float nb = abs( vUv.y ) > 1.0 ? ( vUv.y > 0.0 ? vUv.y - 1.0 : vUv.y + 1.0 ) : 0.0;
        // Round and soft at the ends too: with max blending an overlapping cap adds nothing.
        float nr2 = min( na * na + nb * nb, 1.0 );
        float nCore = exp( - nr2 / 0.07 );
        float nGlow = exp( - nr2 / 0.32 );
        float nProfile = ( ${glsl(NEON.core, 3)} * nCore + ${glsl(NEON.glow, 3)} * nGlow ) * ( 1.0 - nr2 );
        float nAlong = 0.85;
        if ( neonFade > 1.5 ) {
          nAlong = 0.08 + 0.92 * pow( clamp( nu / max( neonHeadU, 1e-6 ), 0.0, 1.0 ), 1.6 );
        } else if ( neonFade > 0.5 ) {
          nAlong = 0.04 + 0.96 * pow( 1.0 - fract( neonPhase - nu ), 2.4 );
        }
        float nClearance = 1.0;
        if ( neonClear > 0.5 ) {
          // On screen, not in space: the orbit runs from behind the planet out past the
          // camera, so a 3D radius round the planet would hide all of it.
          float nd = vNeonView.z < 0.0 ? length( vNeonView.xy / - vNeonView.z - neonFocusTan ) : 1e6;
          nClearance = smoothstep( ${glsl(NEON.clearInner, 2)} * neonFocusR, neonFocusR, nd );
        }
        float nGain = min( neonBase * opacity, ${glsl(NEON.maxGain, 2)} ) * ( 1.0 + ${glsl(NEON.brightenGain, 2)} * neonEmph );
        vec3 nColor = mix( diffuse, vec3( dot( diffuse, vec3( 0.4 ) ) ), nCore * neonWhiten );
        gl_FragColor = vec4( nColor * nProfile * nAlong * nClearance * nGain, 0.0 );`

/** Rewrite three's LineMaterial shaders into the A1 neon line. Throws on any anchor drift. */
export function patchLineShaders(shaders: LineShaders): LineShaders {
  for (const anchor of NEON_ANCHORS) {
    const where = anchor.stage === 'vertex' ? shaders.vertexShader : shaders.fragmentShader
    const n = occurrences(where, anchor.text)
    if (n === 0) {
      throw new Error(
        `A1 line shader patch: ${anchor.stage} anchor not found in three's shader: ${anchor.text}`,
      )
    }
    if (n > 1) {
      throw new Error(
        `A1 line shader patch: ${anchor.stage} anchor appears more than once: ${anchor.text}`,
      )
    }
  }
  let vs = shaders.vertexShader
  vs = replaceOnce(
    vs,
    'vertex',
    'void main() {',
    'uniform float neonDepthRef;\nvarying vec3 vNeonView;\nvoid main() {',
  )
  vs = replaceOnce(
    vs,
    'vertex',
    'offset *= linewidth;',
    'float neonD = max( -( ( position.y < 0.5 ) ? start.z : end.z ), 1e-6 );\n' +
      `offset *= linewidth * clamp( pow( neonDepthRef / neonD, ${glsl(NEON.taperPower, 1)} ), ${glsl(NEON.taperFar, 2)}, ${glsl(NEON.taperNear, 2)} );`,
  )
  vs = replaceOnce(
    vs,
    'vertex',
    '#include <fog_vertex>',
    '#include <fog_vertex>\nvNeonView = ( ( position.y < 0.5 ) ? start : end ).xyz;',
  )
  let fs = shaders.fragmentShader
  fs = replaceOnce(
    fs,
    'fragment',
    'void main() {',
    'uniform float neonBase;\nuniform float neonEmph;\nuniform float neonWhiten;\n' +
      'uniform float neonFade;\nuniform float neonPhase;\nuniform float neonHeadU;\n' +
      'uniform float neonLo;\nuniform float neonClear;\nuniform vec2 neonFocusTan;\n' +
      'uniform float neonFocusR;\nvarying vec3 vNeonView;\nvoid main() {',
  )
  fs = replaceOnce(
    fs,
    'fragment',
    'gl_FragColor = vec4( diffuseColor.rgb, alpha );',
    FRAGMENT_BODY.trimStart(),
  )
  // The colour is encoded for the screen after this line, so alpha follows it: the brightest
  // channel, as premultiplied alpha. With max blending a dark skirt or a faded tail then adds
  // no alpha to the transparent canvas (an opaque 1.0 left a dark band over the stage).
  fs = replaceOnce(
    fs,
    'fragment',
    '#include <premultiplied_alpha_fragment>',
    '#include <premultiplied_alpha_fragment>\n' +
      '        gl_FragColor.a = max( gl_FragColor.r, max( gl_FragColor.g, gl_FragColor.b ) );',
  )
  return { vertexShader: vs, fragmentShader: fs }
}
