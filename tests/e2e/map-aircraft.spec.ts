/**
 * The map's aircraft layer says how old its positions are, and says so when there are none (#390,
 * ADR 0042). The ages and the hour's limit are pinned by `aircraft-age.test.tsx`; this checks the
 * line on the real map: it comes and goes with the layer and covers none of the credits.
 */
import { expect, type Page, test } from '@playwright/test'

import { openEarthMap } from './homeOpen'
import { coveredPoints, serveCartoStyle } from './mapCredit'

async function openHazards(page: Page, viewport: { width: number; height: number }) {
  await serveCartoStyle(page)
  await openEarthMap(page, viewport, 'hazards')
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`the aircraft layer gives its age at ${String(viewport.width)}px (#390)`, async ({
    page,
  }) => {
    await page.route('**/api/aircraft', (route) =>
      route.fulfill({
        json: {
          aircraft: [{ lat: 51, lon: 0, track: 90, altM: 10_000, callsign: 'TST1' }],
          updatedAt: new Date(Date.now() - 12.5 * 60_000).toISOString(),
        },
      }),
    )
    await openHazards(page, viewport)
    const line = page.locator('[data-aircraft-status]')
    await expect(line).toHaveCount(0)
    const layer = page.getByRole('switch', { name: 'Aircraft' })
    await layer.click()
    await expect(line).toHaveText('Aircraft seen 12 min ago')
    await line.scrollIntoViewIfNeeded()
    await expect(line).toBeInViewport({ ratio: 1 })
    await page.locator('.maplibregl-ctrl-attrib').scrollIntoViewIfNeeded()
    expect(await coveredPoints(page)).toEqual([])
    await layer.click()
    await expect(line).toHaveCount(0)
  })
}

test('the map says when there are no aircraft to show (#390)', async ({ page }) => {
  await page.route('**/api/aircraft', (route) =>
    route.fulfill({ status: 503, json: { error: 'adsb.lol: no region answered' } }),
  )
  await openHazards(page, { width: 1440, height: 900 })
  await page.getByRole('switch', { name: 'Aircraft' }).click()
  await expect(page.locator('[data-aircraft-status]')).toHaveText('Aircraft unavailable', {
    timeout: 30_000,
  })
})
