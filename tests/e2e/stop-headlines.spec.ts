/**
 * Per-stop LIVE (#288, ADR 0018's addendum). The light judges the stop on screen by that stop's
 * own headline feeds (`src/next/chrome/stopHealth.ts`). That only holds while a cold load of the
 * stop asks for every one of them, on every tab: a feed that only one tab mounts would hold the
 * light on SYNCING for a visitor who arrived at another. So each stop is cold-loaded at each of its
 * tabs, with the stop's own feeds served as its other specs serve them (so the stop really opens),
 * and each feed's endpoint (`/api/<source name>`) must be asked for.
 *
 * The open tab's own feeds (`TAB_HEADLINES`, #308) are asked for at that tab too. A last
 * pair of tests checks the Moon's Now tab reads Degraded when `sun-moon` answers 503 (#308), and
 * Live when it answers; Mars's Weather tab reads Degraded on a 503 or a reading months old, and
 * Live on a fresh one.
 *
 * Each load first checks the destination panel says the stop and tab it was sent to: a stop that
 * never opened would otherwise pass on the feeds the page asks for anyway (the orrery's bodies).
 */
import { expect, type Page, test } from '@playwright/test'

import { STOP_HEADLINES, TAB_HEADLINES } from '../../src/next/chrome/stopHealth'
import { serveEarthFeeds } from './earthPayload'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview } from './openingPayload'
import { serveOrbitFeeds } from './orbitPayload'
import { STOP_ROUTES } from './stopTabs'
import { serveSunFeeds } from './sunPayload'
import { offlineSun } from './swpc'
import { serveTodayFeeds } from './todayPayload'

test.setTimeout(120_000)

const panel = (page: Page) => page.locator('aside[data-destination]')

function watchApi(page: Page): Set<string> {
  const asked = new Set<string>()
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname
    if (path.startsWith('/api/')) asked.add(path.slice('/api/'.length))
  })
  return asked
}

/** Serves the stop's feeds as its own spec does; true when the opening craft feed is needed too. */
async function serveStop(page: Page, stop: string): Promise<boolean> {
  await offlineSun(page)
  switch (stop) {
    case 'earth':
      await serveEarthFeeds(page)
      return true
    case 'earth-orbit':
      await serveOrbitFeeds(page)
      return false
    case 'sun':
      await serveSunFeeds(page)
      return false
    default:
      await serveNearFeeds(page)
      return false
  }
}

test('a cold load of home, past the opening, asks for its headline feeds', async ({ page }) => {
  const asked = watchApi(page)
  await offlineSun(page)
  await serveTodayFeeds(page)
  await gotoPreview(page, { craft: false })
  await expect(page.locator('[data-today-hub]')).toBeVisible({ timeout: 60_000 })
  await expect
    .poll(() => STOP_HEADLINES.home.filter((s) => !asked.has(s)), { timeout: 30_000 })
    .toEqual([])
})

for (const route of STOP_ROUTES) {
  for (const tab of route.tabs) {
    test(`a cold load of ${route.stop} at its ${tab} tab asks for the stop's headline feeds`, async ({
      page,
    }) => {
      const asked = watchApi(page)
      const craft = await serveStop(page, route.stop)
      await gotoPreview(page, { craft, url: `/?next=1#place=${route.place}&tab=${tab}` })
      await expect(panel(page)).toHaveAttribute('data-stop', route.stop, { timeout: 60_000 })
      await expect(panel(page)).toHaveAttribute('data-tab', tab)
      const stopId = route.stop as keyof typeof TAB_HEADLINES
      const own: readonly string[] =
        (TAB_HEADLINES[stopId] as Record<string, readonly string[]>)[tab] ?? []
      const headlines = [...STOP_HEADLINES[stopId], ...own]
      await expect
        .poll(() => headlines.filter((s) => !asked.has(s)), { timeout: 40_000 })
        .toEqual([])
    })
  }
}

const light = (page: Page) => page.locator('[data-live-light]')

test("the Moon's Now tab does not read Live while sun-moon answers 503 (#308)", async ({
  page,
}) => {
  await serveStop(page, 'moon')
  // Registered after the stop's feeds: the last route registered answers first.
  await page.route('**/api/sun-moon*', (route) =>
    route.fulfill({ status: 503, contentType: 'text/plain', body: 'test' }),
  )
  await gotoPreview(page, { craft: false, url: '/?next=1#place=moon&tab=now' })
  await expect(panel(page)).toHaveAttribute('data-tab', 'now', { timeout: 60_000 })
  await expect(light(page)).toHaveAttribute('data-status', 'degraded', { timeout: 40_000 })
})

const marsCases = [
  { name: 'does not read Live while mars-weather answers 503', mars: 'down', status: 'degraded' },
  { name: 'does not read Live on a reading months old', mars: { daysOld: 96 }, status: 'degraded' },
  { name: 'reads Live on a fresh reading', mars: { daysOld: 1 }, status: 'live' },
] as const

for (const c of marsCases) {
  test(`the Mars Weather tab ${c.name} (#308)`, async ({ page }) => {
    await offlineSun(page)
    await serveNearFeeds(page, { mars: c.mars })
    await gotoPreview(page, { craft: false, url: '/?next=1#place=mars&tab=weather' })
    await expect(panel(page)).toHaveAttribute('data-tab', 'weather', { timeout: 60_000 })
    await expect(light(page)).toHaveAttribute('data-status', c.status, { timeout: 40_000 })
  })
}

test("the Moon's Now tab reads Live when sun-moon answers (#308)", async ({ page }) => {
  await serveStop(page, 'moon')
  await gotoPreview(page, { craft: false, url: '/?next=1#place=moon&tab=now' })
  await expect(panel(page)).toHaveAttribute('data-tab', 'now', { timeout: 60_000 })
  await expect(light(page)).toHaveAttribute('data-status', 'live', { timeout: 40_000 })
})
