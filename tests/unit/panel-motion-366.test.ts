/**
 * The orrery lays its labels out round the destination panel and the Today hub (#343), and asks for
 * a frame when a panel changes size, ends an animation, or comes or goes (OrreryPage.tsx). A panel
 * that moved by a transform or a transition alone (no size change, no animation) would be seen by
 * none of those, and labels would stay against its old box (#366). None does today: the panels
 * enter with a CSS animation (its `animationend` is listened for), and everything else about them
 * is a size. This pins that, so a panel that starts to slide by a transition must also be wired to
 * the label layout, in the same change.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const FILES = ['src/next/destination/destination.module.css', 'src/next/today/today.module.css']

/** The stylesheet without comments and without its `@keyframes` blocks (an animation is heard). */
function withoutKeyframes(file: string): string {
  const css = readFileSync(resolve(__dirname, '../..', file), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  )
  let out = ''
  let i = 0
  while (i < css.length) {
    const at = css.indexOf('@keyframes', i)
    if (at === -1) {
      out += css.slice(i)
      break
    }
    out += css.slice(i, at)
    let depth = 0
    let j = css.indexOf('{', at)
    for (; j < css.length; j += 1) {
      if (css[j] === '{') depth += 1
      if (css[j] === '}') {
        depth -= 1
        if (depth === 0) break
      }
    }
    i = j + 1
  }
  return out
}

describe('the label layout hears every way a panel can move (#366)', () => {
  for (const file of FILES) {
    it(`${file} moves nothing by a transition or a transform outside an animation`, () => {
      const css = withoutKeyframes(file)

      const moves = [
        ...css.matchAll(
          /(?:^|[;{\s])(transition[\w-]*|transform|translate|scale|rotate)\s*:\s*([^;}]+)/g,
        ),
      ]
        .map((m) => `${m[1] ?? ''}: ${(m[2] ?? '').trim()}`)
        // Turning a transition off is the opposite of the concern.
        .filter((d) => d !== 'transition: none')

      expect(moves).toEqual([])
    })
  }

  it('no preview component moves anything with an inline transform', () => {
    const dir = resolve(__dirname, '../../src/next')
    const files = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) =>
      f.endsWith('.tsx'),
    )

    expect(files.length).toBeGreaterThan(10)
    for (const file of files) {
      const source = readFileSync(resolve(dir, file), 'utf8')
      expect(source, file).not.toMatch(/style=\{\{[^}]*(transform|translate)/)
    }
  })

  it('the page listens for a panel’s own animationend, size change and arrival', () => {
    const page = readFileSync(
      resolve(__dirname, '../../src/components/orrery/OrreryPage.tsx'),
      'utf8',
    )

    expect(page).toContain("box.addEventListener('animationend', risen)")
    expect(page).toContain('new ResizeObserver(redraw)')
    expect(page).toContain('new MutationObserver(')
  })
})
