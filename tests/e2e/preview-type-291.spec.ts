/**
 * The preview's type rules (#291 review, build spec "Type"): Big Shoulders is for names and
 * headlines that stay put; a number that follows a feed (magnitudes, Kp, km/s, counts) is Archivo
 * with tabular figures. This opens every stop at every tab and fails on any element that holds a
 * digit in its own text and is drawn in the headline face, apart from the panel's title.
 */
import { expect, type Page, test } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview } from './openingPayload'
import { serveOrbitFeeds } from './orbitPayload'
import { STOP_ROUTES } from './stopTabs'
import { serveSunFeeds } from './sunPayload'
import { offlineSun } from './swpc'
import { serveTodayFeeds } from './todayPayload'

test.setTimeout(120_000)
test.use({ viewport: { width: 1440, height: 900 } })

const panel = (page: Page) => page.locator('aside[data-destination]')

/** Runs in the page: elements under `root` whose own text holds a digit and whose face is Big Shoulders. */
function offendersIn(root: Element): string[] {
  const out: string[] = []
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    if (el.tagName === 'H2') continue
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent ?? '')
      .join('')
      .trim()
    if (!/\d/.test(own)) continue
    const face = getComputedStyle(el).fontFamily
    if (/big shoulders/i.test(face.split(',')[0] ?? '')) out.push(`${el.className}: ${own}`)
  }
  return out
}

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

for (const tab of ['Today', 'Launches', 'News', 'Picture of the day']) {
  test(`home hub / ${tab}: no live number is set in Big Shoulders`, async ({ page }) => {
    await offlineSun(page)
    await serveTodayFeeds(page)
    await gotoPreview(page, { craft: false })
    const hub = page.locator('[data-today-hub]')
    await expect(hub).toBeVisible({ timeout: 60_000 })
    await hub.getByRole('tab', { name: tab }).click()
    await page.waitForTimeout(1000)
    expect(await hub.evaluate(offendersIn)).toEqual([])
  })
}

for (const route of STOP_ROUTES) {
  for (const tab of route.tabs) {
    test(`${route.stop} / ${tab}: no live number is set in Big Shoulders`, async ({ page }) => {
      const craft = await serveStop(page, route.stop)
      await gotoPreview(page, { craft, url: `/?next=1#place=${route.place}&tab=${tab}` })
      await expect(panel(page)).toHaveAttribute('data-tab', tab, { timeout: 60_000 })
      await page.waitForTimeout(1500)
      expect(await panel(page).evaluate(offendersIn)).toEqual([])
    })
  }
}
