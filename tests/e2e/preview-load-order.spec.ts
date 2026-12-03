/**
 * The order the preview home loads in (#333, #334, ADR 0017's 2026-12-02 addendum). The flip makes
 * the orrery every visitor's first page, so on a slow link two things are pinned:
 *
 *  1. The craft data (`/api/orrery-bodies`, the one feed the first frame waits for) is asked for
 *     alongside the orrery's chunks, not after the page has run, and the page then uses that same
 *     request instead of making a second.
 *  2. What the first frame does not need (NOAA's live Sun image, the close approaches) starts
 *     only after the poster lifts, so none of it competes with the craft data for the link. The
 *     poster still lifts when the renderer is up and the craft data is in, or has failed.
 */
import { expect, type Page, test } from '@playwright/test'

import { orreryCanvas, serveOpeningCraft } from './openingPayload'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(120_000)

const BODIES = '/api/orrery-bodies'
const poster = (page: Page) => page.locator('[data-next-poster]')

/** Every request the page makes to a feed that is deferred, in the order they leave. */
function watchOrder(page: Page): string[] {
  const log: string[] = []
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (url.pathname === '/api/orrery-neo') log.push('neo')
    if (url.hostname === 'services.swpc.noaa.gov' && url.pathname.includes('suvi')) log.push('suvi')
  })
  return log
}

test('the craft data is requested once, before the orrery page has run', async ({ page }) => {
  await offlineSun(page)
  await serveOpeningCraft(page)
  let bodiesRequests = 0
  let askedBeforePage = false
  let release!: () => void
  const asked = new Promise<void>((resolve) => {
    release = resolve
  })
  page.on('request', (req) => {
    if (new URL(req.url()).pathname !== BODIES) return
    bodiesRequests += 1
    release()
  })
  // The page's chunk is held until the craft data has been asked for. With the old order (the
  // feed starts when the page runs) it would never be, and the hold would end at the cap below.
  await page.route('**/assets/OrreryPage-*.js', async (route) => {
    const cap = new Promise<boolean>((resolve) =>
      setTimeout(() => {
        resolve(false)
      }, 20_000),
    )
    askedBeforePage = await Promise.race([asked.then(() => true), cap])
    await route.continue()
  })
  await page.goto('/?next=1')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'running', {
    timeout: 60_000,
  })
  expect(askedBeforePage).toBe(true)
  expect(bodiesRequests).toBe(1)
})

test('the live Sun and the close approaches wait for the poster to lift', async ({ page }) => {
  const log = watchOrder(page)
  await offlineSun(page)
  await serveOpeningCraft(page)
  // The craft data is held back (a route added later runs first, then hands on to the one
  // above), so the renderer is up and drawing while the poster stays.
  let answer!: () => void
  const held = new Promise<void>((resolve) => {
    answer = resolve
  })
  await page.route(`**${BODIES}`, async (route) => {
    await held
    await route.fallback()
  })
  await page.goto('/?next=1')
  await expect(page.locator('[data-orrery-mode="webgl"]')).toHaveCount(1, { timeout: 60_000 })
  await expect(poster(page)).toHaveAttribute('data-state', 'shown')
  // Time for anything that was going to start to have started.
  await page.waitForTimeout(2500)
  expect(log).toEqual([])
  answer()
  await expect(poster(page)).toHaveAttribute('data-state', /lifting|gone/, { timeout: 30_000 })
  await expect.poll(() => log.includes('neo'), { timeout: 30_000 }).toBe(true)
  await expect.poll(() => log.includes('suvi'), { timeout: 30_000 }).toBe(true)
})

test('a craft feed that fails still lifts the poster, and the rest then loads', async ({
  page,
}) => {
  const log = watchOrder(page)
  await offlineSun(page)
  await page.route(`**${BODIES}`, (route) =>
    route.fulfill({ status: 500, contentType: 'text/plain', body: 'test' }),
  )
  await page.goto('/?next=1')
  await expect(poster(page)).toHaveCount(0, { timeout: 60_000 })
  await expect.poll(() => log.includes('neo'), { timeout: 30_000 }).toBe(true)
})

test('the default /orrery/ does not ask for the craft data before its page has run', async ({
  page,
}) => {
  await offlineSun(page)
  await serveOpeningCraft(page)
  let bodiesRequests = 0
  let seenWhileHeld = -1
  page.on('request', (req) => {
    if (new URL(req.url()).pathname === BODIES) bodiesRequests += 1
  })
  // The page's chunk is held for a few seconds: a boot that asked for the feed early (the
  // preview's order) would have asked by then. The default site asks only once the page runs.
  await page.route('**/assets/OrreryPage-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    seenWhileHeld = bodiesRequests
    await route.continue()
  })
  await page.goto('/orrery/?next=0')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-lines', 'classic', {
    timeout: 60_000,
  })
  expect(seenWhileHeld).toBe(0)
  expect(bodiesRequests).toBe(1)
})
