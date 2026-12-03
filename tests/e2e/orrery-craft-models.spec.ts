/**
 * Spacecraft 3D models at the home (#115; rebuilt for #383 after the flip deleted the classic
 * `/orrery/` spec). /api/orrery-bodies is mocked with a few craft moving in straight lines from
 * their real 2026-11-06 states. Opening a craft's Look closer loads its NASA model, or builds a
 * simplified one, in the studio view (`orrery-look-closer.spec.ts` drives that view's states).
 *
 * What changed with the flip, VERIFIED by a probe against `583cf009`: picking a craft at the home
 * no longer draws its model on the scene. The Beyond stop frames the heliosphere (`data-orrery-
 * focus` is `heliosphere`, `data-orrery-landed` is the craft) and `data-orrery-model` stays empty
 * with no `/models/` request, so the classic specs' "focusing Voyager 1 loads its NASA model" and
 * "switching the focused craft over and over leaves GPU objects flat" have no scene model to
 * look at. The scene model is drawn in the fly-in (`orrery-fly-in.spec.ts`, whose GPU test
 * counts geometries and textures across three round trips) and the studio view
 * (`orrery-look-closer.spec.ts`, whose leak test counts them across three opens). Which craft have
 * a file, and the load and dispose calls with a fake loader, are `orrery-craft-models.test.ts`,
 * `orrery-craft-model-fit.test.ts`, `orrery-craft-model-load.test.ts` and `orrery-craft-model-
 * layer.test.ts`.
 *
 * Here: the real network. The file is served as glTF (a missing file would come back as the SPA's
 * index.html with a 200), nothing is fetched until Look closer is asked, a stand-in is built
 * without a download, and the credit is a link in the panel.
 */
import { expect, type Page, test } from '@playwright/test'

import { openHome } from './homeOpen'
import { openDetails, waitForPanel } from './panelHelpers'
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
  group: 'deep-space' | 'mission',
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
    group,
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
    track('-31', 'Voyager 1', 'deep-space', [-32.2, -137.1, 99.2], [-0.0012, -0.00786, 0.00568]),
    track('-255', 'Psyche', 'mission', [1.2, 1.3, 0.05], [-0.008, 0.007, 0]),
  ],
  missing: [],
}

const panel = (page: Page) => page.locator('aside[data-destination]')
const detailView = (page: Page) => page.locator('[data-detail-view]')

async function openCraft(page: Page, naif: string) {
  await page.route('**/api/orrery-bodies', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PAYLOAD) }),
  )
  await page.route('https://eyes.nasa.gov/dsn/data/dsn.xml*', (route) =>
    route.fulfill({ status: 200, contentType: 'text/xml', body: '<dsn></dsn>' }),
  )
  await openHome(page, `/#place=naif:${naif}&tab=now`, { controls: false })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
  await waitForPanel(page)
}

test('Voyager 1 asks for no model until Look closer, then loads its NASA model, served as glTF', async ({
  page,
}) => {
  const models: { url: string; type: string }[] = []
  page.on('response', (r) => {
    if (r.url().includes('/models/craft/'))
      models.push({ url: r.url(), type: r.headers()['content-type'] ?? '' })
  })
  await openCraft(page, '-31')
  await openDetails(page)
  await expect(
    panel(page)
      .getByRole('link', { name: /3D model: NASA/ })
      .first(),
  ).toBeVisible()
  // No model is fetched until it is asked for.
  expect(models).toEqual([])
  await page.getByRole('button', { name: 'Look closer' }).click()
  await expect(detailView(page)).toHaveAttribute('data-detail-status', 'ready', {
    timeout: 20_000,
  })
  // A missing file would come back as the SPA's index.html with a 200 (the maplibre
  // worker lesson in docs/reference/globe-and-design.md): check what was actually served.
  expect(models.map((m) => new URL(m.url).pathname)).toEqual(['/models/craft/voyager.glb'])
  expect(models[0]?.type).not.toMatch(/html/)
})

test('a craft with no NASA model gets a simplified model, without a download', async ({ page }) => {
  const models: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/models/craft/')) models.push(r.url())
  })
  await openCraft(page, '-255')
  await openDetails(page)
  await expect(panel(page).getByText(/^Simplified model/)).toBeVisible()
  await page.getByRole('button', { name: 'Look closer' }).click()
  await expect(detailView(page)).toHaveAttribute('data-detail-status', 'ready', {
    timeout: 20_000,
  })
  expect(models).toEqual([])
})
