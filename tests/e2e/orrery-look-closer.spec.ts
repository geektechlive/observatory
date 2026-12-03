/**
 * The "Look closer" view at the home (#203, ADR 0021; rebuilt for #383 after the flip deleted
 * `orrery-detail-view.spec.ts`): a canvas and renderer of its own, mounted only while it is open,
 * with the orrery detached behind it. The button sits in the destination panel's Now tab.
 *
 * /api/orrery-bodies is mocked with craft moving in straight lines: Voyager 1 and Parker have NASA
 * models, Psyche a built stand-in (no download) and "Plain Probe" none at all.
 *
 * What a unit test already pins is not repeated here: which objects get the button
 * (`orrery-inspector-look-closer.test.tsx`), the view's own states, keys and aborts with a fake
 * renderer (`orrery-detail-view.test.tsx`, `orrery-detail-loading.test.tsx`), the guide's detail link
 * (`orrery-detail-link.test.tsx`; `detail` is no longer read from the address, #382) and the phone's Facts fold's framing numbers
 * (`detail-framing.test.ts`). These are the parts only a real GPU shows: the drag, the orrery
 * going idle, the GPU objects freed, Retry after a real network failure, an abort on a slow file.
 */
import { expect, type Locator, type Page, test } from '@playwright/test'

import { openHome } from './homeOpen'
import { subjectOf, waitForPanel } from './panelHelpers'
import { offlineSun } from './swpc'

test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(120_000)

const DAY_MS = 86_400_000
const JD_UNIX = 2440587.5
const jdNow = () => Math.floor(Date.now() / DAY_MS) + JD_UNIX

function track(
  naifId: string,
  name: string,
  pos: [number, number, number],
  vel: [number, number, number],
) {
  const start = jdNow() - 30
  const fine: number[] = []
  for (let i = 0; i <= 60; i += 1) {
    const t = i - 30
    fine.push(pos[0] + vel[0] * t, pos[1] + vel[1] * t, pos[2] + vel[2] * t, ...vel)
  }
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

const PAYLOAD = {
  generatedAt: new Date().toISOString(),
  coarseFetchedAt: new Date().toISOString(),
  frame: 'ecliptic-J2000',
  center: 'Sun',
  timeScale: 'TDB',
  units: { position: 'au', velocity: 'au/day' },
  sourceType: 'ephemeris',
  provider: 'jpl-horizons',
  bodies: [
    track('-31', 'Voyager 1', [-32.2, -137.1, 99.2], [-0.0012, -0.00786, 0.00568]),
    track('-96', 'Parker Solar Probe', [0.2, 0.15, 0.01], [-0.01, 0.02, 0]),
    track('-255', 'Psyche', [1.2, 1.3, 0.05], [-0.008, 0.007, 0]),
    track('-777', 'Plain Probe', [2.2, 0.3, 0.05], [-0.004, 0.007, 0]),
  ],
  missing: [],
}

const orreryCanvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const detailView = (page: Page) => page.locator('[data-detail-view]')
const detailCanvas = (page: Page) => page.locator('canvas[data-detail-canvas]')
const pageRoot = (page: Page) => page.locator('[data-orrery-page]')
const panel = (page: Page) => page.locator('aside[data-destination]')
const lookCloser = (page: Page) => page.getByRole('button', { name: 'Look closer' })

/** The craft key a place address names: `naif:-31` is Voyager 1. */
async function openCraft(page: Page, naif: string, name: string) {
  await page.route('**/api/orrery-bodies', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'X-Data-Age': '3600' },
      body: JSON.stringify(PAYLOAD),
    }),
  )
  await page.route('https://eyes.nasa.gov/dsn/data/dsn.xml*', (route) =>
    route.fulfill({ status: 200, contentType: 'text/xml', body: '<dsn></dsn>' }),
  )
  await openHome(page, `/#place=naif:${naif}&tab=now`, { controls: false })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
  await waitForPanel(page)
  await expect(subjectOf(page, name)).toBeVisible()
}

async function openDetail(page: Page) {
  await lookCloser(page).click()
  await expect(detailView(page)).toHaveAttribute('data-detail-status', 'ready', {
    timeout: 20_000,
  })
}

const attr = async (locator: Locator, name: string) =>
  Number((await locator.getAttribute(name)) ?? 'NaN')

