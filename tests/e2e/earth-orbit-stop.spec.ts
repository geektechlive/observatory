/**
 * The Earth orbit stop (#284, ADR 0040), behind the `?next=1` preview: every satellite opens it,
 * `#place=earth-orbit` is the ISS, and it has Now, Satellites, Launches and Altitude, the last
 * drawn from Space-Track's element-set history (`/api/spacetrack?part=history`). The classic
 * `/orrery/` and the site without the flag stay as they were.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview } from './openingPayload'
import { serveOrbitFeeds } from './orbitPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const panel = (page: Page) => page.locator('aside[data-destination]')
const body = (page: Page) => panel(page).getByRole('tabpanel')
const hash = (page: Page) => page.evaluate(() => window.location.hash)

async function openOrbit(page: Page, place = 'earth-orbit', tab = '', history = true) {
  await offlineSun(page)
  const requested = await serveOrbitFeeds(page, { history })
  await gotoPreview(page, {
    craft: false,
    url: `/?next=1#place=${place}${tab ? `&tab=${tab}` : ''}`,
  })
  await expect(panel(page)).toHaveAttribute('data-stop', 'earth-orbit', { timeout: 60_000 })
  return requested
}

test.describe('the Earth orbit stop (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('#place=earth-orbit opens the ISS, with its four tabs, and the address says the scene key', async ({
    page,
  }) => {
    await openOrbit(page)
    await expect(panel(page)).toHaveAttribute('data-stop', 'earth-orbit')
    await expect(panel(page).getByRole('tab')).toHaveText([
      'Now',
      'Satellites',
      'Launches',
      'Altitude',
    ])
    await expect(panel(page).getByRole('tab', { name: 'Now', selected: true })).toBeVisible()
    await expect.poll(() => hash(page)).toBe('#place=sat:25544&tab=now')
    await panel(page).getByRole('tab', { name: 'Altitude' }).click()
    await expect.poll(() => hash(page)).toBe('#place=sat:25544&tab=altitude')
  })

  test('Now has the ISS plate without a globe toggle, the crew and the agencies', async ({
    page,
  }) => {
    await openOrbit(page)
    await expect(body(page)).toContainText('ISS-1')
    await expect(body(page).getByRole('group', { name: 'Map view mode' })).toHaveCount(0)
    await expect(body(page)).toContainText('Humans in Orbit')
    const agencies = body(page).getByRole('region', { name: 'People in space by agency' })
    await expect(agencies).toContainText('NASA')
    await expect(agencies.locator('div', { hasText: 'NASA' }).first()).toContainText('2')
  })

  test('the card under the ISS plate repeats nothing and adds no padding (#363)', async ({
    page,
  }) => {
    await openOrbit(page)
    await expectCardUnderPlate(page)
  })

  test('Satellites has the Box Score, the re-entries, the tracked pair and the browser, crediting Space-Track.org', async ({
    page,
  }) => {
    await openOrbit(page, 'earth-orbit', 'satellites')
    await expect(body(page)).toContainText('satellites', { timeout: 30_000 })
    await expect(body(page).getByRole('region', { name: 'Re-entries' })).toBeVisible()
    await expect(body(page).getByRole('region', { name: 'Tracked satellites' })).toBeVisible()
    await expect(body(page)).toContainText('Space-Track.org')
    await expect(body(page).getByRole('region', { name: 'Satellite browser' })).toBeVisible()
    // The browser is the orrery's own, fed by the page's switches.
    await expect(body(page).getByRole('button', { name: /^OTHER-1 NORAD 43000/ })).toBeVisible({
      timeout: 30_000,
    })
  })

  test('Launches lists the upcoming launches', async ({ page }) => {
    await openOrbit(page, 'earth-orbit', 'launches')
    await expect(body(page)).toContainText('Test Mission One', { timeout: 30_000 })
    await expect(body(page)).toContainText('upcoming launches')
  })

  test('Altitude draws the ISS from the history, with words for it, and Expand adds every year', async ({
    page,
  }) => {
    const requested = await openOrbit(page, 'earth-orbit', 'altitude')
    const chart = body(page).getByRole('img')
    await expect(chart).toBeVisible({ timeout: 30_000 })
    expect(await chart.getAttribute('aria-label')).toMatch(/^ISS mean altitude from .* \d{3} km/)
    expect(requested).toContain('history')
    // The newest point is the live element set, so the lead says now; the line stays in its box.
    await expect(body(page)).toContainText('ISS now, km')
    const ys = await chart
      .locator('path')
      .evaluate(
        (p) =>
          (p.getAttribute('d') ?? '')
            .match(/[ML][\d.]+ ([\d.]+)/g)
            ?.map((s) => Number(s.split(' ')[1])) ?? [],
      )
    expect(ys.length).toBeGreaterThan(0) // the fixture is thinned: a few points
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(220)
    }
    await expect(body(page)).toContainText('Space-Track.org')
    await expect(body(page).getByRole('table')).toHaveCount(0)
    // The chart's box is the same height before and after Expand's table.
    const box = await chart.boundingBox()
    expect(box?.height).toBe(220)
    await panel(page).getByRole('button', { name: 'Expand' }).click()
    await expect(body(page).getByRole('table')).toBeVisible()
    await expect(body(page).getByRole('cell', { name: '2016' })).toBeVisible()
    await body(page).getByRole('button', { name: 'Hubble' }).click()
    expect(await chart.getAttribute('aria-label')).toMatch(/^Hubble mean altitude/)
  })

  test('a failed history says so and leaves the other tabs working', async ({ page }) => {
    await openOrbit(page, 'earth-orbit', 'altitude', false)
    await expect(body(page).getByRole('status')).toContainText('did not answer', {
      timeout: 60_000,
    })
    await panel(page).getByRole('tab', { name: 'Launches' }).click()
    await expect(body(page)).toContainText('Test Mission One', { timeout: 30_000 })
  })

  test('another satellite is in the same stop; the chart has no history for it and shows the ISS', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveOrbitFeeds(page)
    await gotoPreview(page, { craft: false, url: '/?next=1#place=sat:48274&tab=altitude' })
    await expect(panel(page)).toHaveAttribute('data-stop', 'earth-orbit', { timeout: 60_000 })
    await expect(body(page).getByRole('img')).toHaveAttribute(
      'aria-label',
      /^Tiangong mean altitude/,
      { timeout: 30_000 },
    )
  })
})

/** #363: the plate shows height, so the card under it does not lead with it; no doubled padding. */
async function expectCardUnderPlate(page: Page) {
  const card = body(page).locator('[data-minor-card]')
  const lead = card.locator('[data-lead]')
  await expect(lead).toContainText('Orbit data', { timeout: 60_000 })
  // The plate shows the live height and speed, and says what the first number is to a screen reader.
  const plate = body(page).getByRole('group', { name: 'ISS height and speed' })
  await expect(plate).toBeVisible()
  await expect(plate).toContainText(/\d[\d,.]*\s*km\b.*\d[\d,.]*\s*km\/s/)
  await expect(lead).not.toContainText('Height')
  const edges = await body(page).evaluate((el) => {
    const tab = el.firstElementChild?.getBoundingClientRect()
    const inner = el.querySelector('[data-minor-card]')?.getBoundingClientRect()
    return tab && inner ? { left: inner.left - tab.left, right: tab.right - inner.right } : null
  })
  expect(edges).toEqual({ left: 0, right: 0 })
}

