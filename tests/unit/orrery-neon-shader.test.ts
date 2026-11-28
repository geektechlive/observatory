import { ShaderLib } from 'three'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { describe, expect, it } from 'vitest'

import {
  depthTaper,
  focusClearRadius,
  NEON,
  NEON_ANCHORS,
  ownOrbitClearance,
  patchLineShaders,
} from '@/components/orrery/three/neonShader'

// Importing LineMaterial registers ShaderLib.line, the shader the A1 patch rewrites.
const registers = LineMaterial.name

const real = () => ({
  vertexShader: ShaderLib['line']?.vertexShader ?? '',
  fragmentShader: ShaderLib['line']?.fragmentShader ?? '',
})

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1

describe('A1 shader patch is pinned to three’s line shader', () => {
  it('finds every anchor exactly once in the real shader (fails if three changes them)', () => {
    expect(registers).toBe('LineMaterial')
    const shaders = real()
    for (const anchor of NEON_ANCHORS) {
      const where = anchor.stage === 'vertex' ? shaders.vertexShader : shaders.fragmentShader
      expect(count(where, anchor.text), `${anchor.stage}: ${anchor.text}`).toBe(1)
    }
  })

  it('patches the real shader: taper, profile, and the own-orbit clearance are all in', () => {
    const out = patchLineShaders(real())
    expect(out.vertexShader).toContain('neonDepthRef')
    expect(out.vertexShader).toContain(
      `clamp( pow( neonDepthRef / neonD, 0.3 ), ${NEON.taperFar.toFixed(2)}, ${NEON.taperNear.toFixed(2)} )`,
    )
    expect(out.fragmentShader).toContain('neonClear')
    expect(out.fragmentShader).toContain('smoothstep')
    expect(out.fragmentShader).toContain(NEON.core.toFixed(3))
    expect(out.fragmentShader).toContain(NEON.glow.toFixed(3))
    // The stock colour write is gone: the patch owns the final colour.
    expect(out.fragmentShader).not.toContain('gl_FragColor = vec4( diffuseColor.rgb, alpha );')
  })

  it('writes premultiplied alpha after the colour space step, so a dark skirt is see-through', () => {
    const out = patchLineShaders(real()).fragmentShader
    const premult = out.indexOf('#include <premultiplied_alpha_fragment>')
    const alpha = out.indexOf(
      'gl_FragColor.a = max( gl_FragColor.r, max( gl_FragColor.g, gl_FragColor.b ) );',
    )
    const encode = out.indexOf('#include <colorspace_fragment>')
    expect(alpha).toBeGreaterThan(-1)
    // After the encode, so rgb never exceeds alpha (premultiplied canvas).
    expect(alpha).toBeGreaterThan(encode)
    expect(alpha).toBeGreaterThan(premult)
    // No hard alpha 1.0 left in the colour write.
    expect(out).not.toContain('nGain, 1.0 )')
  })

  it('throws, naming the anchor, when three’s shader no longer matches', () => {
    const shaders = real()
    const drifted = {
      ...shaders,
      vertexShader: shaders.vertexShader.replace('offset *= linewidth;', 'offset *= lineWidth;'),
    }
    expect(() => patchLineShaders(drifted)).toThrow(/offset \*= linewidth;/)
  })

  it('throws when an anchor would match twice', () => {
    const shaders = real()
    const doubled = {
      ...shaders,
      fragmentShader: `${shaders.fragmentShader}\n// gl_FragColor = vec4( diffuseColor.rgb, alpha );`,
    }
    expect(() => patchLineShaders(doubled)).toThrow(/more than once/)
  })
})

describe('A1 line parameters', () => {
  it('is about 4 px wide, mostly core', () => {
    expect(NEON.widthPx).toBeGreaterThanOrEqual(4)
    expect(NEON.widthPx).toBeLessThanOrEqual(4.5)
    expect(NEON.core).toBeGreaterThan(NEON.glow)
  })

  it('tapers from 1.3x near to 0.75x far, in screen pixels', () => {
    expect(NEON.taperNear).toBe(1.3)
    expect(NEON.taperFar).toBe(0.75)
    expect(depthTaper(10, 10)).toBeCloseTo(1, 5)
    expect(depthTaper(10, 0.001)).toBe(1.3)
    expect(depthTaper(10, 1e6)).toBe(0.75)
    // Gentle: one doubling in depth changes the width by about 19 percent, not by half.
    expect(depthTaper(10, 20)).toBeGreaterThan(0.8)
  })

  it('brightens over 0.6 s', () => {
    expect(NEON.brightenMs).toBe(600)
  })
})

describe('a planet’s own orbit fades near it on screen', () => {
  it('is clear at the planet, full beyond the clearance, smooth between', () => {
    const r = 0.1
    expect(ownOrbitClearance(0, r)).toBe(0)
    expect(ownOrbitClearance(0.7 * r, r)).toBe(0)
    expect(ownOrbitClearance(r, r)).toBe(1)
    expect(ownOrbitClearance(5 * r, r)).toBe(1)
    const mid = ownOrbitClearance(0.85 * r, r)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
  })

  it('sizes the clearance as a multiple of the planet’s angular radius', () => {
    expect(focusClearRadius(2, 100)).toBeCloseTo((3.4 * 2) / 100, 8)
    expect(focusClearRadius(2, 0)).toBeGreaterThan(0)
  })
})
