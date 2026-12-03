/**
 * Old paths are the new home (ADR 0036 and 0040, the flip #292). `/sun/`, `/sky/`, `/orbit/`,
 * `/orrery/` and their hashes are rewritten in place to the stop they name, the page is the home
 * (no dial, no console), and the served shells still carry their own title and canonical for a
 * crawler that reads only the HTML. The route map is unit-tested row by row (`route-map.test.ts`);
 * this drives the real pages.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview } from './openingPayload'
import { serveOrbitFeeds } from './orbitPayload'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(120_000)

const where = (page: Page) => page.evaluate(() => window.location.pathname + window.location.hash)
const panel = (page: Page) => page.locator('aside[data-destination]')

async function open(page: Page, url: string): Promise<void> {
  await offlineSun(page)
  const orbit = url.startsWith('/orbit/')
  if (orbit) await serveOrbitFeeds(page, { history: false })
  await gotoPreview(page, { url, craft: !orbit })
}

test.describe('every old path arrives at its stop (ADR 0036, 0040)', () => {
  const ARRIVALS: ReadonlyArray<{
    from: string
    to: RegExp
    heading?: string
    stopId?: string
    tab: string
  }> = [
    { from: '/sun/', to: /^\/#place=sun/, heading: 'Sun', tab: 'Now' },
    { from: '/orrery/#focus=Mars', to: /^\/#place=mars/, heading: 'Mars', tab: 'Now' },
    {
      from: '/sky/#target=sbc:20000004&t=2026-11-14T22:00:00Z',
      to: /place=earth&tab=tonight/,
      heading: 'Earth',
      tab: "Tonight's sky",
    },
    { from: '/sky/', to: /^\/#place=earth&tab=tonight/, heading: 'Earth', tab: "Tonight's sky" },
    {
      from: '/orbit/#layers=satellites',
      to: /^\/#place=sat:25544&tab=satellites/,
      stopId: 'earth-orbit',
      tab: 'Satellites',
    },
    { from: '/#sun', to: /^\/#place=sun/, heading: 'Sun', tab: 'Now' },
    { from: '/#orrery?focus=Mars', to: /^\/#place=mars/, heading: 'Mars', tab: 'Now' },
  ]

  for (const a of ARRIVALS) {
    test(`${a.from} is rewritten in place and opens ${a.heading ?? a.stopId}, ${a.tab}`, async ({
      page,
    }) => {
      await open(page, a.from)
      if (a.stopId !== undefined) {
        await expect(panel(page)).toHaveAttribute('data-stop', a.stopId, { timeout: 60_000 })
      } else if (a.heading !== undefined) {
        await expect(
          panel(page).getByRole('heading', { name: a.heading, exact: true }),
        ).toBeVisible({ timeout: 60_000 })
      }
      await expect(panel(page).getByRole('tab', { name: a.tab, selected: true })).toBeVisible()
      await expect.poll(() => where(page)).toMatch(a.to)
      // The home, not a console: no dial, no header plate.
      await expect(page.locator('[data-preview-home]')).toBeVisible()
      await expect(page.getByRole('tablist', { name: 'Observatory console' })).toHaveCount(0)
      await expect(page.locator('header[role="banner"]')).toHaveCount(0)
      expect(new URL(page.url()).pathname).toBe('/')
    })
  }

  test('?next=1 and ?next=0 in an old link are ignored and neither brings back the classic site', async ({
    page,
  }) => {
    for (const flag of ['1', '0']) {
      await open(page, `/orrery/?next=${flag}#focus=Mars`)
      await expect(panel(page).getByRole('heading', { name: 'Mars', exact: true })).toBeVisible({
        timeout: 60_000,
      })
      await expect(page.locator('[data-preview-home]')).toBeVisible()
      await expect(page.locator('#console-tab-earth')).toHaveCount(0)
    }
  })

  test('a hand-typed old hash is routed too, without a new page load', async ({ page }) => {
    await open(page, '/')
    let loads = 0
    page.on('load', () => {
      loads += 1
    })
    await page.evaluate(() => {
      window.location.hash = '#sun'
    })
    await expect.poll(() => where(page)).toMatch(/^\/#place=sun/)
    await expect(panel(page).getByRole('heading', { name: 'Sun', exact: true })).toBeVisible({
      timeout: 60_000,
    })
    expect(loads).toBe(0)
  })
})

test.describe('each shell answers its own address', () => {
  for (const [path, title, canonical] of [
    ['/orrery/', /^Observatory: /, '/'],
    ['/sun/', /^Sun:/, '/sun/'],
    ['/sky/', /^Sky:/, '/sky/'],
    ['/orbit/', /^Orbit:/, '/orbit/'],
  ] as const) {
    test(`${path} has its title and canonical in the served HTML`, async ({ request }) => {
      const res = await request.get(path)
      expect(res.status()).toBe(200)
      const html = await res.text()
      expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toMatch(title)
      expect(html).toContain(
        `<link rel="canonical" href="https://observatory.geektechlive.com${canonical}" />`,
      )
      expect(html).toContain('<noscript>')
    })
  }

  test('robots.txt, sitemap.xml and llms.txt are served as themselves', async ({ request }) => {
    const robots = await request.get('/robots.txt')
    expect(robots.headers()['content-type']).toContain('text/plain')
    expect(await robots.text()).toContain(
      'Sitemap: https://observatory.geektechlive.com/sitemap.xml',
    )
    const sitemap = await request.get('/sitemap.xml')
    expect(sitemap.headers()['content-type']).toMatch(/xml/)
    const text = await sitemap.text()
    expect(text).not.toContain('/orrery/')
    const llms = await request.get('/llms.txt')
    expect(llms.headers()['content-type']).not.toContain('text/html')
  })
})
