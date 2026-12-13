/**
 * A change to the stage while the fly-home runs re-aims the flight instead of cutting it (#336),
 * behind the `?next=1` preview. A window resize (or a view-inset change, which takes the same
 * `refitPreset` path) used to cut the camera straight to home: the visitor landed at home but
 * jumped instead of flying. Now the flight keeps drawing and ends framed for the stage as it is
 * then. The classic site's presets still cut on a refit (their flights are 0.9 s blends).
 */
import { expect, type Page, test } from '@playwright/test'

import { SHIP_IN_MS, SHIP_OUT_MS, SHIP_TURN_MS } from '../../src/components/orrery/three/shipFlight'
import {
  awayFrom,
  cameraNow,
  drawnPositions,
  gap,
  markDraws,
  settled,
  type Vec,
  watchCamera,
} from './cameraWatch'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const WIDE = { width: 1440, height: 900 }
const NARROW = { width: 1440, height: 560 }

test.use({ viewport: WIDE })

const panel = (page: Page) => page.locator('aside[data-destination]')

async function openHome(page: Page): Promise<void> {
  await offlineSun(page)
  await serveNearFeeds(page)
  await gotoPreview(page, { craft: false })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere', {
    timeout: 60_000,
  })
}

/**
 * Waits for the flight home to land: at `end` (home's distance from its target, within 2 percent)
 * and still. `settled` alone will not do mid-flight: a re-aimed flight turns toward home first, and
 * for up to 0.9 s of turning its distance does not change, which reads as stopped.
 */
async function landedHome(page: Page, end: number): Promise<void> {
  let before: Vec = (await cameraNow(page)).position
  await expect
    .poll(
      async () => {
        const now = await cameraNow(page)
        const still = gap(before, now.position) < now.offset * 0.02
        before = now.position
        return still && Math.abs(now.offset - end) / end < 0.02
      },
      { intervals: [200], timeout: 60_000 },
    )
    .toBe(true)
}

test('a resize mid-flight home re-aims the flight: it keeps drawing, and ends framed for the new stage', async ({
  page,
}) => {
  await watchCamera(page)
  await openHome(page)

  // What home looks like at each size, at rest: the framings to end in.
  const framedWide = (await settled(page)).offset
  await page.setViewportSize(NARROW)
  const framedNarrow = (await settled(page)).offset
  await page.setViewportSize(WIDE)
  await settled(page)
  // The sizes must frame home differently for this test to mean anything.
  expect(Math.abs(framedNarrow - framedWide) / framedWide).toBeGreaterThan(0.02)

  // Fly to Mars, then close it: the flight home.
  await page.evaluate(() => {
    window.location.hash = '#place=mars'
  })
  await expect(panel(page)).toBeVisible({ timeout: 60_000 })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Mars', {
    timeout: 60_000,
  })
  const atMars = (await settled(page)).position
  await panel(page).getByRole('button', { name: 'Back out to the solar system' }).click()
  await expect(panel(page)).toHaveCount(0)
  await expect.poll(() => awayFrom(page, atMars), { timeout: 30_000 }).toBeGreaterThan(10)

  // Mid-flight: the window shortens. Record what is drawn from the moment the stage has the new
  // size, so a draw before the resize reached the renderer cannot stand in for a flight.
  await page.setViewportSize(NARROW)
  await expect
    .poll(() => orreryCanvas(page).evaluate((c) => c.clientHeight), { intervals: [20] })
    .toBeLessThanOrEqual(NARROW.height)
  const here: Vec = (await cameraNow(page)).position
  await markDraws(page)
  await landedHome(page, framedNarrow)
  const end = (await cameraNow(page)).position
  const travelled = gap(here, end)
  expect(travelled).toBeGreaterThan(10)
  const drawn = (await drawnPositions(page)).map((d) => gap(here, d))
  const partWay = drawn.filter((d) => d > travelled * 0.1 && d < travelled * 0.9).length
  expect(partWay).toBeGreaterThan(0)

  // And it landed framed for the short stage, not for the tall one it set out with.
  expect(Math.abs((await cameraNow(page)).offset - framedNarrow) / framedNarrow).toBeLessThan(0.02)
})

/** Home's camera distance at rest at a stage size: where a flight home ends. */
async function homeOffsetAt(page: Page, size: { width: number; height: number }): Promise<number> {
  await page.setViewportSize(size)
  return (await settled(page)).offset
}

/**
 * Times flights on the page's own clock (`performance.now`, the clock the renderer's flight runs
 * on), not the test's (#392): under a loaded machine the test's polls and its CDP resizes lag by
 * seconds, which a wall-clock measure counted as flight. Records each click, each window resize
 * and the camera's distance from its target at every draw.
 */
