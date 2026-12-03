import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

// @ts-expect-error plain ESM script, no type declarations
import * as shells from '../../scripts/view-shells.mjs'
import { ALL_VIEWS_ARE_HOME } from '../../src/lib/routeMap'
import { CONSOLE_VIEWS, type ConsoleView, SITE_ORIGIN, VIEW_META } from '../../src/lib/viewMeta'

const renderShell = (shells as { renderShell: (html: string, view: ConsoleView) => string })
  .renderShell
const shellViews = (shells as { shellViews: ConsoleView[] }).shellViews

// The flip (#292, done 2026-12-03): `/` is the orrery, so `/orrery/` puts its canonical on `/`, and
// the home's poster (static HTML the build writes into dist/index.html, #332) must not reach
// another shell.
interface FlipShells {
  renderShell: (html: string, view: ConsoleView, flipped?: boolean) => string
  canonicalPath: (view: ConsoleView, flipped?: boolean) => string
  indexablePaths: (flipped?: boolean) => string[]
  POSTER_START: string
  POSTER_END: string
}
const flip = shells as unknown as FlipShells

// The static shells (ADR 0036, #232): each view's URL answers HTML that already says what the
// view is. `pnpm verify` runs unit tests before the build, so they render from the source
// index.html with the same function the build script calls.

const ROOT = join(import.meta.dirname, '..', '..')
const indexHtml = readFileSync(join(ROOT, 'index.html'), 'utf8')
const shell = (view: ConsoleView): string => renderShell(indexHtml, view)

