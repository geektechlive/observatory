/**
 * The orrery must not slow down with use (#91), at the home (rebuilt for #383 after the flip
 * deleted the classic spec). Chris's report: fine at first, slower after switching presets,
 * dragging and pinching. The cause was frame loops multiplying: each camera move scheduled a
 * second requestAnimationFrame, and a 1x clock kept every loop alive (30 cycles left 12,361
 * pending; 3 million draws). This soak asserts the counts stay flat, drags cause no React
 * renders, and the loop stops when idle.
 *
 * It is NOT part of `pnpm verify`: both tests skip unless `ORRERY_SOAK=1`. It is a long run of
 * repeated cycles (the owner asked for no soak in the gate, and its idle-redraw count flaked under
 * load as #368), so it is a command to run by hand when the frame loop, a layer or the camera
 * changes:
 *
 *     ORRERY_SOAK=1 pnpm test:e2e tests/e2e/orrery-soak.spec.ts
 *
 * What stands in for it in the gate: the fly-in's GPU test (`orrery-fly-in.spec.ts`, three round
 * trips), the Look closer leak test (`orrery-look-closer.spec.ts`, three opens) and the check that
 * the loop stops once motion is paused (`preview-pause-motion-294.spec.ts`, `data-orrery-animating`).
 * Nothing in the gate counts pending frames or listeners across many cycles; that is this spec.
 *
 * Idle margin (#368): redraws are counted over about four seconds of the page's own clock and may
 * be at most one per second-long wake-up in that time plus two, so timer jitter under load does not
 * fail it, while a leaked loop (which draws every frame, about 60 a second) still does by an order
 * of magnitude.
 */
import { expect, type Page, test } from '@playwright/test'

import { clickRail, openHome } from './homeOpen'
import { serveMoons } from './moonPayload'
import { serveNeo } from './neoPayload'
import { closePanel } from './panelHelpers'
import { offlineSun } from './swpc'

test.skip(
  process.env['ORRERY_SOAK'] !== '1',
  'a long soak, run by hand with ORRERY_SOAK=1; not part of pnpm verify (#383)',
)

test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(300_000)

/** Count requestAnimationFrame callbacks waiting to run: each live loop holds one. */
async function wrapRaf(page: Page) {
  await page.addInitScript(() => {
    const pending = new Set<number>()
    const raf = window.requestAnimationFrame.bind(window)
    const caf = window.cancelAnimationFrame.bind(window)
    window.requestAnimationFrame = (cb) => {
      const id = raf((t) => {
        pending.delete(id)
        cb(t)
      })
      pending.add(id)
      return id
    }
    window.cancelAnimationFrame = (id) => {
      pending.delete(id)
      caf(id)
    }
    ;(window as unknown as { rafPending: () => number }).rafPending = () => pending.size
  })
}

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const stat = async (page: Page, name: string) =>
  Number((await canvas(page).getAttribute(`data-orrery-${name}`)) ?? 'NaN')
const renders = async (page: Page) =>
  Number((await page.locator('[data-orrery-page]').getAttribute('data-orrery-renders')) ?? 0)
const rafPending = (page: Page) =>
  page.evaluate(() => (window as unknown as { rafPending: () => number }).rafPending())

/** A 1x clock wakes the idle loop once per this many ms (`SLOW_CLOCK_REDRAW_MS` in the renderer). */
const IDLE_WAKE_MS = 1000
/** Extra idle draws allowed over the wake rate: timer jitter on a loaded machine (#368). */
const IDLE_JITTER_DRAWS = 2

/**
 * The draw count and the page's clock, read together: the idle window is timed on the page, so a
 * loaded machine that stretches the test's own wait (and so the wake-ups in it) is measured (#368).
 */
const drawsAt = (page: Page): Promise<{ draws: number; at: number }> =>
  page.evaluate(() => ({
    draws: Number(
      document.querySelector('canvas[data-orrery-webgl]')?.getAttribute('data-orrery-draws') ??
        'NaN',
    ),
    at: performance.now(),
  }))

async function drag(page: Page, x: number, y: number) {
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 6; i += 1) await page.mouse.move(x + i * 14, y + i * 5)
  await page.mouse.up()
}

