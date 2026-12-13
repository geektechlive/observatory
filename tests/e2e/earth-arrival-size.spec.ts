/**
 * The Earth stop arrives with Earth the size the arrival table asks for (#311): a radius of 200 px
 * at 1440 and 67 on a phone, whether the Earth frame is open (Horizons' Earth track is served) or
 * closed (no track for the date, as in a headless run with stubbed feeds: the camera used to be
 * placed for the open frame's radius, and Earth filled the screen). The Proportional mode closes
 * the frame the same way, but the preview has no scale control, so it is covered by
 * tests/unit/orrery-arrival-radius.test.ts.
 *
 * The size is read from `data-orrery-focus-px` ("x,y,radiusPx"), the renderer's own report of the
 * focused body as drawn, once the flight has landed (the radius stops changing).
 */
import { expect, type Page, test } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview } from './openingPayload'
import { waitForPanel } from './panelHelpers'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')

const SIZES = [
  { name: 'desktop', width: 1440, height: 900, px: 200 },
  { name: 'phone', width: 390, height: 844, px: 67 },
] as const

const radiusPx = async (page: Page): Promise<number> => {
  const raw = (await canvas(page).getAttribute('data-orrery-focus-px')) ?? ''
  return Number(raw.split(',')[2] ?? Number.NaN)
}

/** Resolves with the radius once two reads 400 ms apart agree: the flight has landed. */
async function settledRadius(page: Page): Promise<number> {
  let last = Number.NaN
  await expect
    .poll(
      async () => {
        const now = await radiusPx(page)
        // The home draws Earth a few px wide: a read below 10 is before the flight.
        const stable = now > 10 && Math.abs(now - last) < 0.5
        last = now
        return stable
      },
      { timeout: 60_000, intervals: [400] },
    )
    .toBe(true)
  return last
}

for (const size of SIZES) {
  test.describe(`${size.name} (${size.width} px)`, () => {
    test.use({ viewport: { width: size.width, height: size.height } })

    for (const frame of ['open', 'closed'] as const) {
      test(`${frame} Earth frame: Earth arrives ${size.px} px in radius`, async ({ page }) => {
        await offlineSun(page)
        if (frame === 'open') {
          // serveNearFeeds answers /api/orrery-bodies itself, with Horizons' Earth track that opens
          // the frame; gotoPreview's own craft stub would replace it with one that has no Earth.
          await serveNearFeeds(page)
          await gotoPreview(page, { craft: false })
        } else {
          await serveEarthFeeds(page)
          await gotoPreview(page)
        }

        await page.evaluate(() => {
          window.location.hash = '#place=earth'
        })
        await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', {
          timeout: 60_000,
        })
        // The flight holds Earth at about 15 px while its frame opens, long enough to read as
        // settled, so the panel (it opens when the flight lands, #349) says when to measure.
        await waitForPanel(page)
        const radius = await settledRadius(page)
        const openness = await canvas(page).getAttribute('data-orrery-earth-frame')

        test.info().annotations.push({
          type: 'earth-arrival',
          description: `${size.name} ${frame} frame=${openness} radius=${radius} diameter=${radius * 2}`,
        })
        expect(Number(openness)).toBe(frame === 'open' ? 1 : 0)
        expect(radius).toBeGreaterThan(size.px * 0.9)
        expect(radius).toBeLessThan(size.px * 1.1)
      })
    }
  })
}
