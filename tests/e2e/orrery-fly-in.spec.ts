/**
 * The fly-in at the home (#261, #268; rebuilt for #383 after the flip deleted the classic
 * `/orrery/` spec). With ESA DISCOS sizes for a craft, "Look closer" happens in the orrery itself:
 * it eases to true scale, flies in to the model at its real size on the orrery's own canvas, and
 * Back, Escape or a push out at the wall flies back out to the scale and view the visitor had.
 * Reduced motion cuts. Without DISCOS sizes the close-up stays the studio view
 * (`orrery-look-closer.spec.ts`). /api/orrery-bodies and /api/discos are mocked.
 *
 * Already pinned by unit tests, so not repeated: the flight path's maths (`orrery-fly-in-path.test
 * .ts`), the driver's phases and cancel rules (`orrery-fly-in-driver.test.ts`), the options
 * (`orrery-fly-in-options.test.ts`), the overlay's buttons, badge and range text
 * (`orrery-fly-in-overlay.test.tsx`) and the gate that decides a push is past the closest zoom
 * (`orrery-zoom-gate.test.ts`). The two-finger pinch rides the same gate as the wheel and is not
 * driven here.
 *
 * Gone with the classic page: "a preset during the fly-in ends it". The stage's Controls and
 * Guide buttons are `visibility: hidden` while a fly-in runs (`orrery.module.css`,
 * `.stage[data-detail='fly-in'] .sheetToggle`), so at the home no preset can be chosen mid-flight;
 * Escape, Back and a push out at the wall are the ways out, and all three are tested here. The
 * driver's own rules (a drag stops a flight, leaving back out) are `orrery-fly-in-driver.test.ts`.
 */
import { expect, type Page, test } from '@playwright/test'

import { openHome } from './homeOpen'
import { subjectOf, waitForPanel } from './panelHelpers'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(90_000)

const DAY_MS = 86_400_000
const JD_UNIX = 2440587.5
const jdNow = () => Math.floor(Date.now() / DAY_MS) + JD_UNIX

function track(naifId: string, name: string, pos: [number, number, number]) {
  const start = jdNow() - 30
  const fine: number[] = []
  for (let i = 0; i <= 60; i += 1) fine.push(...pos, 0, 0, 0)
  return {
    id: `naif:${naifId}`,
    naifId,
    name,
    mission: `${name} (test)`,
    category: 'spacecraft',
    group: 'mission',
    target: `${name} (spacecraft) (${naifId})`,
    observedUntil: null,
    availableFrom: null,
    availableTo: null,
    fine: { start, step: 1, samples: fine },
    coarse: null,
  }
}

const BODIES = {
  generatedAt: new Date().toISOString(),
  coarseFetchedAt: new Date().toISOString(),
  frame: 'ecliptic-J2000',
  center: 'Sun',
  timeScale: 'TDB',
  units: { position: 'au', velocity: 'au/day' },
  sourceType: 'ephemeris',
  provider: 'jpl-horizons',
  bodies: [track('-96', 'Parker Solar Probe', [0.2, 0.15, 0.01])],
  missing: [],
}

function discosObject(o: Record<string, unknown>) {
  return {
    cosparId: null,
    satno: null,
    name: 'x',
    objectClass: null,
    massKg: null,
    shape: null,
    widthM: null,
    heightM: null,
    depthM: null,
    diameterM: null,
    spanM: null,
    xSectMaxM2: null,
    operators: [],
    firstEpoch: null,
    fetchedAt: new Date().toISOString(),
    ...o,
  }
}

async function serve(page: Page) {
  await offlineSun(page)
  await page.route('**/api/orrery-bodies', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(BODIES) }),
  )
  await page.route('**/api/discos', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        generatedAt: new Date().toISOString(),
        citation: 'ESA DISCOS (DISCOSweb)',
        craft: {
          '-96': discosObject({ name: 'Parker Solar Probe', diameterM: 2.3, heightM: 3, spanM: 3 }),
        },
        satellites: {},
        missing: [],
      }),
    }),
  )
}