function meta(html: string, attr: 'property' | 'name', key: string): string | undefined {
  return new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`).exec(html)?.[1]
}
const title = (html: string) => /<title>([^<]*)<\/title>/.exec(html)?.[1]
const canonical = (html: string) => /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1]
function jsonLd(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(
    (m) => JSON.parse(m[1] ?? '') as Record<string, unknown>,
  )
}
const noscript = (html: string) => /<noscript>[\s\S]*?<\/noscript>/.exec(html)?.[0] ?? ''

describe('the view list', () => {
  it('has a shell for every view but Earth, whose page is index.html', () => {
    expect([...shellViews].sort()).toEqual(CONSOLE_VIEWS.filter((v) => v !== 'earth').sort())
  })

  it('gives every view its own path and title', () => {
    const paths = CONSOLE_VIEWS.map((v) => VIEW_META[v].path)
    expect(new Set(paths).size).toBe(5)
    expect(paths).toEqual(['/', '/orrery/', '/sun/', '/sky/', '/orbit/'])
    // `/orrery/` shares the home's title: it canonicals to `/` and must not compete with it.
    expect(VIEW_META.orrery.title).toBe(VIEW_META.earth.title)
    expect(new Set(CONSOLE_VIEWS.map((v) => VIEW_META[v].title)).size).toBe(4)
    expect(new Set(CONSOLE_VIEWS.map((v) => VIEW_META[v].subtitle)).size).toBe(5)
  })

  it('takes no imports, so Node runs it as it is (like horizons.ts)', () => {
    const source = readFileSync(join(ROOT, 'src', 'lib', 'viewMeta.ts'), 'utf8')
    expect(source).not.toMatch(/^\s*import\s/m)
  })
})

describe.each(shellViews)('the %s shell', (view) => {
  const html = shell(view)
  const url = `${SITE_ORIGIN}${flip.canonicalPath(view)}`

  it('has its own title, in step with document.title', () => {
    expect(title(html)).toBe(VIEW_META[view].title)
    // `/orrery/` canonicals to `/`, so it carries the home's title on purpose.
    if (view !== 'orrery') expect(title(html)).not.toBe(title(indexHtml))
  })

  it('has its own description, not the home page’s', () => {
    const description = meta(html, 'name', 'description') ?? ''
    expect(description.length).toBeGreaterThan(60)
    expect(description.length).toBeLessThanOrEqual(200)
    expect(description).not.toBe(meta(indexHtml, 'name', 'description'))
  })

  it('points the canonical, og:url at its canonical trailing-slash URL', () => {
    expect(canonical(html)).toBe(url)
    expect(meta(html, 'property', 'og:url')).toBe(url)
  })

  it('keeps og and twitter in step', () => {
    expect(meta(html, 'property', 'og:title')).toBe(title(html))
    expect(meta(html, 'name', 'twitter:title')).toBe(meta(html, 'property', 'og:title'))
    expect(meta(html, 'name', 'twitter:description')).toBe(meta(html, 'property', 'og:description'))
    expect(meta(html, 'property', 'og:description')).toBe(meta(html, 'name', 'description'))
  })

  it('carries one WebApplication block that parses and matches the page', () => {
    const blocks = jsonLd(html)
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      url,
      isAccessibleForFree: true,
      operatingSystem: 'Web',
      description: meta(html, 'name', 'description'),
    })
    expect(blocks[0]?.['name']).toBeTruthy()
    expect(blocks[0]?.['applicationCategory']).toBeTruthy()
  })

  it('says what the view shows, with plain links to all five views', () => {
    const text = noscript(html)
    expect(text).toContain('Sources:')
    for (const v of CONSOLE_VIEWS) expect(text).toContain(`<a href="${VIEW_META[v].path}">`)
  })

  it('keeps the app: same module script, no second copy of the home page’s tags', () => {
    expect(html).toContain('<script type="module" src="/src/main.tsx"></script>')
    expect(html.match(/rel="canonical"/g)).toHaveLength(1)
    expect(html).not.toContain('id="ld-website"')
  })

  it('keeps its share image and alt text in step across og and twitter', () => {
    expect(meta(html, 'name', 'twitter:image')).toBe(meta(html, 'property', 'og:image'))
    expect(meta(html, 'name', 'twitter:image:alt')).toBe(meta(html, 'property', 'og:image:alt'))
  })
})

describe('the shells share the home card (#292)', () => {
  it('every shell previews as the home does', () => {
    for (const view of shellViews) {
      expect(meta(shell(view), 'property', 'og:image')).toBe(
        meta(indexHtml, 'property', 'og:image'),
      )
      expect(meta(shell(view), 'name', 'twitter:image')).toBe(
        meta(indexHtml, 'name', 'twitter:image'),
      )
      expect(meta(shell(view), 'property', 'og:image:alt')).toBe(
        meta(indexHtml, 'property', 'og:image:alt'),
      )
    }
  })

  it('the old per-view cards are gone', () => {
    expect(existsSync(join(ROOT, 'public', 'og-orrery.png'))).toBe(false)
    expect(existsSync(join(ROOT, 'public', 'og-image.png'))).toBe(false)
  })
})

describe('the flip is set (#289, #292)', () => {
  it('renders every shell flipped by default', () => {
    expect(ALL_VIEWS_ARE_HOME).toBe(true)
    for (const view of shellViews) {
      expect(flip.renderShell(indexHtml, view)).toBe(flip.renderShell(indexHtml, view, true))
    }
    expect(canonical(shell('orrery'))).toBe(`${SITE_ORIGIN}/`)
    // The unflipped shape is still what the function makes when asked.
    expect(canonical(flip.renderShell(indexHtml, 'orrery', false))).toBe(`${SITE_ORIGIN}/orrery/`)
  })

  it('flipped, /orrery/ puts its canonical, og:url and app URL on /, and shares the home card', () => {
    const html = flip.renderShell(indexHtml, 'orrery', true)
    expect(canonical(html)).toBe(`${SITE_ORIGIN}/`)
    expect(meta(html, 'property', 'og:url')).toBe(`${SITE_ORIGIN}/`)
    expect(jsonLd(html)[0]?.['url']).toBe(`${SITE_ORIGIN}/`)
    expect(meta(html, 'property', 'og:image')).toBe(meta(indexHtml, 'property', 'og:image'))
    expect(meta(html, 'name', 'twitter:image')).toBe(meta(indexHtml, 'name', 'twitter:image'))
    expect(meta(html, 'property', 'og:image:alt')).toBe(meta(indexHtml, 'property', 'og:image:alt'))
  })

  it.each(shellViews.filter((v) => v !== 'orrery'))(
    'flipped, /%s/ keeps its own canonical and card',
    (view) => {
      expect(flip.renderShell(indexHtml, view, true)).toBe(flip.renderShell(indexHtml, view, false))
    },
  )

  it('names the canonical path of each view in both states', () => {
    expect(CONSOLE_VIEWS.map((v) => flip.canonicalPath(v, false))).toEqual(
      CONSOLE_VIEWS.map((v) => VIEW_META[v].path),
    )
    expect(flip.canonicalPath('orrery', true)).toBe('/')
    expect(flip.canonicalPath('sun', true)).toBe('/sun/')
  })

  it('has a sitemap and llms.txt that list the pages indexed now', () => {
    const sitemap = readFileSync(join(ROOT, 'public', 'sitemap.xml'), 'utf8')
    const llms = readFileSync(join(ROOT, 'public', 'llms.txt'), 'utf8')
    const inSitemap = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1])
    const inLlms = [...llms.matchAll(/\]\((https:\/\/observatory\.geektechlive\.com[^)]*)\)/g)].map(
      (m) => m[1],
    )
    const want = flip.indexablePaths().map((p) => `${SITE_ORIGIN}${p}`)
    expect(inSitemap).toEqual(want)
    expect(inLlms).toEqual(want)
    // The page that canonicals to `/` is in neither list.
    expect(want).toEqual(['/', '/sun/', '/sky/', '/orbit/'].map((p) => `${SITE_ORIGIN}${p}`))
  })
})

describe('no shell carries the home poster (#289, spec "The opening as built")', () => {
  const poster = `${flip.POSTER_START}<div id="poster">Observatory</div><style>#poster{}</style>${flip.POSTER_END}`
  const withPoster = indexHtml.replace('<body>', `<body>\n${poster}`)

  it('the markers are comments, so index.html stays valid', () => {
    expect(flip.POSTER_START).toMatch(/^<!--.*-->$/)
    expect(flip.POSTER_END).toMatch(/^<!--.*-->$/)
  })

  it.each([false, true])('is stripped from every shell (flipped: %s)', (flipped) => {
    expect(withPoster).toContain('id="poster"')
    for (const view of shellViews) {
      const html = flip.renderShell(withPoster, view, flipped)
      expect(html).not.toContain('id="poster"')
      expect(html).not.toContain(flip.POSTER_START)
      // Nothing else in the shell is lost: it equals the shell of an index without the poster.
      expect(html).toBe(flip.renderShell(indexHtml, view, flipped))
    }
  })

  it('leaves the home page’s own file alone, and today’s index.html has none', () => {
    expect(indexHtml).not.toContain(flip.POSTER_START)
  })

  it('throws when a poster is opened and never closed', () => {
    const broken = indexHtml.replace('<body>', `<body>${flip.POSTER_START}<div id="poster"></div>`)
    expect(() => flip.renderShell(broken, 'sun')).toThrow(/poster/)
  })
})

