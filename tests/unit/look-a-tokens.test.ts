/**
 * Look A tokens and fonts (#277, ADR 0040), preview only until the flip (#292).
 *
 * The tokens live in `src/next/look-a.css`, which only the lazy preview imports, so the
 * default site's first load does not grow. Every text pair clears 4.5:1; the floor is 11 px.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { contrastRatio, oklchToHex, parseOklch } from '@/lib/color'

const root = resolve(__dirname, '../..')
const read = (path: string): string => readFileSync(resolve(root, path), 'utf8')

const lookA = read('src/next/look-a.css')
const tokensCss = read('src/styles/tokens.css')

const block = (css: string): string =>
  css.slice(css.indexOf(':root'), css.indexOf('\n}', css.indexOf(':root')))
const declared = (css: string, name: string): string | undefined =>
  new RegExp(`${name}:\\s*([^;]+);`).exec(block(css))?.[1]?.trim()

/** A look-A token as #rrggbb: a hex literal, or an alias of an oklch token in tokens.css. */
const hexOf = (name: string): string => {
  const value = declared(lookA, name)
  if (value === undefined) throw new Error(`${name} is not declared in look-a.css`)
  if (/^#[0-9a-f]{6}$/i.test(value)) return value
  if (/^#[0-9a-f]{3}$/i.test(value)) return value.replace(/[0-9a-f]/gi, (c) => c + c)
  const alias = /^var\((--[a-z0-9-]+)\)$/.exec(value)?.[1]
  const target = alias ? declared(tokensCss, alias) : undefined
  const parsed = target ? parseOklch(target) : null
  if (!parsed) throw new Error(`${name} (${value}) is neither a hex literal nor a token alias`)
  return oklchToHex(parsed)
}

/** Black at `alpha` over a scene of one grey level, as #rrggbb. */
const panelOver = (scene: number, alpha: number): string => {
  const level = Math.round(scene * (1 - alpha))
  const part = level.toString(16).padStart(2, '0')
  return `#${part}${part}${part}`
}

const PANEL_ALPHA = 0.78
const SURFACES: ReadonlyArray<readonly [string, () => string]> = [
  ['field', () => hexOf('--next-field')],
  ['panel over black', () => panelOver(0, PANEL_ALPHA)],
  // Panels sit over the scene. The dimmest ink still clears 4.5:1 over a scene up to mid grey.
  ['panel over mid grey', () => panelOver(0x80, PANEL_ALPHA)],
]

const TEXT_INK = [
  '--next-ink',
  '--next-ink-2',
  '--next-ink-3',
  '--next-spacecraft',
  '--next-hazard',
  '--next-live',
] as const

describe('look A tokens', () => {
  it('declares the panel as black at 78 percent', () => {
    expect(declared(lookA, '--next-panel')).toMatch(/0\s*0\s*0\s*\/\s*0?\.78/)
  })

  it('has the field pure black and the rules between #1f1f1f and #3a3a3a', () => {
    expect(hexOf('--next-field').toLowerCase()).toBe('#000000')
    expect(hexOf('--next-rule-faint').toLowerCase()).toBe('#1f1f1f')
    expect(hexOf('--next-rule').toLowerCase()).toBe('#2a2a2a')
    expect(hexOf('--next-rule-strong').toLowerCase()).toBe('#3a3a3a')
  })

  it('has the three inks the spec names', () => {
    expect(hexOf('--next-ink').toLowerCase()).toBe('#f2f2f2')
    expect(hexOf('--next-ink-2').toLowerCase()).toBe('#bdbdbd')
    expect(hexOf('--next-ink-3').toLowerCase()).toBe('#9a9a9a')
  })

  it.each(
    TEXT_INK.flatMap((ink) => SURFACES.map(([label, surface]) => [ink, label, surface] as const)),
  )('%s on %s clears 4.5:1', (ink, _label, surface) => {
    expect(contrastRatio(hexOf(ink), surface())).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps cyan for spacecraft and red for hazard by aliasing the existing tokens', () => {
    expect(declared(lookA, '--next-spacecraft')).toBe('var(--signal)')
    expect(declared(lookA, '--next-hazard')).toBe('var(--mcrn)')
  })

  it('keeps every type size at or above the 11px floor', () => {
    const sizes = [...block(lookA).matchAll(/--next-text-[a-z-]+:\s*([^;]+);/g)]
    expect(sizes.length).toBeGreaterThanOrEqual(5)
    for (const [, value] of sizes) {
      const rem = /(\d*\.?\d+)rem/.exec(value ?? '')?.[1]
      const px = /(\d*\.?\d+)px/.exec(value ?? '')?.[1]
      // clamp() lists its smallest value first; that one is the floor.
      if (rem) expect(Number(rem) * 16).toBeGreaterThanOrEqual(11)
      if (px) expect(Number(px)).toBeGreaterThanOrEqual(11)
    }
    expect(declared(lookA, '--next-text-source')).toBe('0.6875rem')
  })

  it('tracks labels between 0.06em and 0.1em', () => {
    const tracking = declared(lookA, '--next-track-label') ?? ''
    const em = Number(/^(\d*\.?\d+)em$/.exec(tracking)?.[1])
    expect(em).toBeGreaterThanOrEqual(0.06)
    expect(em).toBeLessThanOrEqual(0.1)
  })

  it('sets headlines and numbers in Big Shoulders 800 and body in Archivo', () => {
    expect(declared(lookA, '--next-font-headline')).toMatch(/^'Big Shoulders'/)
    expect(declared(lookA, '--next-font-number')).toBe('var(--next-font-headline)')
    expect(declared(lookA, '--next-font-body')).toMatch(/^Archivo,/)
    expect(declared(lookA, '--next-weight-headline')).toBe('800')
  })
})

describe('look A fonts', () => {
  const FONTS = [
    ['public/fonts/big-shoulders-800-latin.woff2', 'OFL-big-shoulders.txt', 30_000],
    ['public/fonts/archivo-latin.woff2', 'OFL-archivo.txt', 40_000],
  ] as const

  it.each(FONTS)('%s is a real woff2 under its size cap', (path, _licence, cap) => {
    expect(existsSync(resolve(root, path)), `${path} must exist`).toBe(true)
    const bytes = readFileSync(resolve(root, path))
    expect(bytes.subarray(0, 4).toString('latin1')).toBe('wOF2')
    expect(statSync(resolve(root, path)).size).toBeLessThan(cap)
  })

  it.each(FONTS)('%s has its OFL licence beside it', (_path, licence) => {
    const file = resolve(root, 'public/fonts', licence)
    expect(existsSync(file), `${licence} must exist`).toBe(true)
    expect(readFileSync(file, 'utf8')).toMatch(/SIL OPEN FONT LICENSE Version 1\.1/i)
  })

  it('declares both faces with swap, from public/fonts, in the preview CSS only', () => {
    expect(lookA).toMatch(/font-family:\s*'Big Shoulders'/)
    expect(lookA).toMatch(/font-family:\s*Archivo/)
    expect(lookA.match(/font-display:\s*swap/g)?.length).toBe(2)
    // The descriptors must match the files: Big Shoulders is a static 800 instance,
    // Archivo keeps a 400 to 600 weight axis. A mismatch means synthetic bold.
    expect(lookA).toMatch(/'Big Shoulders';[^}]*font-weight:\s*800;/)
    expect(lookA).toMatch(/Archivo;[^}]*font-weight:\s*400 600;/)
    expect(lookA).toContain('/fonts/big-shoulders-800-latin.woff2')
    expect(lookA).toContain('/fonts/archivo-latin.woff2')
    expect(read('src/styles/typography.css')).not.toMatch(/Archivo|Big Shoulders/)
    expect(read('index.html')).not.toMatch(/archivo|big-shoulders/i)
  })

  it('is imported by the lazy preview and nothing in the first load', () => {
    expect(read('src/next/NextHome.tsx')).toContain("'./look-a.css'")
    expect(read('src/main.tsx')).not.toContain('look-a')
  })
})