const orrery = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const overlay = (page: Page) => page.locator('[data-fly-in]')
const lookCloser = (page: Page) => page.getByRole('button', { name: 'Look closer' })
/** The fly-in's phase on the orrery's canvas: '', waiting, enter, arrived or leave. */
const phase = async (page: Page) => (await orrery(page).getAttribute('data-orrery-fly')) ?? ''
/** The camera's range to the craft in the fly-in, km. */
const rangeKm = async (page: Page) =>
  Number((await orrery(page).getAttribute('data-orrery-fly-km')) || Number.NaN)

/** Opens Parker's card at the home and waits for the camera to land on it. */
async function openParker(page: Page, name = 'Parker Solar Probe') {
  await serve(page)
  await openHome(page, '/#place=naif:-96&tab=now', { controls: false })
  await expect(orrery(page)).toHaveAttribute('data-orrery-focus', 'naif:-96', { timeout: 30_000 })
  await waitForPanel(page)
  await expect(subjectOf(page, name)).toBeVisible()
}

/** The direction from the camera's target to the camera (data-orrery-camera's offset). */
const viewDir = async (page: Page) => {
  const [x = 0, y = 0, z = 0] = ((await orrery(page).getAttribute('data-orrery-camera')) ?? '')
    .split(',')
    .map(Number)
  const n = Math.hypot(x, y, z)
  return [x / n, y / n, z / n] as const
}
const angleDeg = (a: readonly number[], b: readonly number[]) =>
  (Math.acos(
    Math.min(1, (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0)),
  ) *
    180) /
  Math.PI

/** The largest relative change between two `data-orrery-sizes` strings (`Sun:93.1,Mercury:12.9`). */
function sizesDrift(a: string | null, b: string | null): number {
  const read = (s: string | null) =>
    new Map((s ?? '').split(',').map((p) => [p.split(':')[0] ?? '', Number(p.split(':')[1])]))
  const before = read(a)
  const after = read(b)
  if (before.size === 0 || before.size !== after.size) return Number.POSITIVE_INFINITY
  let worst = 0
  for (const [name, px] of before) {
    const now = after.get(name)
    if (now === undefined || Number.isNaN(px) || px === 0) return Number.POSITIVE_INFINITY
    worst = Math.max(worst, Math.abs(now - px) / px)
  }
  return worst
}

test('Parker flies in on the orrery’s one canvas to its real size, keeping the angle, with a bracket on the way; Escape flies back out to the view it had', async ({
  page,
}) => {
  await openParker(page)
  const before = await viewDir(page)
  const sizesBefore = await orrery(page).getAttribute('data-orrery-sizes')
  await lookCloser(page).click()
  await expect(overlay(page)).toBeVisible({ timeout: 20_000 })
  // No second canvas: the orrery draws the fly-in.
  await expect(page.locator('canvas[data-detail-canvas]')).toHaveCount(0)
  await expect(page.locator('[data-fly-badge]')).toHaveText('TRUE SCALE')
  // A 3 m body and a 3 m span: the body is scaled, a robust radius of 1.5 m.
  await expect(orrery(page)).toHaveAttribute('data-orrery-fly-model-m', '1.5000', {
    timeout: 10_000,
  })
  // Far out the craft is under a pixel: the bracket at full strength with a km range.
  const target = page.locator('[data-fly-target]')
  await expect(target).toHaveCSS('opacity', '1', { timeout: 5_000 })
  await expect(target).toContainText(/km$/)
  // About five seconds later it has arrived, a few hundred metres off, and the bracket is gone.
  await expect.poll(() => phase(page), { timeout: 12_000 }).toBe('arrived')
  expect(await rangeKm(page)).toBeLessThan(2)
  await expect(orrery(page)).toHaveAttribute('data-orrery-fly-true', '1.00')
  await expect(target).toHaveCSS('opacity', '0')
  expect(Number(await target.getAttribute('data-fly-target-radius'))).toBeGreaterThan(40)
  // Straight in: the visitor's angle is kept.
  expect(angleDeg(before, await viewDir(page))).toBeLessThan(1)

  await page.keyboard.press('Escape')
  await expect(overlay(page)).toHaveCount(0)
  await expect.poll(() => phase(page), { timeout: 8_000 }).toBe('')
  // Straight back out, to the scale the visitor had.
  expect(angleDeg(before, await viewDir(page))).toBeLessThan(1)
  // The bodies draw as large as before, give or take the settling of the flight home (a pixel
  // fraction in each of ninety).
  await expect
    .poll(async () => sizesDrift(sizesBefore, await orrery(page).getAttribute('data-orrery-sizes')))
    .toBeLessThan(0.05)
  await expect(lookCloser(page)).toBeFocused()
})

