/**
 * The Earth stop (#283, ADR 0040), behind the `?next=1` preview: six tabs of Earth's data and
 * Now, each with Expand; the quake, fire, ISS and satellite markers drawn on the orrery's own
 * Earth (one WebGL context, no hand-over to the globe) from a chunk fetched at the flight to
 * Earth, with a focusable list over them; the Tonight's sky tab's address; and the classic site
 * untouched.
 *
 * Markers are checked through the DOM the page writes (the overlay's list items, their hidden
 * state), not through pixels: headless WebGL cannot be trusted to show the same thing as a GPU.
 */
import { expect, type Page, test } from '@playwright/test'

import { QUAKE_COUNT, serveEarthFeeds } from './earthPayload'
import { serveCartoStyle } from './mapCredit'
import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const panel = (page: Page) => page.locator('aside[data-destination]')
const hash = (page: Page) => page.evaluate(() => window.location.hash)

const TABS = [
  'Quakes',
  'Hazards and weather',
  'Aurora and Kp',
  'Climate',
  "Tonight's sky",
  'Deep Space Network',
  'Now',
]

async function openEarth(page: Page, tab = ''): Promise<void> {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await gotoPreview(page, { url: `/?next=1#place=earth${tab ? `&tab=${tab}` : ''}` })
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', { timeout: 60_000 })
  await expect(panel(page)).toBeVisible()
}

