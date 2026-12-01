/**
 * A resize mid-flight to a frame target (#365, on #349), behind the `?next=1` preview. The Moon is
 * seen in the Earth-Moon frame, a preset, so a resize mid-flight refits a preset (not a body's
 * stop). `data-orrery-landed` must stay away through that refit, carry no mark from the previous
 * pick, and name the Moon only once the camera is at the Moon's frame.
 */
import { expect, type Page, test } from '@playwright/test'

import { MOON_KEY } from '../../src/next/destination/placeKeys'
import { awayFrom, cameraNow, gap, settled, watchCamera } from './cameraWatch'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

test.use({ viewport: { width: 1440, height: 900 } })

const landed = (page: Page) => orreryCanvas(page).getAttribute('data-orrery-landed')
const place = (page: Page, name: string) =>
  page.evaluate((p) => {
    window.location.hash = `#place=${p}`
  }, name)

test('a resize mid-flight to the Moon lands it as the Moon, once the camera is at its frame', async ({
  page,
}) => {
  await watchCamera(page)
  await offlineSun(page)
  await serveNearFeeds(page)
  await gotoPreview(page, { craft: false })

  // A previous pick, landed: its mark must not survive into the next flight.
  await place(page, 'mars')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Mars', {
    timeout: 60_000,
  })
  const atMars = (await cameraNow(page)).position

  await place(page, 'moon')
  await expect.poll(() => awayFrom(page, atMars), { timeout: 30_000 }).toBeGreaterThan(0.2)
  // Flying: Mars's mark went at the pick and the Moon's is not there yet.
  expect(await landed(page)).toBeNull()

  // Mid-flight: the window changes size, which refits the Moon's frame. Once the renderer has
  // drawn on at the new size, the pick has still not landed: a cut would have landed it.
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect
    .poll(() => orreryCanvas(page).evaluate((c) => c.clientHeight), { intervals: [20] })
    .toBeLessThanOrEqual(800)
  const draws = async () => Number(await orreryCanvas(page).getAttribute('data-orrery-draws'))
  const drawn = await draws()
  await expect.poll(draws, { timeout: 10_000 }).toBeGreaterThan(drawn + 1)
  expect(await landed(page)).toBeNull()

  // The mark names the Moon, and when it does the camera is at the Moon's frame: it has not moved
  // on from where it was when the mark appeared (a drift is a few px, a flight is the whole way).
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', MOON_KEY, {
    timeout: 60_000,
  })
  const atMark = await cameraNow(page)
  const final = await settled(page)
  expect(gap(atMark.position, final.position)).toBeLessThan(atMark.offset * 0.05)
  expect(gap(final.position, atMars)).toBeGreaterThan(0.5)
})