test('with reduced motion there is no flight: the camera is at arrival at once', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openParker(page)
  await lookCloser(page).click()
  await expect.poll(() => phase(page), { timeout: 3_000 }).toBe('arrived')
  expect(await rangeKm(page)).toBeLessThan(2)
})

// The corner's wordmark is drawn over the overlay's Back button and takes the click: #385.
test('a click on Back to orrery reaches the button and flies back out (#385)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openParker(page)
  await lookCloser(page).click()
  await expect.poll(() => phase(page), { timeout: 10_000 }).toBe('arrived')
  await overlay(page).getByRole('button', { name: 'Back to orrery' }).click({ timeout: 5_000 })
  await expect(overlay(page)).toHaveCount(0)
  await expect.poll(() => phase(page), { timeout: 8_000 }).toBe('')
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('a tap on Back to orrery reaches the button and flies back out (#385)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openParker(page)
    await lookCloser(page).tap()
    await expect.poll(() => phase(page), { timeout: 10_000 }).toBe('arrived')
    await overlay(page).getByRole('button', { name: 'Back to orrery' }).tap({ timeout: 5_000 })
    await expect(overlay(page)).toHaveCount(0)
    await expect.poll(() => phase(page), { timeout: 8_000 }).toBe('')
  })
})

test('flying in and back leaves nothing more on the GPU', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openParker(page)
  const counts = async () =>
    [
      await orrery(page).getAttribute('data-orrery-geometries'),
      await orrery(page).getAttribute('data-orrery-textures'),
    ].join(',')
  const round = async () => {
    await lookCloser(page).click()
    await expect.poll(() => phase(page), { timeout: 10_000 }).toBe('arrived')
    await page.keyboard.press('Escape')
    await expect.poll(() => phase(page), { timeout: 8_000 }).toBe('')
  }
  // One round first: the stars and the sky's maps load on the first fly-in and then stay.
  await round()
  const settled = await counts()
  await round()
  await round()
  await expect.poll(counts).toBe(settled)
})

/** One wheel gesture: `n` events of `dy` px, 16 ms apart, then the gesture gap. */
async function wheelGesture(page: Page, n: number, dy: number) {
  for (let i = 0; i < n; i += 1) {
    await page.mouse.wheel(0, dy)
    await page.waitForTimeout(16)
  }
  await page.waitForTimeout(700)
}

test('zooming in past the closest zoom on a craft flies in; out at the wall flies back out', async ({
  page,
}) => {
  await openParker(page)
  const box = await orrery(page).boundingBox()
  if (!box) throw new Error('no canvas')
  // Left of the panel, on empty canvas.
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3)
  // The gesture that carries the camera to its closest zoom never crosses (its tail is momentum).
  await wheelGesture(page, 60, -100)
  await expect(overlay(page)).toHaveCount(0)
  // A fresh push at the limit does.
  await wheelGesture(page, 8, -100)
  await expect(overlay(page)).toBeVisible({ timeout: 20_000 })
  // Arrived (reduced motion would cut; here the flight takes its few seconds), then out to the
  // wall: that gesture stops there, and a fresh push out goes back.
  await expect.poll(() => phase(page), { timeout: 12_000 }).toBe('arrived')
  await wheelGesture(page, 120, 100)
  expect(await phase(page)).toBe('arrived')
  await wheelGesture(page, 8, 100)
  await expect(overlay(page)).toHaveCount(0)
  await expect.poll(() => phase(page), { timeout: 8_000 }).toBe('')
})

test('zooming in on a planet never flies in', async ({ page }) => {
  await serve(page)
  await openHome(page, '/#place=mars&tab=now', { controls: false })
  await expect(orrery(page)).toHaveAttribute('data-orrery-focus', 'Mars', { timeout: 30_000 })
  await waitForPanel(page)
  const box = await orrery(page).boundingBox()
  if (!box) throw new Error('no canvas')
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3)
  await wheelGesture(page, 60, -100)
  await wheelGesture(page, 20, -100)
  await expect(overlay(page)).toHaveCount(0)
  expect(await phase(page)).toBe('')
})
