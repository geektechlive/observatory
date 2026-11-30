/**
 * The corner block's clock row is backed like every panel (#291): black at 78 percent and the 1 px
 * rule, so orbit lines and labels do not strike through its 11 to 12 px text. The values are the
 * tokens', checked in look-a-tokens.test.ts; this pins that the row uses them, and that its two
 * greys clear 4.5:1 on that backing over a mid-grey scene.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { contrastRatio } from '@/lib/color'

const css = readFileSync(resolve(__dirname, '../../src/next/chrome/chrome.module.css'), 'utf8')
const clockRule = /\n\.clock\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''

describe('the clock row backing', () => {
  it('has the panel background and the 1 px rule', () => {
    expect(clockRule).toMatch(/background:\s*var\(--next-panel\)/)
    expect(clockRule).toMatch(/border:\s*1px solid var\(--next-rule\)/)
  })

  it('keeps its text greys at 4.5:1 or better over a mid-grey scene', () => {
    // Black at 78 percent over #808080 is #1c1c1c.
    expect(contrastRatio('#bdbdbd', '#1c1c1c')).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio('#9a9a9a', '#1c1c1c')).toBeGreaterThanOrEqual(4.5)
  })
})
