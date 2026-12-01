/**
 * The Sun stop (#285, ADR 0040), behind the `?next=1` preview: choosing the Sun opens Now, Wind
 * and storms, Forecast and Imagery, each with Expand. The classic `/orrery/` and `/sun/` and the
 * site without the flag stay as they were, and fetch none of the stop's chunks.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview } from './openingPayload'
import { serveSunFeeds } from './sunPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const panel = (page: Page) => page.locator('aside[data-destination]')
const body = (page: Page) => panel(page).getByRole('tabpanel')
const hash = (page: Page) => page.evaluate(() => window.location.hash)
const expand = (page: Page) => panel(page).getByRole('button', { name: 'Expand' })

/**
 * The flare odds (every value) and SWPC's credit end inside the tab's own box: the region table
 * scrolls sideways on its own, and takes neither of them out of view.
 */
async function expectOddsAndCreditInView(page: Page) {
  const box = await body(page).boundingBox()
  if (!box) throw new Error('no tabpanel box')
  const odds = body(page).getByRole('list', { name: /flare odds for/i })
  await expect(odds).toBeVisible({ timeout: 30_000 })
  for (const item of await odds.getByRole('listitem').all()) {
    const at = await item.boundingBox()
    expect(at && at.x + at.width).toBeLessThanOrEqual(box.x + box.width + 1)
  }
  const credit = body(page).getByRole('link', { name: 'NOAA SWPC' })
  await credit.scrollIntoViewIfNeeded()
  const link = await credit.boundingBox()
  expect(link && link.x + link.width).toBeLessThanOrEqual(box.x + box.width + 1)
  await expect(body(page).getByRole('region', { name: /active regions table/i })).toBeVisible()
}

async function openSun(page: Page, tab = '') {
  await offlineSun(page)
  await serveSunFeeds(page)
  await gotoPreview(page, {
    craft: false,
    url: `/?next=1#place=sun${tab ? `&tab=${tab}` : ''}`,
  })
  await expect(panel(page)).toHaveAttribute('data-stop', 'sun', { timeout: 60_000 })
}

test.describe('the Sun stop (1440 px)', () => {
  // Chicago, so a zone-less NOAA time read as local would show (the Kp rows).
  test.use({ viewport: { width: 1440, height: 900 }, timezoneId: 'America/Chicago' })

  test('#place=sun opens the Sun with its four tabs, Now first, and the address says so', async ({
    page,
  }) => {
    await openSun(page)
    await expect(panel(page).getByRole('tab')).toHaveText([
      'Now',
      'Wind and storms',
      'Forecast',
      'Imagery',
    ])
    await expect(panel(page).getByRole('tab', { name: 'Now', selected: true })).toBeVisible()
    await expect.poll(() => hash(page)).toBe('#place=sun')
    await panel(page).getByRole('tab', { name: 'Forecast' }).click()
    await expect.poll(() => hash(page)).toBe('#place=sun&tab=forecast')
  })

  test('Now has the flare class and flux, the scales and the Sun card, and Expand adds the disc with its wavelengths and region marks', async ({
    page,
  }) => {
    await openSun(page)
    const flux = body(page).getByRole('img', {
      name: '4.8 times ten to the minus 7 watts per square metre',
    })
    await expect(flux).toBeVisible({ timeout: 30_000 })
    await expect(flux.locator('sup')).toHaveText('−7')
    // innerText applies the CSS: the unit stays W/m², it is not upper-cased to W/M² (mega).
    expect(await flux.evaluate((el) => (el as HTMLElement).innerText)).toContain('W/m²')
    await expect(body(page)).toContainText('GOES X-ray flux')
    await expect(body(page).getByRole('table', { name: 'NOAA space weather scales' })).toBeVisible()
    // The Inspector's card for the Sun comes last, so nothing it said is lost.
    await expect(body(page)).toContainText('origin of this view')
    // The orrery already draws the Sun behind the panel: no second disc in the short tab (#350).
    const disc171 = body(page).getByRole('img', { name: /^The Sun in extreme ultraviolet, 171 Å/ })
    await expect(disc171).toHaveCount(0)
    await expand(page).click()
    await expect(disc171).toBeAttached()
    const waves = body(page).getByRole('group', { name: 'Wavelength' })
    await expect(waves.getByRole('button')).toHaveCount(5)
    await expect(body(page).getByRole('button', { name: 'Regions' })).toBeVisible()
    await waves.getByRole('button', { name: '304Å' }).click()
    await expect(
      body(page).getByRole('img', { name: /^The Sun in extreme ultraviolet, 304 Å/ }),
    ).toBeAttached()
  })

  test('Wind and storms has the wind, Kp, Dst and the CME model; Expand adds the recent Kp', async ({
    page,
  }) => {
    await openSun(page, 'wind')
    await expect(body(page)).toContainText('Wind Speed', { timeout: 30_000 })
    await expect(body(page)).toContainText('Kp Index')
    await expect(body(page)).toContainText('Dst index')
    await expect(body(page)).toContainText('NO CME INBOUND')
    await expect(body(page).getByRole('region', { name: 'Recent Kp' })).toHaveCount(0)
    await expand(page).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    const kp = body(page).getByRole('region', { name: 'Recent Kp' })
    await expect(kp).toBeVisible()
    // NOAA's "2026-11-08T12:00:00" is UTC: in Chicago (UTC-6) it must not read as 06:00 or 18:00.
    await expect(kp.getByRole('row').nth(1)).toContainText('2026-11-08 12:00 UTC')
  })

  test('Forecast has the regions with spot class and every odds, six alerts and four events; Expand lists them all', async ({
    page,
  }) => {
    await openSun(page, 'forecast')
    const regions = body(page).getByRole('table', { name: 'Active regions' })
    await expect(regions).toBeVisible({ timeout: 30_000 })
    for (const name of ['Spot class', 'C odds', 'M odds', 'X odds', 'Proton odds']) {
      await expect(regions.getByRole('columnheader', { name })).toBeAttached()
    }
    await expect(body(page)).toContainText('Solar Cycle 25')
    const alerts = body(page).getByText(/^Test alert number/)
    await expect(alerts).toHaveCount(6)
    const events = body(page).getByText(/^Class M\d\.0/)
    await expect(events).toHaveCount(4)
    await expand(page).click()
    await expect(alerts).toHaveCount(10)
    await expect(events).toHaveCount(7)
  })

  test('Forecast keeps the flare odds and the SWPC credit in view while the region table scrolls', async ({
    page,
  }) => {
    await openSun(page, 'forecast')
    await expectOddsAndCreditInView(page)
  })

  test('Imagery marks the chosen view in ink, not in the cyan that is for telemetry', async ({
    page,
  }) => {
    await openSun(page, 'imagery')
    const pressed = body(page).getByRole('button', { name: 'Magnetogram', pressed: true })
    await expect(pressed).toBeVisible({ timeout: 30_000 })
    const [button, signal] = await pressed.evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--signal)'
      el.append(probe)
      const out = [getComputedStyle(el).color, getComputedStyle(probe).color]
      probe.remove()
      return out
    })
    expect(button).not.toBe(signal)
  })

  test('Imagery shows the magnetogram and both LASCO views from NASA directly, credited', async ({
    page,
  }) => {
    const hosts: string[] = []
    page.on('request', (req) => {
      if (/\.jpg/.test(req.url())) hosts.push(new URL(req.url()).host)
    })
    await openSun(page, 'imagery')
    const image = body(page).getByRole('img')
    await expect(image).toHaveAttribute('src', /^https:\/\/sdo\.gsfc\.nasa\.gov\/.*HMIB\.jpg/, {
      timeout: 30_000,
    })
    await body(page).getByRole('button', { name: 'CME Watch C2' }).click()
    await expect(image).toHaveAttribute('src', /^https:\/\/soho\.nascom\.nasa\.gov\/.*c2\//)
    await body(page).getByRole('button', { name: 'CME Watch C3' }).click()
    await expect(image).toHaveAttribute('src', /^https:\/\/soho\.nascom\.nasa\.gov\/.*c3\//)
    await expect(body(page)).toContainText('SOHO LASCO')
    await expect(body(page)).toContainText('NASA/SDO')
    // Third-party images are never proxied through this site's own host.
    expect(hosts.every((h) => h !== 'localhost' && !h.startsWith('127.'))).toBe(true)
  })

  test('every tab expands and Esc collapses it', async ({ page }) => {
    await openSun(page)
    for (const name of ['Now', 'Wind and storms', 'Forecast', 'Imagery']) {
      await panel(page).getByRole('tab', { name }).click()
      await expand(page).click()
      await expect(panel(page)).toHaveAttribute('data-expanded', '')
      await page.keyboard.press('Escape')
      await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
    }
  })
})

