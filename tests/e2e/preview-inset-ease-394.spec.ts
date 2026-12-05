/**
 * The view inset eases; the body never jumps sideways in one frame (#394, ADR 0040), behind
 * `?next=1`. When a landing opens the destination panel, or Expand widens it, or a phone's sheet
 * rises, the page's ResizeObserver hands the renderer a new inset and the projection window shifts.
 * That used to be applied at once: at 1440 x 900 Mars's screen x went 720 to 492 in one frame.
 *
 * The body's drawn place is read from `data-orrery-focus-px` ("x,y,radiusPx", canvas px), which the
 * renderer writes on every drawn frame where it changed. A recorder keeps those writes from the
 * moment the landing is marked (or an explicit mark), starting from where the body was then, since
 * the landing's own frame often writes nothing. The check is the largest share of the whole travel
 * that one step took: the ease's first step is at most 29 percent of it (the ease advances by at
 * most 50 ms a frame), a cut is all of it. It does not look at time, so a slow machine's long
 * frames cannot fail it.
 */
import { expect, type Page, test } from '@playwright/test'

import { MOON_KEY } from '../../src/next/destination/placeKeys'
import { serveEarthFeeds } from './earthPayload'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { waitForPanel } from './panelHelpers'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const panel = (page: Page) => page.locator('aside[data-destination]')

interface Sample {
  t: number
  x: number
  y: number
  /** The body's drawn radius, px. */
  r: number
}

async function record(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as {
      __samples: Sample[]
      __recording: boolean
      __startRecording: () => void
    }
    w.__samples = []
    w.__recording = false
    w.__startRecording = () => {
      w.__samples = []
      w.__recording = true
      // Where the body is as the mark is made: a frame that did not move it writes nothing, so the
      // landing's own frame leaves no sample, and the first write would already be part way.
      const now = document
        .querySelector('canvas[data-orrery-webgl]')
        ?.getAttribute('data-orrery-focus-px')
      const [x = Number.NaN, y = Number.NaN, r = Number.NaN] = (now ?? '').split(',').map(Number)
      w.__samples.push({ t: performance.now(), x, y, r })
    }
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement
        // A landing marks the start: the writes from there on are the panel opening.
        if (r.attributeName === 'data-orrery-landed' && el.getAttribute(r.attributeName)) {
          if (!w.__recording) w.__startRecording()
        }
        if (r.attributeName === 'data-orrery-focus-px' && w.__recording) {
          const [x = Number.NaN, y = Number.NaN, rad = Number.NaN] = (
            el.getAttribute(r.attributeName) ?? ''
          )
            .split(',')
            .map(Number)
          w.__samples.push({ t: performance.now(), x, y, r: rad })
        }
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-orrery-landed', 'data-orrery-focus-px'],
    })
  })
}

const samples = (page: Page): Promise<Sample[]> =>
  page.evaluate(() => (window as unknown as { __samples: Sample[] }).__samples)

const mark = (page: Page): Promise<void> =>
  page.evaluate(() => {
    ;(window as unknown as { __startRecording: () => void }).__startRecording()
  })

/** Waits until the loop is idle (the ease and any refit are over) and the panel is as it will stay. */
async function idle(page: Page): Promise<void> {
  await expect
    .poll(() => orreryCanvas(page).getAttribute('data-orrery-animating'), {
      timeout: 60_000,
      intervals: [300],
    })
    .toBe('false')
}

/**
 * The ease has begun: a write after the mark's own. The inset dataset changes in the frame the
 * renderer is told, and `data-orrery-animating` still says "false" until the frame after it runs,
 * so idle() alone could return before the ease has drawn anything.
 */
const moved = (page: Page) =>
  expect.poll(async () => (await samples(page)).length, { timeout: 30_000 }).toBeGreaterThan(1)

const insetRight = async (page: Page): Promise<number> =>
  Number(((await orreryCanvas(page).getAttribute('data-orrery-inset')) ?? '0').split(',')[0])

/**
 * The most of the whole travel one step may take. The ease's first step is at most 0.29 of it
 * (50 ms of the 320 ms, ease-out quad); a cut is 1. 0.45 leaves room for whole-px rounding of a
 * short travel and for the recorder's own timing, and fails a cut by more than half.
 */
const MAX_STEP_SHARE = 0.45

interface Worst {
  /** The net travel along the axis, px. */
  travel: number
  /** The largest single step, px. */
  maxStep: number
  steps: number
}

function worstStep(list: Sample[], axis: 'x' | 'y' | 'r'): Worst {
  const first = list[0]
  const last = list[list.length - 1]
  if (!first || !last) return { travel: 0, maxStep: 0, steps: 0 }
  let maxStep = 0
  for (let i = 1; i < list.length; i += 1) {
    const a = list[i - 1]
    const b = list[i]
    if (a && b) maxStep = Math.max(maxStep, Math.abs(b[axis] - a[axis]))
  }
  return { travel: Math.abs(last[axis] - first[axis]), maxStep, steps: list.length }
}

/** Moved, over more than one step, and never most of it in one. */
function expectSlide(w: Worst, minTravel: number): void {
  expect(w.travel).toBeGreaterThan(minTravel)
  expect(w.steps).toBeGreaterThan(4)
  expect(w.maxStep).toBeLessThanOrEqual(w.travel * MAX_STEP_SHARE)
}