test.describe('the Earth stop (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('opens with the six tabs and Now, Quakes first; the first tab is implied, not written', async ({
    page,
  }) => {
    await openEarth(page)
    await expect(panel(page).getByRole('heading', { name: 'Earth' })).toBeVisible()
    const tabs = panel(page).getByRole('tab')
    await expect(tabs).toHaveText(TABS)
    await expect(panel(page).getByRole('tab', { name: 'Quakes', selected: true })).toBeVisible()
    await expect(panel(page)).toHaveAttribute('data-stop', 'earth')
    // The first tab is what no `tab` means (#281), so the address stays `#place=earth`.
    expect(await hash(page)).toBe('#place=earth')
    await panel(page).getByRole('tab', { name: 'Climate' }).click()
    await expect.poll(() => hash(page)).toBe('#place=earth&tab=climate')
    await panel(page).getByRole('tab', { name: 'Quakes' }).click()
    await expect.poll(() => hash(page)).toBe('#place=earth&tab=quakes')
  })

  test('the Quakes tab shows each quake with its depth, tsunami flag and link, and the day odds', async ({
    page,
  }) => {
    await openEarth(page)
    const body = panel(page).getByRole('tabpanel')
    await expect(body).toContainText('Test quake 0', { timeout: 30_000 })
    await expect(body).toContainText('10 km')
    await expect(body.locator('[data-tsunami]').first()).toContainText('Tsunami flag')
    await expect(body.getByRole('link', { name: /Test quake 0/ })).toHaveAttribute(
      'href',
      /^https:\/\/earthquake\.usgs\.gov\//,
    )
    // The aftershock odds for the next day, beside the week's.
    await expect(body).toContainText('24 h M5+')
    await expect(body).toContainText('7 d M5+')
  })

  test('each tab shows its own panels', async ({ page }) => {
    await openEarth(page)
    const body = panel(page).getByRole('tabpanel')
    const cases: [string, RegExp][] = [
      ['Hazards and weather', /Weather alerts, US/],
      ['Aurora and Kp', /Geomagnetic/],
      ['Climate', /Atmospheric CO₂/],
      ["Tonight's sky", /Planets Tonight/],
      ['Deep Space Network', /Deep Space Network/],
      ['Now', /From the Sun/],
    ]
    for (const [tab, text] of cases) {
      await panel(page).getByRole('tab', { name: tab }).click()
      await expect(body).toContainText(text, { timeout: 30_000 })
      await expect(panel(page)).toHaveAttribute('data-tab', /./)
    }
    await expect.poll(() => hash(page)).toBe('#place=earth&tab=now')
  })

  test('Expand on Quakes lists every quake and opens the map with its credits', async ({
    page,
  }) => {
    await serveCartoStyle(page)
    await openEarth(page)
    await panel(page).getByRole('button', { name: 'Expand' }).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    const map = panel(page).locator('[data-earth-map]')
    await expect(map).toBeVisible({ timeout: 30_000 })
    // The classic map's own credit (CARTO's licence term, #94 and #179): one control, both names,
    // open, and never folded behind a button.
    const credit = map.locator('.maplibregl-ctrl-attrib')
    await expect(credit).toHaveCount(1, { timeout: 30_000 })
    await expect(credit).toContainText('OpenStreetMap', { timeout: 30_000 })
    await expect(credit).toContainText('CARTO')
    await expect(map.locator('.maplibregl-compact')).toHaveCount(0)
    // This view's layer switches are its own: the classic console's saved layers stay as they were.
    const saved = await page.evaluate(() => window.localStorage.getItem('observatory-ui'))
    await map.getByRole('switch', { name: /Events/ }).click()
    expect(await page.evaluate(() => window.localStorage.getItem('observatory-ui'))).toBe(saved)
    await expect(panel(page).getByRole('tabpanel')).toContainText('Test quake 3')
  })

  test('the markers load with the flight to Earth, and Earth has no second canvas', async ({
    page,
  }) => {
    const chunks: string[] = []
    page.on('request', (req) => {
      const m = /\/assets\/(EarthMarkers|GlobeRenderer)-[^/]+\.js$/.exec(req.url())
      if (m?.[1]) chunks.push(m[1])
    })
    await offlineSun(page)
    await serveEarthFeeds(page)
    await gotoPreview(page)
    // At home nothing of the Earth stop has loaded.
    expect(chunks).toEqual([])
    await page.evaluate(() => {
      window.location.hash = '#place=earth'
    })
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', { timeout: 60_000 })
    await expect.poll(() => chunks.includes('EarthMarkers')).toBe(true)
    // One WebGL canvas: the orrery's. The globe's renderer file is fetched for the marker
    // builder it holds, but nothing hands over to it.
    await expect(page.locator('canvas')).toHaveCount(1)
    await expect(page.locator('[data-globe-mode]')).toHaveCount(0)
  })

  test('the markers are a focusable list over the canvas: some face us, some are behind Earth', async ({
    page,
  }) => {
    await openEarth(page)
    const quakes = page.locator('[data-earth-markers] [aria-label^="Earthquake M"]')
    await expect(quakes).toHaveCount(QUAKE_COUNT, { timeout: 60_000 })
    // The ISS joins once its orbit is propagated.
    await expect(
      page.locator('[data-earth-markers] [aria-label="International Space Station"]'),
    ).toHaveCount(1, { timeout: 60_000 })
    // Hidden ones leave the tab order; the near side shows. Four quakes a quarter turn apart:
    // at least one faces the camera, and at least one is behind Earth.
    await expect
      .poll(
        async () =>
          quakes.evaluateAll((els) => els.filter((e) => !e.hasAttribute('hidden')).length),
        { timeout: 30_000 },
      )
      .toBeGreaterThan(0)
    const hidden = await quakes.evaluateAll(
      (els) => els.filter((e) => e.hasAttribute('hidden')).length,
    )
    expect(hidden).toBeGreaterThan(0)
    // Keyboard: a marker takes focus and says what it is.
    // Earth turns, and a marker on the limb can hide between a read and a focus from the test
    // side, so read and focus in one step inside the page. A focused marker keeps its place.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const el = document.querySelector<HTMLElement>(
              '[data-earth-markers] [aria-label^="Earthquake M"]:not([hidden])',
            )
            el?.focus()
            return el !== null && document.activeElement === el
          }),
        { timeout: 20_000 },
      )
      .toBe(true)
    await expect(page.locator('[data-earth-markers]')).toContainText(/Earthquake M\d/)
    // The list is one tab stop: one marker has tabindex 0, and one Tab leaves the whole list.
    await expect(page.locator('[data-earth-markers] [role="listitem"][tabindex="0"]')).toHaveCount(
      1,
    )
    await page.keyboard.press('ArrowRight')
    await expect(page.locator('[data-earth-markers] [role="listitem"]:focus')).toHaveCount(1)
    await page.keyboard.press('Tab')
    await expect
      .poll(() =>
        page.evaluate(() => document.activeElement?.closest('[data-earth-markers]') ?? null),
      )
      .toBeNull()
  })

  test('Tonight’s sky keeps its state in the address and Back undoes it', async ({ page }) => {
    await openEarth(page, 'tonight')
    await expect(
      panel(page).getByRole('tab', { name: "Tonight's sky", selected: true }),
    ).toBeVisible()
    // A sky link written to the address opens the sky view; the stop, tab and query stay.
    await page.evaluate(() => {
      window.location.hash = '#place=earth&tab=tonight&sky=sbc:20000004'
    })
    await expect(
      panel(page).getByRole('tab', { name: "Tonight's sky", selected: true }),
    ).toBeVisible()
    expect(await page.evaluate(() => window.location.search)).toBe('?next=1')
    // Leaving the tab drops the link.
    await panel(page).getByRole('tab', { name: 'Climate' }).click()
    await expect.poll(() => hash(page)).toBe('#place=earth&tab=climate')
    await page.goBack()
    await expect(
      panel(page).getByRole('tab', { name: "Tonight's sky", selected: true }),
    ).toBeVisible()
  })

  test('arriving by the address on another tab opens that tab', async ({ page }) => {
    await openEarth(page, 'aurora')
    await expect(
      panel(page).getByRole('tab', { name: 'Aurora and Kp', selected: true }),
    ).toBeVisible()
    await expect(panel(page).getByRole('tabpanel')).toContainText('Geomagnetic', {
      timeout: 30_000,
    })
    // An old `tab=now` link still lands on Now.
    await page.goto('/?next=1#place=earth&tab=now')
    await expect(panel(page).getByRole('tab', { name: 'Now', selected: true })).toBeVisible({
      timeout: 60_000,
    })
  })

  test('Esc collapses an expanded Earth, as on every stop', async ({ page }) => {
    await openEarth(page)
    await panel(page).getByRole('button', { name: 'Expand' }).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    await page.keyboard.press('Escape')
    await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
  })
})

