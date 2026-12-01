/**
 * Cyan is for spacecraft and telemetry, and nothing else (look A, #351). The console panels the
 * stops reuse draw cyan and green through the classic tokens (a miss distance, "Last Quarter", a B
 * flare, an elongation, a low aftershock chance, a selected wavelength). They are in the first load
 * and are never edited, so the preview's `Plate` wrapper re-points those tokens to look A's inks
 * when it is given `calm`. This pins which plates of the checked stops are calm; the page itself is
 * checked in `tests/e2e/preview-colours-351.spec.ts`, which resolves the real colours.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Plate } from '@/next/earth/Plate'

afterEach(cleanup)

const NEXT = join(process.cwd(), 'src', 'next')
/** The stops whose tabs were checked for cyan and green: every plate in them is calm. */
const CHECKED = ['earth/tabs', 'sun/tabs', 'near/tabs', 'mars/tabs', 'moon/tabs', 'today/tabs']
/** The one plate in them that is telemetry: the Deep Space Network's contacts. */
const TELEMETRY_PLATES = ['earth/tabs/DsnTab.tsx']

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : /\.tsx$/.test(name) ? [path] : []
  })
}

const rel = (path: string) => path.slice(NEXT.length + 1)

describe('the stop panels keep cyan for spacecraft and telemetry (#351)', () => {
  it('a calm plate re-points cyan and green to look A ink', () => {
    const { container } = render(
      <Plate calm>
        <p>panel</p>
      </Plate>,
    )

    expect((container.firstElementChild as HTMLElement).className).toMatch(/calm/)
  })

  it('a plate is as the console draws it unless it asks to be calm', () => {
    const { container } = render(
      <Plate>
        <p>panel</p>
      </Plate>,
    )

    expect((container.firstElementChild as HTMLElement).className).not.toMatch(/calm/)
  })

  it('the calm class maps cyan, green and their aliases to the ink scale, not to a colour', () => {
    const css = readFileSync(join(NEXT, 'earth', 'earth.module.css'), 'utf8')
    const block = /\.calm\s*\{([^}]*)\}/.exec(css)?.[1] ?? ''

    for (const token of ['--signal', '--signal-2', '--cyan', '--terminal', '--green']) {
      const line = new RegExp(`${token}:\\s*var\\(--next-ink(-[23])?\\)`).exec(block)
      expect(line, `${token} is mapped to an ink`).not.toBeNull()
    }
  })

  it('every plate in the checked stops is calm, except the Deep Space Network’s telemetry', () => {
    const plates = CHECKED.flatMap((dir) => files(join(NEXT, dir))).flatMap((file) => {
      const opens = readFileSync(file, 'utf8').match(/<Plate\b[^>]*>/g) ?? []
      return opens.map((tag) => ({ file: rel(file), calm: /\bcalm\b/.test(tag) }))
    })

    expect(plates.length).toBeGreaterThan(10)
    const notCalm = [...new Set(plates.filter((p) => !p.calm).map((p) => p.file))].sort()
    expect(notCalm).toEqual([...TELEMETRY_PLATES].sort())
  })

  it('the Sun stage and the selected wavelength are neutral too', () => {
    const tab = readFileSync(join(NEXT, 'sun', 'tabs', 'SunNowTab.tsx'), 'utf8')
    const css = readFileSync(join(NEXT, 'sun', 'sun.module.css'), 'utf8')

    expect(tab).toMatch(/earth\.calm|styles\.calm/)
    expect(css).toMatch(
      /\.stage button\[aria-pressed='true'\]\s*\{[^}]*border-color:\s*var\(--next-ink\)/,
    )
  })

  it('no preview stylesheet draws cyan or green outside the chrome, the orbit chart and the opening', () => {
    const allowed = new Set([
      'look-a.css',
      'orbit/orbit.module.css',
      'opening/opening.module.css',
      'chrome/chrome.module.css',
    ])
    const css = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name)
        return statSync(path).isDirectory() ? css(path) : /\.css$/.test(name) ? [path] : []
      })
    const offenders = css(NEXT)
      .filter((f) => !allowed.has(rel(f)))
      .filter((f) => /var\(--(signal|signal-2|cyan|terminal|green)\b/.test(readFileSync(f, 'utf8')))
      .map(rel)

    expect(offenders).toEqual([])
  })
})