async function openHome(page: Page, near = false): Promise<void> {
  await offlineSun(page)
  if (near) {
    await serveNearFeeds(page)
    await gotoPreview(page, { craft: false })
  } else {
    await serveEarthFeeds(page)
    await gotoPreview(page)
  }
  // Pause motion, so the slow drift does not keep the loop (and the body) moving once it lands.
  const pause = page.getByRole('button', { name: 'Pause motion' })
  if ((await pause.count()) > 0) await pause.click()
}

async function pick(page: Page, place: string, key: string): Promise<void> {
  await page.evaluate((p) => {
    window.location.hash = `#place=${p}`
  }, place)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', key, { timeout: 60_000 })
  await waitForPanel(page)
  // The inset follows the panel through the page's ResizeObserver, a frame or more after it is
  // shown, and animating can still read "false" before it: wait for it, then for the ease's first
  // draw, then for the loop to rest.
  await expect(orreryCanvas(page)).not.toHaveAttribute('data-orrery-inset', /^0,0,0$/)
  await moved(page)
  await idle(page)
}

test.describe('1440 px', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('Mars lands and the panel opens: the body slides aside, it does not jump', async ({
    page,
  }) => {
    await record(page)
    await openHome(page)
    await pick(page, 'mars', 'Mars')
    // The issue's 228 px.
    expectSlide(worstStep(await samples(page), 'x'), 150)
  })

  test('the Moon (a frame preset) lands and the panel opens without a jump', async ({ page }) => {
    await record(page)
    await openHome(page, true)
    await pick(page, 'moon', MOON_KEY)
    const list = await samples(page)
    const x = worstStep(list, 'x')
    const y = worstStep(list, 'y')
    // Whichever way the frame sits, no axis that travels does it in one step.
    expect(Math.max(x.travel, y.travel)).toBeGreaterThan(50)
    for (const axis of [x, y])
      expect(axis.maxStep).toBeLessThanOrEqual(axis.travel * MAX_STEP_SHARE)
    expect(worstStep(list, 'r').maxStep).toBeLessThanOrEqual(3)
  })

  test('Expand and Collapse: the body slides, it does not jump', async ({ page }) => {
    await record(page)
    await openHome(page)
    await pick(page, 'earth', 'Earth')

    await mark(page)
    await panel(page).getByRole('button', { name: 'Expand' }).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    // The inset follows the panel's box through the page's observer, a frame or two later.
    await expect.poll(async () => (await insetRight(page)) > 900).toBe(true)
    await moved(page)
    await idle(page)
    expectSlide(worstStep(await samples(page), 'x'), 100)

    await mark(page)
    await panel(page).getByRole('button', { name: 'Collapse' }).click()
    await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
    await expect.poll(async () => (await insetRight(page)) < 700).toBe(true)
    await moved(page)
    await idle(page)
    expectSlide(worstStep(await samples(page), 'x'), 100)
  })

  test('a window resize is a cut, not an ease', async ({ page }) => {
    await record(page)
    await openHome(page)
    await pick(page, 'earth', 'Earth')
    await panel(page).getByRole('button', { name: 'Expand' }).click()
    await expect.poll(async () => (await insetRight(page)) > 900).toBe(true)
    await idle(page)

    await mark(page)
    await page.setViewportSize({ width: 1100, height: 900 })
    await expect.poll(async () => (await insetRight(page)) < 900).toBe(true)
    await moved(page)
    await idle(page)
    // The refit blend goes on writing after the inset is settled: judge once the writes stop.
    let seen = -1
    await expect
      .poll(
        async () => {
          const n = (await samples(page)).length
          const still = n === seen
          seen = n
          return still
        },
        { intervals: [400], timeout: 30_000 },
      )
      .toBe(true)
    const list = await samples(page)
    const final = list[list.length - 1]
    expect(final).toBeDefined()
    // The inset is cut with the canvas: the body is at its final x within a draw or two of the
    // mark (the camera's own refit blend goes on changing its size, not its place).
    const away = list.slice(1).filter((s) => Math.abs(s.x - (final?.x ?? 0)) > 1)
    expect(away.length).toBeLessThanOrEqual(2)
  })

  test('the loop stops once the ease is over', async ({ page }) => {
    await record(page)
    await openHome(page)
    await pick(page, 'mars', 'Mars')
    // idle() read animating = false; it stays so: no loop is left running by the ease.
    await page.waitForTimeout(600)
    expect(await orreryCanvas(page).getAttribute('data-orrery-animating')).toBe('false')
  })
})

test.describe('390 px phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the Moon (a frame preset) lands and the sheet rises: it slides and keeps its size', async ({
    page,
  }) => {
    await record(page)
    await openHome(page, true)
    await pick(page, 'moon', MOON_KEY)
    const list = await samples(page)
    expectSlide(worstStep(list, 'y'), 60)
    // A preset refit is a cut at rest, so the frame's distance could have jumped with the inset:
    // the Moon's drawn size does not.
    expect(worstStep(list, 'r').maxStep).toBeLessThanOrEqual(3)
  })

  test('Mars lands and the sheet rises: the body slides up, it does not jump', async ({ page }) => {
    await record(page)
    await openHome(page)
    await pick(page, 'mars', 'Mars')
    expectSlide(worstStep(await samples(page), 'y'), 60)
  })
})