async function watchFlightClock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as {
      __clock: { clicks: number[]; resizes: number[]; offsets: [number, number][] }
    }
    const clock: typeof w.__clock = { clicks: [], resizes: [], offsets: [] }
    w.__clock = clock
    new MutationObserver((records) => {
      for (const r of records) {
        const raw = (r.target as HTMLElement).getAttribute('data-orrery-camera') ?? ''
        const [ox = 0, oy = 0, oz = 0] = raw.split(',').map(Number)
        clock.offsets.push([performance.now(), Math.hypot(ox, oy, oz)])
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-orrery-camera'],
    })
    document.addEventListener('click', () => clock.clicks.push(performance.now()), true)
    window.addEventListener('resize', () => clock.resizes.push(performance.now()))
  })
}

/** Page-clock ms from the last click: when the flight landed, and the first and last resize. */
interface FlightTimes {
  landed: number
  firstResize: number | null
  lastResize: number | null
}

/**
 * When the last flight landed: the first draw after which the camera's distance from its target
 * stays within 0.5 percent of where it ended (the home drift turns the camera but keeps that
 * distance, so it does not count as flying).
 */
const flightTimes = (page: Page): Promise<FlightTimes> =>
  page.evaluate(() => {
    const { clicks, resizes, offsets } = (
      window as unknown as {
        __clock: { clicks: number[]; resizes: number[]; offsets: [number, number][] }
      }
    ).__clock
    const click = clicks[clicks.length - 1] ?? 0
    const after = offsets.filter(([t]) => t >= click)
    const end = after[after.length - 1]?.[1] ?? 0
    let landed = after[0]?.[0] ?? click
    for (const [t, offset] of after) {
      if (Math.abs(offset - end) > end * 0.005) landed = Number.NaN
      else if (Number.isNaN(landed)) landed = t
    }
    const since = resizes.filter((t) => t >= click).map((t) => t - click)
    return {
      landed: landed - click,
      firstResize: since[0] ?? null,
      lastResize: since[since.length - 1] ?? null,
    }
  })

/**
 * Close Mars and wait for the flight home to land at `end` and stop. `during` runs as soon as the
 * flight is under way. Returns its page-clock times.
 */
async function flyHome(page: Page, end: number, during: () => Promise<void>): Promise<FlightTimes> {
  await page.evaluate(() => {
    window.location.hash = '#place=mars'
  })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Mars', {
    timeout: 60_000,
  })
  const atMars = (await settled(page)).position
  await panel(page).getByRole('button', { name: 'Back out to the solar system' }).click()
  await expect
    .poll(() => awayFrom(page, atMars), { intervals: [20], timeout: 30_000 })
    .toBeGreaterThan(10)
  await during()
  await landedHome(page, end)
  return flightTimes(page)
}

/**
 * The longest one ship flight can take, from the renderer's own timings: its longer straight leg
 * and a full turn. A re-aim plans a fresh flight from where the camera is, so it lasts at most this.
 */
const ONE_FLIGHT_MS = Math.max(SHIP_IN_MS, SHIP_OUT_MS) + SHIP_TURN_MS
/** The renderer holds re-aims to one per this many ms (`REAIM_GAP_MS`), the last one winning. */
const REAIM_GAP_MS = 150
/** Room for a few late frames on a loaded machine, on the page's clock. */
const SLACK_MS = 750

test('several resizes in a row during the flight home do not make it crawl', async ({ page }) => {
  await watchCamera(page)
  await watchFlightClock(page)
  await openHome(page)
  const framedShort = await homeOffsetAt(page, NARROW)

  // The flight home with nothing disturbing it, at the short size.
  const normal = await flyHome(page, framedShort, async () => {})

  // The same flight with the stage resized six times, 60 ms apart (a panel or sheet that changes
  // size over several frames), ending at the short size.
  await page.setViewportSize(WIDE)
  await settled(page)
  const disturbed = await flyHome(page, framedShort, async () => {
    for (const height of [880, 700, 860, 640, 820, NARROW.height]) {
      await page.setViewportSize({ width: WIDE.width, height })
      await page.waitForTimeout(60)
    }
  })

  test.info().annotations.push({
    type: 'flight home, page ms',
    description: JSON.stringify({ normal, disturbed }),
  })
  // One undisturbed flight fits the bound below, so the bound is a real flight's length.
  expect(normal.landed).toBeLessThan(ONE_FLIGHT_MS + SLACK_MS)
  // The resizes came mid-flight: after the click and before it landed. (On a machine slow enough
  // for them to run past the landing, this test would prove nothing, so it says so.)
  expect(disturbed.firstResize).not.toBeNull()
  expect(disturbed.lastResize ?? Infinity).toBeLessThan(disturbed.landed)
  // Each re-aim starts a fresh flight from where the camera is, so once the stage stops changing
  // the flight home takes at most one flight more (plus the held re-aim's gap). A crawl, where
  // re-aims go on after the stage settles, lands later than that. Timed from the last resize on
  // the page's clock, so neither the test's lag nor when the resizes began counts (#392).
  const tail = disturbed.landed - (disturbed.lastResize ?? 0)
  expect(tail).toBeLessThan(ONE_FLIGHT_MS + REAIM_GAP_MS + SLACK_MS)
})