test('the model turns from a drag, and from the keyboard and zoom buttons, and neither selects nor closes', async ({
  page,
}) => {
  await openCraft(page, '-31', 'Voyager 1')
  await openDetail(page)
  const hashBefore = await page.evaluate(() => window.location.hash)
  const box = await detailCanvas(page).boundingBox()
  expect(box).not.toBeNull()
  if (!box) return
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 90, y + 30, { steps: 8 })
  await page.mouse.up()
  await expect(detailView(page)).toBeVisible()
  expect(await page.evaluate(() => window.location.hash)).toBe(hashBefore)

  const camera = async () =>
    ((await detailCanvas(page).getAttribute('data-detail-camera')) ?? '').split(',').map(Number)
  const model = page.getByRole('group', { name: /Model of Voyager 1/ })
  await model.focus()
  const [theta0 = 0, , dist0 = 0] = await camera()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(async () => (await camera())[0]).toBeLessThan(theta0)
  await page.keyboard.press('+')
  await expect.poll(async () => (await camera())[2]).toBeLessThan(dist0)
  const closer = (await camera())[2] ?? 0
  await detailView(page).getByRole('button', { name: 'Zoom out' }).click()
  await expect.poll(async () => (await camera())[2]).toBeGreaterThan(closer)
  await expect(detailView(page)).toBeVisible()
})

test('while the view is open the orrery is off the page and idle; Escape brings it back drawing and keeps focus on the button', async ({
  page,
}) => {
  await openCraft(page, '-31', 'Voyager 1')
  const handle = await orreryCanvas(page).elementHandle()
  const drawsBefore = Number(await handle.getAttribute('data-orrery-draws'))
  await openDetail(page)
  await expect(orreryCanvas(page)).toHaveCount(0)
  expect(await handle.getAttribute('data-orrery-animating')).toBe('false')
  const frozen = await handle.getAttribute('data-orrery-draws')
  // Idle: the draw count holds still over a second of wall time.
  await page.waitForTimeout(1200)
  expect(await handle.getAttribute('data-orrery-draws')).toBe(frozen)
  await page.keyboard.press('Escape')
  await expect(detailView(page)).toHaveCount(0)
  // The panel keeps its object, and focus returns to the button that opened the view.
  await expect(subjectOf(page, 'Voyager 1')).toBeVisible()
  await expect(lookCloser(page)).toBeFocused()
  await expect(orreryCanvas(page)).toHaveCount(1)
  await expect
    .poll(async () => Number(await orreryCanvas(page).getAttribute('data-orrery-draws')))
    .toBeGreaterThan(drawsBefore)
})

test('opening a real, textured model three times frees every geometry, texture and scene it made', async ({
  page,
}) => {
  const warnings: string[] = []
  page.on('console', (m) => {
    warnings.push(m.text())
  })
  // Parker's file carries textures; the renderer holds one of its own besides.
  await openCraft(page, '-96', 'Parker Solar Probe')
  for (let i = 0; i < 3; i += 1) {
    await openDetail(page)
    // The model is really on the GPU while the view is open.
    await expect
      .poll(async () => attr(detailCanvas(page), 'data-detail-geometries'))
      .toBeGreaterThan(0)
    await expect
      .poll(async () => attr(detailCanvas(page), 'data-detail-textures'))
      .toBeGreaterThan(1)
    await detailView(page).getByRole('button', { name: 'Back to orrery' }).click()
    await expect(detailView(page)).toHaveCount(0)
  }
  // After each dispose the renderer was asked what it still held: nothing may remain.
  await expect(pageRoot(page)).toHaveAttribute('data-orrery-detail-leaked', '0')
  await expect(pageRoot(page)).toHaveAttribute('data-orrery-detail-opened', '3')
  await expect(pageRoot(page)).toHaveAttribute('data-orrery-detail-scenes', '0')
  await expect(pageRoot(page)).toHaveAttribute('data-orrery-detail-models', '0')
  expect(warnings.filter((w) => /too many active webgl contexts/i.test(w))).toEqual([])
})

test('a model that fails to load keeps the view open with Retry, and Retry shows the model', async ({
  page,
}) => {
  let mode: 'pass' | 'fail' = 'pass'
  await page.route('**/models/craft/voyager.glb', (route) =>
    mode === 'fail' ? route.abort('failed') : route.continue(),
  )
  await openCraft(page, '-31', 'Voyager 1')
  mode = 'fail'
  await lookCloser(page).click()
  await expect(detailView(page)).toHaveAttribute('data-detail-status', 'failed', {
    timeout: 15_000,
  })
  await expect(page.getByText('Model unavailable')).toBeVisible()
  // The facts stay beside it.
  await expect(subjectOf(page, 'Voyager 1')).toBeVisible()
  mode = 'pass'
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(detailView(page)).toHaveAttribute('data-detail-status', 'ready', {
    timeout: 15_000,
  })
  await expect(page.getByText('Model unavailable')).toHaveCount(0)
  await expect(pageRoot(page)).toHaveAttribute('data-orrery-detail-models', '1')
})

