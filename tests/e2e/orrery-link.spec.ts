/**
 * Orrery links at the home (#108; rebuilt for #383 after the flip deleted the classic
 * `/orrery/#t=…&focus=…&preset=…` spec). What an address does now is written down in
 * `docs/reference/orrery.md`: the place is `#place=…`, `t` pauses the clock on that moment, a
 * preset is not part of it, and an old `#orrery?…` link is rewritten to it.
 *
 * Where each of the old cases lives now (the date link itself is #382):
 * - a name as a focus (`focus=voyager-1`) and a dated link: here;
 * - a preset link, "a preset chosen with something selected keeps both", "the Earth-Moon view
 *   round-trips": gone. A preset is not written to the address at the home (`orrery-scene-time
 *   .spec.ts`, `destination-address.test.ts`: "preset and detail are dropped", #382), so there is
 *   no link to follow;
 * - an address edited by hand: `destination-panel.spec.ts` (an address with a place and a tab
 *   restores them) and `orrery-scene-time.spec.ts` (a hand-typed `t`);
 * - an unknown focus, and the Earth view's `layers` link: `destination-panel.spec.ts` (an unknown
 *   place opens nothing) and `preview-old-addresses.spec.ts` (junk opens the home);
 * - a link that waits out a failed bodies fetch: here.
 */
import { expect, type Page, test } from '@playwright/test'

import { openHome } from './homeOpen'
import { subjectOf, waitForPanel } from './panelHelpers'
import { offlineSun } from './swpc'
import { voyager1 } from './voyagerPayload'

test.setTimeout(120_000)
test.use({ viewport: { width: 1440, height: 900 } })
test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})

const hash = (page: Page) => page.evaluate(() => window.location.hash)
const historyLength = (page: Page) => page.evaluate(() => window.history.length)

async function mockBodies(page: Page) {
  const now = new Date().toISOString()
  await page.route('**/api/orrery-bodies', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'X-Data-Age': '3600' },
      body: JSON.stringify({
        generatedAt: now,
        coarseFetchedAt: now,
        frame: 'ecliptic-J2000',
        center: 'Sun',
        timeScale: 'TDB',
        units: { position: 'au', velocity: 'au/day' },
        sourceType: 'ephemeris',
        provider: 'jpl-horizons',
        bodies: [voyager1()],
        missing: [],
      }),
    }),
  )
}

test('a dated link with a craft by name opens Voyager 1 on its heliopause day, paused; a scrub rewrites it in place', async ({
  page,
}) => {
  await mockBodies(page)
  await openHome(page, '/#orrery?t=2012-08-25&focus=voyager-1', { controls: false })
  await waitForPanel(page)
  await expect(subjectOf(page, 'Voyager 1')).toBeVisible()
  const timeBar = page.getByRole('group', { name: 'Simulation time' })
  await expect(timeBar.locator('output')).toContainText('2012-08-25')
  await expect(timeBar.getByRole('button', { name: 'Play' })).toBeVisible()
  await expect.poll(() => hash(page)).toBe('#t=2012-08-25T00:00:00Z&place=naif:-31&tab=now')

  const before = await historyLength(page)
  await timeBar.getByRole('slider').focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => hash(page)).toContain('t=2012-08-26T00:00:00Z')
  expect(await historyLength(page)).toBe(before)
})

test('a link waits out a failed bodies fetch, and the visitor can still move on', async ({
  page,
}) => {
  let tries = 0
  await page.route('**/api/orrery-bodies', (route) => {
    tries += 1
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' })
  })
  await openHome(page, '/#place=naif:-31&tab=now', { controls: false })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
  // The first try and three retries, about 7 s of backoff: then the query has failed.
  await expect.poll(() => tries, { timeout: 30_000 }).toBe(4)
  // The link is kept, not dropped as unknown, while the data it names is down.
  expect(await hash(page)).toContain('place=naif:-31')

  await page.getByRole('combobox', { name: /find/i }).fill('mars')
  await page.getByRole('option', { name: 'Mars' }).click()
  await expect.poll(() => hash(page)).toContain('place=mars')
})