test.describe('the Earth stop on a phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('is the bottom sheet, with the tab row scrolling sideways and nothing cut off', async ({
    page,
  }) => {
    await openEarth(page)
    const list = panel(page).getByRole('tablist')
    await expect(list).toBeVisible()
    const scrolls = await list.evaluate((el) => el.scrollWidth > el.clientWidth)
    expect(scrolls).toBe(true)
    // Every tab can be reached: the last one scrolls into view when focused.
    await panel(page).getByRole('tab', { name: 'Now' }).focus()
    await expect(panel(page).getByRole('tab', { name: 'Now' })).toBeInViewport()
    // The sheet stays inside the page: no sideways scroll on the document.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

test.describe('everyone else sees what they saw', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the classic /orrery/ has no destination panel and loads none of the Earth stop', async ({
    page,
  }) => {
    const earth: string[] = []
    page.on('request', (req) => {
      if (/\/assets\/(EarthMarkers|QuakesTab|HazardsTab|TonightTab|EarthMap)-/.test(req.url())) {
        earth.push(req.url())
      }
    })
    await offlineSun(page)
    await serveEarthFeeds(page)
    await page.goto('/orrery/#focus=Earth')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', { timeout: 60_000 })
    await expect(page.locator('aside[data-destination]')).toHaveCount(0)
    await expect(page.locator('[data-earth-markers]')).toHaveCount(0)
    expect(earth).toEqual([])
  })

  test('/ without the flag is the default site, with none of the preview', async ({ page }) => {
    const preview: string[] = []
    page.on('request', (req) => {
      if (/\/assets\/(NextHome|EarthMarkers|QuakesTab)-/.test(req.url())) preview.push(req.url())
    })
    await offlineSun(page)
    await serveEarthFeeds(page)
    await page.goto('/')
    await expect(page.locator('[data-preview-home]')).toHaveCount(0)
    await expect(page.locator('aside[data-destination]')).toHaveCount(0)
    expect(preview).toEqual([])
  })
})
