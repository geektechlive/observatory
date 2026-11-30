/**
 * Old addresses reach their stop in the `?next=1` preview (#289, ADR 0036 and 0040). The route
 * map (`src/lib/routeMap.ts`, unit-tested row by row) is read by `viewRoute` before the app
 * decides what to show, so `/?next=1#sun`, `#orrery?focus=Mars`, `#sky?target=…`, `#orbit?layers=…`
 * and the Earth console's `#layers=…` all open the preview, flown to the stop they name.
 *
 * Only `/` shows the preview, so the `/sun/`, `/sky/` and `/orbit/` shells themselves cannot be
 * driven under the switch yet: the unit tests on the map and `homeTarget` cover them, in both
 * states of the flip constant.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview } from './openingPayload'
import { serveOrbitFeeds } from './orbitPayload'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const panel = (page: Page) => page.locator('aside[data-destination]')
const hash = (page: Page) => page.evaluate(() => window.location.hash)

async function open(page: Page, url: string): Promise<void> {
  await offlineSun(page)
  // The Earth orbit stop opens a satellite, whose groups the page asks for (which also serves the craft).
  const orbit = url.includes('orbit?')
  if (orbit) await serveOrbitFeeds(page, { history: false })
  await gotoPreview(page, { url, craft: !orbit })
}

const STOPS: ReadonlyArray<{
  from: string
  /** The panel's heading, or '' when the stop is named by `data-stop` instead (a satellite). */
  heading: string
  stopId?: string
  tab: string
  hash: RegExp
}> = [
  {
    from: '/?next=1#focus=Mars',
    heading: 'Mars',
    tab: 'Weather',
    hash: /^#place=mars/,
  },
  {
    from: '/?next=1#orrery?focus=Mars',
    heading: 'Mars',
    tab: 'Weather',
    hash: /^#place=mars/,
  },
  { from: '/?next=1#sun', heading: 'Sun', tab: 'Now', hash: /^#place=sun/ },
  {
    from: '/?next=1#layers=quakes',
    heading: 'Earth',
    tab: 'Quakes',
    hash: /^#place=earth&tab=quakes/,
  },
  {
    from: '/?next=1#earth?layers=aurora',
    heading: 'Earth',
    tab: 'Aurora and Kp',
    hash: /^#place=earth&tab=aurora/,
  },
  {
    from: '/?next=1#sky?target=sbc:20000004&t=2026-11-14T22:00:00Z',
    heading: 'Earth',
    tab: "Tonight's sky",
    hash: /place=earth&tab=tonight/,
  },
  {
    from: '/?next=1#orbit?layers=satellites',
    heading: '',
    stopId: 'earth-orbit',
    tab: 'Satellites',
    hash: /^#place=sat:25544&tab=satellites/,
  },
]

for (const stop of STOPS) {
  test(`${stop.from} arrives at ${stop.heading || stop.stopId}, ${stop.tab}`, async ({ page }) => {
    await open(page, stop.from)
    if (stop.stopId !== undefined) {
      await expect(panel(page)).toHaveAttribute('data-stop', stop.stopId, { timeout: 60_000 })
    } else {
      await expect(
        panel(page).getByRole('heading', { name: stop.heading, exact: true }),
      ).toBeVisible({ timeout: 60_000 })
    }
    await expect(panel(page).getByRole('tab', { name: stop.tab, selected: true })).toBeVisible()
    await expect.poll(() => hash(page)).toMatch(stop.hash)
    // The preview, not a classic console.
    await expect(page.locator('[data-preview-home]')).toBeVisible()
    await expect(page.locator('#console-tab-earth')).toHaveCount(0)
    expect(new URL(page.url()).pathname).toBe('/')
  })
}

for (const junk of [
  '/?next=1#__proto__=1&constructor=2&layers=constructor,__proto__',
  '/?next=1#layers=nope',
  `/?next=1#focus=${'a'.repeat(200)}`,
  '/?next=1#sky?target=%',
]) {
  test(`${junk.slice(0, 60)} opens the home and breaks nothing`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await open(page, junk)
    await expect(canvas(page)).toBeVisible()
    await expect(page.locator('[data-preview-home]')).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('without the switch, an old address goes to its console as before', async ({ page }) => {
  await offlineSun(page)
  await page.goto('/?next=0#sun')
  await expect(page.locator('#console-tab-sun')).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/sun/')
  await expect(page.locator('[data-preview-home]')).toHaveCount(0)
})