test.describe('the Sun stop on a phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('is the bottom sheet, the tab row reachable and the page not wider than the screen', async ({
    page,
  }) => {
    await openSun(page, 'forecast')
    await expect(body(page).getByRole('table', { name: 'Active regions' })).toBeVisible({
      timeout: 30_000,
    })
    await expectOddsAndCreditInView(page)
    await panel(page).getByRole('tab', { name: 'Imagery' }).focus()
    await expect(panel(page).getByRole('tab', { name: 'Imagery' })).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

test.describe('everyone else sees what they saw', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  const STOP_CHUNKS = /\/assets\/(SunNowTab|WindTab|ForecastTab|ImageryTab|restPanels|RecentKp)-/

  test('the classic /orrery/ has no destination panel and loads none of the Sun stop', async ({
    page,
  }) => {
    const chunks: string[] = []
    page.on('request', (req) => {
      if (STOP_CHUNKS.test(req.url())) chunks.push(req.url())
    })
    await offlineSun(page)
    await serveSunFeeds(page)
    await page.goto('/orrery/#focus=Sun')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Sun', { timeout: 60_000 })
    await expect(panel(page)).toHaveCount(0)
    expect(chunks).toEqual([])
  })

  test('the classic /sun/ is the console it was, with the old lists and no extra files', async ({
    page,
  }) => {
    const chunks: string[] = []
    page.on('request', (req) => {
      if (STOP_CHUNKS.test(req.url())) chunks.push(req.url())
    })
    await offlineSun(page)
    await serveSunFeeds(page)
    await page.goto('/sun/')
    await expect(page.getByText(/^Test alert number/)).toHaveCount(6, { timeout: 30_000 })
    await expect(page.getByText(/^Class M\d\.0/)).toHaveCount(4)
    const regions = page.getByRole('table', { name: 'Active regions' })
    await expect(regions).toBeVisible()
    await expect(regions.getByRole('columnheader', { name: 'Spot class' })).toHaveCount(0)
    await expect(panel(page)).toHaveCount(0)
    expect(chunks).toEqual([])
  })

  test('/ without the flag is the default site, with none of the preview', async ({ page }) => {
    const preview: string[] = []
    page.on('request', (req) => {
      if (/\/assets\/(NextHome|SunNowTab|WindTab)-/.test(req.url())) preview.push(req.url())
    })
    await offlineSun(page)
    await serveSunFeeds(page)
    await page.goto('/')
    await expect(page.locator('[data-preview-home]')).toHaveCount(0)
    await expect(panel(page)).toHaveCount(0)
    expect(preview).toEqual([])
  })
})