test('closing during a slow load aborts it and mounts nothing afterwards', async ({ page }) => {
  let mode: 'pass' | 'hold' = 'pass'
  let release: () => void = () => undefined
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/models/craft/voyager.glb', async (route) => {
    if (mode === 'hold') await gate
    await route.continue()
  })
  await openCraft(page, '-31', 'Voyager 1')
  mode = 'hold'
  await lookCloser(page).click()
  await expect(detailView(page)).toHaveAttribute('data-detail-status', 'loading')
  await page.keyboard.press('Escape')
  await expect(detailView(page)).toHaveCount(0)
  release()
  // Nothing mounts when the late file arrives: poll the counters for a second.
  await expect
    .poll(
      async () => [
        await detailCanvas(page).count(),
        await pageRoot(page).getAttribute('data-orrery-detail-scenes'),
        await pageRoot(page).getAttribute('data-orrery-detail-models'),
      ],
      { timeout: 1500, intervals: [250] },
    )
    .toEqual([0, '0', '0'])
  await expect(orreryCanvas(page)).toHaveCount(1)
})

test('an object with no model has no Look closer button; a stand-in model has one', async ({
  page,
}) => {
  await openCraft(page, '-777', 'Plain Probe')
  await expect(panel(page).getByRole('tabpanel')).toBeVisible()
  await expect(lookCloser(page)).toHaveCount(0)
  await page.evaluate(() => {
    window.location.hash = '#place=naif:-255&tab=now'
  })
  await expect(subjectOf(page, 'Psyche')).toBeVisible({
    timeout: 30_000,
  })
  await expect(lookCloser(page)).toHaveCount(1)
})

test('after closing, the view inset matches the panel as it is now, even if the window narrowed meanwhile', async ({
  page,
}) => {
  await openCraft(page, '-31', 'Voyager 1')
  await openDetail(page)
  // The window narrows while the view is open: the panel becomes a bottom sheet.
  await page.setViewportSize({ width: 800, height: 900 })
  await detailView(page).getByRole('button', { name: 'Back to orrery' }).click()
  await expect(detailView(page)).toHaveCount(0)
  await expect(orreryCanvas(page)).toHaveCount(1)
  const [stage, sheet] = await Promise.all([
    page.getByRole('region', { name: 'Orrery' }).boundingBox(),
    panel(page).boundingBox(),
  ])
  expect(stage).not.toBeNull()
  expect(sheet).not.toBeNull()
  if (!stage || !sheet) return
  // The inset is "right,bottom,top": a sheet takes room from the bottom, a drawer from the right.
  const isSheet = sheet.width > stage.width * 0.6
  expect(isSheet).toBe(true)
  const expectedBottom = stage.y + stage.height - sheet.y
  await expect
    .poll(async () => {
      const [right, bottom] = ((await orreryCanvas(page).getAttribute('data-orrery-inset')) ?? '')
        .split(',')
        .map(Number)
      return [Math.round(right ?? Number.NaN), Math.round(bottom ?? Number.NaN)]
    })
    .toEqual([0, Math.round(expectedBottom)])
})

test('a close that is not Back or Escape leaves focus alone', async ({ page }) => {
  await openCraft(page, '-31', 'Voyager 1')
  await openDetail(page)
  // A pasted link to another object closes the view (the selection changes).
  await page.evaluate(() => {
    window.location.hash = '#place=naif:-96&tab=now'
  })
  await expect(detailView(page)).toHaveCount(0)
  await expect(subjectOf(page, 'Parker Solar Probe')).toBeVisible({ timeout: 30_000 })
  await expect(lookCloser(page)).not.toBeFocused()
})

test.describe('on a phone (390 x 844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  const coveredBy = (target: Locator) =>
    target.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
      return top === el || el.contains(top) ? null : (top?.className ?? 'nothing')
    })

  test('a failed load shows Retry in the model band, not under the sheet', async ({ page }) => {
    let fail = false
    await page.route('**/models/craft/voyager.glb', (route) =>
      fail ? route.abort('failed') : route.continue(),
    )
    await openCraft(page, '-31', 'Voyager 1')
    fail = true
    await lookCloser(page).click()
    await expect(detailView(page)).toHaveAttribute('data-detail-status', 'failed', {
      timeout: 15_000,
    })
    const retry = page.getByRole('button', { name: 'Retry' })
    await expect(retry).toBeVisible()
    expect(await coveredBy(retry)).toBeNull()
    await expect(page.getByText('Model unavailable')).toBeInViewport()
  })

  test('the model band stays tall enough to see the model, over a sheet that is at most 41% of the stage', async ({
    page,
  }) => {
    await openCraft(page, '-31', 'Voyager 1')
    await openDetail(page)
    const band = await page.getByRole('group', { name: /Model of Voyager 1/ }).boundingBox()
    const sheet = await panel(page).boundingBox()
    const viewport = page.viewportSize()
    expect(band).not.toBeNull()
    expect(sheet).not.toBeNull()
    if (!band || !sheet || !viewport) return
    expect(band.height).toBeGreaterThanOrEqual(160)
    expect(sheet.height).toBeLessThanOrEqual(viewport.height * 0.41)
  })
})
