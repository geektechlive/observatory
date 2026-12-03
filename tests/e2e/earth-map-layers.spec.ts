/**
 * The Earth stop's flat map, as the Expand view (#283; rebuilt for #383 after the flip deleted
 * `map-click.spec.ts` and `map-gibs.spec.ts`): an event dot's click opens a popup in the page, not
 * a tab, with the source's own link, and the NASA GIBS rain layer loads tiles only when switched
 * on, and credits GIBS once.
 *
 * Gone with the classic page: the GIBS "Imagery" and "Night lights" map layers. The home's map
 * has one GIBS layer, "Rain" (`HazardsTab.tsx` choices); the night map is the globe's texture
 * (`earth-night.spec.ts`). The GIBS layers' tile templates and credits are pinned by
 * `gibs-layers.test.ts`; the credit line and its placement under the plates by `map-credits
 * .spec.ts`.
 */
import { expect, type Page, test } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { openEarthMap } from './homeOpen'
import { coveredPoints, serveCartoStyle } from './mapCredit'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const MOCK_EONET = {
  title: 'EONET Events',
  description: 'Natural events',
  link: 'https://eonet.gsfc.nasa.gov/api/v3/events',
  events: [
    {
      id: 'EONET_test_wildfire',
      title: 'Test Wildfire in California',
      link: 'https://eonet.gsfc.nasa.gov/api/v3/events/EONET_test',
      closed: null,
      description: null,
      categories: [{ id: 'wildfires', title: 'Wildfires' }],
      sources: [{ id: 'CALFIRE', url: 'https://www.fire.ca.gov/incidents/test' }],
      geometry: [{ type: 'Point', date: '2026-04-30T00:00:00Z', coordinates: [0, 20] }],
    },
  ],
}

test.beforeEach(async ({ page }) => {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await serveCartoStyle(page)
})

/**
 * Waits for the mocked EONET dot to be hit-testable at the map's centre: MapLibre sets a pointer
 * cursor from WorldMap's `mouseenter` handler on `eonet-dots`, so a hover that changes the cursor
 * is proof the feature is drawn.
 */
async function waitForEventDot(page: Page): Promise<void> {
  const canvas = page.locator('.maplibregl-canvas')
  await expect(async () => {
    const box = await canvas.boundingBox()
    if (!box) throw new Error('Map canvas not found')
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await expect(canvas).toHaveCSS('cursor', 'pointer', { timeout: 500 })
  }).toPass({ timeout: 20_000 })
}

test('clicking an event dot shows a popup in the page with the source link, and opens no new tab', async ({
  page,
  context,
}) => {
  // Registered after the shared feeds, so this answer wins.
  await page.route('**/api/eonet', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(MOCK_EONET),
    }),
  )
  const newPages: Page[] = []
  context.on('page', (p) => newPages.push(p))
  // The Hazards tab starts with Events on.
  await openEarthMap(page, { width: 1440, height: 900 }, 'hazards')
  await waitForEventDot(page)
  const box = await page.locator('.maplibregl-canvas').boundingBox()
  if (!box) throw new Error('Map canvas not found')
  // The event is at [lng=0, lat=20], the map's centre.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const popup = page.locator('.maplibregl-popup')
  await expect(popup).toBeVisible({ timeout: 5_000 })
  await expect(popup.getByText('Test Wildfire in California')).toBeVisible()
  // The human-readable CALFIRE URL, not the EONET API's.
  const link = popup.locator('a')
  await expect(link).toHaveAttribute('href', 'https://www.fire.ca.gov/incidents/test')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).not.toHaveAttribute('href', /eonet\.gsfc\.nasa\.gov\/api/)
  expect(newPages).toHaveLength(0)
})

const GIBS = 'https://gibs.earthdata.nasa.gov/'
// A 1×1 transparent PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)
const ACK =
  "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS)."

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
]

/** Opens the Hazards map with GIBS stubbed; returns the GIBS URLs the page asked for. */
async function openHazardsMap(page: Page, width: number, height: number): Promise<string[]> {
  const requested: string[] = []
  await page.route(`${GIBS}**`, (route) => {
    requested.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
  })
  await openEarthMap(page, { width, height }, 'hazards')
  return requested
}

for (const { width, height } of SIZES) {
  test(`Rain is off by default, then loads GIBS tiles and credits GIBS once at ${String(width)} px (#211)`, async ({
    page,
  }) => {
    const requested = await openHazardsMap(page, width, height)
    const credits = page.locator('.maplibregl-ctrl-attrib-inner')
    await expect(credits).toContainText('CARTO', { timeout: 15_000 })
    const toggle = page.getByRole('switch', { name: 'Rain' })
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(requested).toEqual([])
    await expect(credits).not.toContainText('Global Imagery Browse Services')

    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-checked', 'true')
    await expect
      .poll(() =>
        requested.some((url) =>
          /\/IMERG_Precipitation_Rate\/default\/\d{4}-\d{2}-\d{2}\/GoogleMapsCompatible_Level6\//.test(
            url,
          ),
        ),
      )
      .toBe(true)
    await expect(credits).toContainText('GPM IMERG')
    await expect(credits).toContainText(ACK)
    const text = await credits.innerText()
    expect(text.split('Global Imagery Browse Services').length - 1).toBe(1)

    await toggle.click()
    await expect(credits).not.toContainText('GPM IMERG')
    await expect(credits).not.toContainText(ACK)
  })
}

// The legend covered the credit once the long acknowledgment was up (#384). Short laptop screens
// too: the map's height follows the viewport there.
for (const { width, height } of [
  ...SIZES,
  { width: 1366, height: 650 },
  { width: 1280, height: 720 },
]) {
  test(`the credit is clear of the legend with Rain on at ${String(width)} x ${String(height)} (#384)`, async ({
    page,
  }) => {
    await openHazardsMap(page, width, height)
    await expect(page.locator('.maplibregl-ctrl-attrib-inner')).toContainText('CARTO', {
      timeout: 15_000,
    })
    await page.getByRole('switch', { name: 'Rain' }).click()
    await expect(page.locator('.maplibregl-ctrl-attrib-inner')).toContainText(ACK)
    // On a short screen the credit is below the panel's fold, reached by scrolling the panel as
    // on a phone; what must never happen is the legend (or anything else) over it.
    await page.locator('.maplibregl-ctrl-attrib').scrollIntoViewIfNeeded()
    expect(await coveredPoints(page)).toEqual([])
  })
}