// The poster in the `/` shell (#332). The build writes it into dist/index.html only when the flip's
// constant is set (it is, since #292); source index.html never has it.
describe('the home shell carries the poster from the flip (#332)', () => {
  const renderHome = (
    shells as unknown as { renderHome: (html: string, flipped?: boolean) => string }
  ).renderHome
  const flipped = renderHome(indexHtml, true)
  const between = (html: string) =>
    html.slice(
      html.indexOf(flip.POSTER_START),
      html.indexOf(flip.POSTER_END) + flip.POSTER_END.length,
    )

  it('writes the poster by default, and leaves the home as it is unflipped', () => {
    expect(renderHome(indexHtml, false)).toBe(indexHtml)
    expect(renderHome(indexHtml)).toBe(flipped)
    expect(flipped).not.toBe(indexHtml)
  })

  it('puts the poster first in the body, inside its markers, so it paints with the HTML', () => {
    const body = flipped.slice(flipped.indexOf('<body>') + '<body>'.length)
    expect(body.trimStart().startsWith(flip.POSTER_START)).toBe(true)
    expect(flipped).toContain('data-next-poster')
    expect(flipped.indexOf(flip.POSTER_START)).toBeLessThan(flipped.indexOf('<div id="root">'))
  })

  it('needs no stylesheet, token or script: inline CSS in hex, no var(), no script tag', () => {
    const block = between(flipped)
    expect(block).toContain('<style>')
    expect(block).not.toMatch(/var\(/)
    expect(block).not.toMatch(/<script/i)
    expect(block).not.toMatch(/\son\w+=/i)
    expect(block).not.toMatch(/oklch/)
  })

  it('does not cover the noscript message, and lifts itself if no script ever runs', () => {
    const block = between(flipped)
    expect(block).toMatch(/<noscript>\s*<style>[^<]*\[data-next-poster\][^<]*display:\s*none/)
    expect(block).toMatch(/animation:[^;]*\d+s/)
  })

  it('reaches no other shell, flipped or not', () => {
    for (const view of shellViews) {
      expect(flip.renderShell(flipped, view, true)).not.toContain('data-next-poster')
      expect(flip.renderShell(flipped, view, false)).toBe(flip.renderShell(indexHtml, view, false))
    }
  })

  it('keeps the load tags the same in the home and every shell (ADR 0017)', () => {
    const loadTags = (shells as { loadTags: (html: string) => string[] }).loadTags
    for (const view of shellViews) {
      expect(loadTags(flip.renderShell(flipped, view, true))).toEqual(loadTags(flipped))
    }
    expect(loadTags(flipped)).toEqual(loadTags(indexHtml))
  })

  it('takes no imports, so Node runs it as it is (it is built into the shell by the script)', () => {
    const source = readFileSync(join(ROOT, 'src', 'next', 'opening', 'shellPoster.ts'), 'utf8')
    expect(source).not.toMatch(/^\s*import\s/m)
  })

  it('throws when index.html has no body to put it in', () => {
    expect(() => renderHome(indexHtml.replace('<body>', '<main>'), true)).toThrow(/body/)
  })

  it('does not stack a second poster on a home that has one', () => {
    expect(renderHome(flipped, true)).toBe(flipped)
  })
})

describe('the home page (index.html)', () => {
  it('has og:url with the trailing slash, as the canonical', () => {
    expect(meta(indexHtml, 'property', 'og:url')).toBe(`${SITE_ORIGIN}/`)
    expect(canonical(indexHtml)).toBe(`${SITE_ORIGIN}/`)
  })

  it('has a title equal to Earth’s document.title', () => {
    expect(title(indexHtml)).toBe(VIEW_META.earth.title)
  })

  it('carries WebSite and WebApplication JSON-LD that parse', () => {
    const types = jsonLd(indexHtml).map((b) => b['@type'])
    expect(types.sort()).toEqual(['WebApplication', 'WebSite'])
    for (const block of jsonLd(indexHtml)) expect(block['url']).toBe(`${SITE_ORIGIN}/`)
  })

  it('links the five views for a visitor without JavaScript', () => {
    const text = noscript(indexHtml)
    for (const v of CONSOLE_VIEWS) expect(text).toContain(`<a href="${VIEW_META[v].path}">`)
  })

  it('needs no CSP change for the JSON-LD: script-src has no inline allowance to open', () => {
    // A `type="application/ld+json"` script is a data block: the HTML spec's "prepare the
    // script element" returns for it before the CSP inline check, so nothing runs and
    // nothing is blocked. The policy stays as it is.
    const headers = readFileSync(join(ROOT, 'public', '_headers'), 'utf8')
    expect(/script-src[^;]*unsafe-inline/.test(headers)).toBe(false)
  })
})

describe('renderShell refuses to ship a stale shell', () => {
  it('throws when index.html loses a tag it rewrites', () => {
    const broken = indexHtml.replace(/<link rel="canonical"[^>]*>/, '')
    expect(() => renderShell(broken, 'orrery')).toThrow(/canonical/)
  })

  it('throws for Earth, which has no shell', () => {
    expect(() => renderShell(indexHtml, 'earth')).toThrow()
  })

  it('escapes "<" in the JSON-LD so no value can close the script', () => {
    expect(shell('orrery')).not.toMatch(/ld\+json[^>]*>[^<]*<(?!\/script>)/)
  })
})

describe('the build', () => {
  it('writes the shells after vite build', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>
    }
    const steps = (pkg.scripts['build'] ?? '').split('&&').map((s) => s.trim())
    expect(steps.indexOf('node scripts/view-shells.mjs')).toBeGreaterThan(
      steps.indexOf('vite build'),
    )
    expect(steps).toContain('vite build')
  })

  it('leaves the Functions route as it is (no Function serves a view)', () => {
    const routes = JSON.parse(readFileSync(join(ROOT, 'public', '_routes.json'), 'utf8')) as {
      include: string[]
    }
    expect(routes.include).toEqual(['/api/*'])
  })
})

describe('the first load stays the same in every shell (ADR 0017)', () => {
  const loadTags = (shells as { loadTags: (html: string) => string[] }).loadTags
  // What `vite build` adds to dist/index.html: the entry script, preloads and stylesheet.
  const built = indexHtml.replace(
    '</head>',
    '<script type="module" crossorigin src="/assets/index-abc.js"></script>\n' +
      '<link rel="modulepreload" crossorigin href="/assets/vendor-def.js">\n' +
      '<link rel="stylesheet" crossorigin href="/assets/index-ghi.css">\n</head>',
  )

  it('finds the built load tags', () => {
    expect(loadTags(built).length).toBeGreaterThanOrEqual(5)
  })

  it.each(shellViews)('%s keeps every script, preload and stylesheet tag of index.html', (view) => {
    expect(loadTags(renderShell(built, view))).toEqual(loadTags(built))
  })
})