test.describe('the Earth orbit stop on a phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the card under the ISS plate repeats nothing and adds no padding (#363)', async ({
    page,
  }) => {
    await openOrbit(page)
    await expectCardUnderPlate(page)
  })

  test('the chart fits, its text is not under 11 px, and the page does not scroll sideways', async ({
    page,
  }) => {
    await openOrbit(page, 'earth-orbit', 'altitude')
    await expect(body(page).getByRole('img')).toBeVisible({ timeout: 30_000 })
    const sizes = await body(page)
      .locator('svg text')
      .evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)))
    expect(sizes.length).toBeGreaterThan(3)
    for (const s of sizes) expect(s).toBeGreaterThanOrEqual(11)
    const svgWidth = await body(page)
      .locator('svg')
      .evaluate((e) => e.getBoundingClientRect().width)
    expect(svgWidth).toBeLessThanOrEqual(390)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

test.describe('everyone else sees what they saw', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the classic /orrery/ has no destination panel and asks for no history', async ({
    page,
  }) => {
    const orbit: string[] = []
    page.on('request', (req) => {
      if (/\/assets\/(AltitudeTab|OrbitNowTab|SatellitesTab|LaunchesTab)-/.test(req.url())) {
        orbit.push(req.url())
      }
    })
    await offlineSun(page)
    const requested = await serveOrbitFeeds(page)
    await page.goto('/orrery/#focus=sat:25544')
    await expect(page.getByRole('complementary', { name: /ISS/ })).toBeVisible({ timeout: 60_000 })
    await expect(page.locator('aside[data-destination]')).toHaveCount(0)
    expect(orbit).toEqual([])
    expect(requested).not.toContain('history')
  })

  test('/ without the flag is the default site, with none of the preview or the history', async ({
    page,
  }) => {
    const preview: string[] = []
    page.on('request', (req) => {
      if (/\/assets\/(NextHome|AltitudeTab|SatellitesTab)-/.test(req.url())) {
        preview.push(req.url())
      }
    })
    await offlineSun(page)
    const requested = await serveOrbitFeeds(page)
    await page.goto('/')
    await expect(page.locator('[data-preview-home]')).toHaveCount(0)
    expect(preview).toEqual([])
    expect(requested).not.toContain('history')
  })
})