test('preset, drag, zoom and search cycles leave loops, listeners and GPU objects flat', async ({
  page,
}) => {
  await wrapRaf(page)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const metric = async (name: string) => {
    // Count what is retained, not garbage waiting for the collector.
    await cdp.send('HeapProfiler.collectGarbage')
    const { metrics } = await cdp.send('Performance.getMetrics')
    return metrics.find((m) => m.name === name)?.value ?? NaN
  }

  // Moons (#107) too: focusing Mars and Jupiter draws and hides them every cycle.
  await serveMoons(page)
  // And the close approaches (#92): the Earth–Moon preset opens the Earth frame each cycle.
  await serveNeo(page)
  await openHome(page, '/', { controls: false })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
  // Hold the home drift: the idle check below is about the loop stopping when nothing moves.
  await page.keyboard.press('Shift')
  const box = await canvas(page).boundingBox()
  const x = (box?.x ?? 0) + (box?.width ?? 0) * 0.3
  const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.5

  const cycle = async (i: number) => {
    await clickRail(page, 'Inner')
    await clickRail(page, 'Outer')
    await clickRail(page, 'Earth–Moon')
    await drag(page, x, y)
    await page.mouse.move(x, y)
    await page.mouse.wheel(0, i % 2 ? 120 : -120)
    const search = page.getByRole('combobox', { name: /find/i })
    // Planets with moons in turn: their moons and orbit loops come and go (#107).
    await search.fill(['mars', 'jupiter', 'saturn', 'earth'][i % 4] ?? 'mars')
    await search.press('Enter')
    await expect(canvas(page)).not.toHaveAttribute('data-orrery-moons', '')
    await closePanel(page)
  }

  // Warm up every planet the cycles visit before the baseline: each one's mapped sphere
  // and moon objects are built on its first visit and kept for reuse (#105, #107, #124).
  for (let i = 0; i < 4; i += 1) await cycle(i)
  await page.waitForTimeout(1500)
  const base = {
    listeners: await metric('JSEventListeners'),
    nodes: await metric('Nodes'),
    geometries: await stat(page, 'geometries'),
    programs: await stat(page, 'programs'),
  }

  for (let i = 4; i < 24; i += 1) {
    await cycle(i)
    expect(await rafPending(page)).toBeLessThanOrEqual(3)
  }
  await page.waitForTimeout(2500)

  // Nothing accumulated: frame loops, listeners, DOM, GPU objects.
  expect(await rafPending(page)).toBeLessThanOrEqual(2)
  expect(await metric('JSEventListeners')).toBeLessThanOrEqual(base.listeners * 1.25)
  expect(await metric('Nodes')).toBeLessThanOrEqual(base.nodes * 1.25)
  expect(await stat(page, 'geometries')).toBeLessThanOrEqual(base.geometries + 2)
  expect(await stat(page, 'programs')).toBe(base.programs)

  // Idle: the loop has stopped; the 1x clock wakes it about once a second at most (#368). The
  // home drift resumes whenever the camera arrives home (the cycles' closes did), and keeps the
  // loop running, so the drift is switched off the way a visitor can: reduced motion.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
    timeout: 15_000,
  })
  const before = await drawsAt(page)
  await page.waitForTimeout(4000)
  const after = await drawsAt(page)
  const wakes = Math.ceil((after.at - before.at) / IDLE_WAKE_MS)
  expect(after.draws - before.draws).toBeLessThanOrEqual(wakes + IDLE_JITTER_DRAWS)
})

test('dragging and zooming the camera does not re-render the page', async ({ page }) => {
  // Settle the page's network first (#93: the spacecraft and DSN fetches). Unanswered,
  // the spacecraft fetch retries with backoff inside the measured window, and each
  // retry renders the page: that is the network, not the drags this test is about.
  let tries = 0
  await page.route('**/api/orrery-bodies', (route) => {
    tries += 1
    return route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: '{"error":"test"}',
    })
  })
  await page.route('https://eyes.nasa.gov/dsn/data/dsn.xml*', (route) =>
    route.fulfill({ status: 200, contentType: 'text/xml', body: '<dsn></dsn>' }),
  )
  await openHome(page, '/', { controls: false })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
  // Retries exhausted: the first try and three retries (the page's own notice for it is hidden
  // at the home, so the requests are counted instead).
  await expect.poll(() => tries, { timeout: 30_000 }).toBe(4)
  await page.waitForTimeout(500)
  const box = await canvas(page).boundingBox()
  const x = (box?.x ?? 0) + (box?.width ?? 0) * 0.3
  const y = (box?.y ?? 0) + (box?.height ?? 0) * 0.5
  // The page renders on its own at the home (the clock, the feeds' refetches), about 1.5 a second
  // in the first run of this rewrite; so the idle rate is measured first, over five seconds, and
  // the drags may add three renders to it, not more.
  const idleFrom = await renders(page)
  await page.waitForTimeout(5000)
  const idleRate = ((await renders(page)) - idleFrom) / 5
  const before = await renders(page)
  const started = Date.now()
  for (let i = 0; i < 10; i += 1) {
    await drag(page, x, y)
    await page.mouse.wheel(0, i % 2 ? 120 : -120)
  }
  const seconds = (Date.now() - started) / 1000
  expect((await renders(page)) - before).toBeLessThanOrEqual(Math.ceil(idleRate * seconds) + 3)
})
