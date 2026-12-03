/**
 * Earth's neighbourhood in the orrery at the home (#92, #154, #187, #216; rebuilt for #383 after
 * the flip deleted `orrery-neo`, `orrery-scale-preset` and `orrery-reentry-elements`).
 * /api/orrery-bodies (Earth and the Moon) and /api/orrery-neo (close approaches near that Earth)
 * are mocked: the Earth-Moon preset opens the Earth frame with L1 and the approaches in it, the
 * filters change what is drawn, a hazardous approach opens in the destination panel with its pass
 * drawn, a re-entry prediction for a switched-off group draws one ring, and a scale change keeps
 * an Earth view.
 *
 * The filters' own arithmetic is pinned by `orrery-neo-controls.test.tsx` and
 * `orrery-close-approach.test.ts`, the ring's elements by `orrery-reentry-elements.test.ts` and
 * the label rules by `orrery-label-keepout.test.ts`.
 */
import { expect, type Page, test } from '@playwright/test'

import { clickRail, openHome } from './homeOpen'
import { lookupTrajectory } from './lookupPayload'
import { serveMoons } from './moonPayload'
import { serveNeo } from './neoPayload'
import { closePanel, openDetails, subjectOf, waitForPanel } from './panelHelpers'
import { openRailGroup } from './railFolds'
import { REENTRY_NAME, serveStarlinkReentry } from './reentryElementsPayload'
import { serveSats } from './satPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)
test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})
test.use({ viewport: { width: 1440, height: 900 } })

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const panel = (page: Page) => page.locator('aside[data-destination]')
const attr = async (page: Page, name: string) => (await canvas(page).getAttribute(name)) ?? ''

async function openOrrery(page: Page, url = '/') {
  await serveMoons(page)
  await serveNeo(page)
  await openHome(page, url, { controls: false })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
}

test.describe('Earth’s neighbourhood (#92)', () => {
  test('the Earth–Moon preset opens the Earth frame, with L1 and the approaches; the filters change which are drawn', async ({
    page,
  }) => {
    await openOrrery(page)
    // The home view: the frame is closed.
    await expect.poll(() => attr(page, 'data-orrery-earth-frame')).toBe('0.00')
    await clickRail(page, 'Earth–Moon')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'earth')
    await expect.poll(() => attr(page, 'data-orrery-earth-frame')).toBe('1.00')
    await expect(canvas(page)).toHaveAttribute('data-orrery-l1', 'true')
    // Within 30 days, the default (#136): all four.
    await expect.poll(() => attr(page, 'data-orrery-asteroids')).toBe('4')
    // The approaches are labelled, in their colours.
    const labels = page.locator('[data-orrery-page] button[data-kind="asteroid"]:visible')
    await expect.poll(() => labels.count()).toBeGreaterThan(0)
    // The L1 & L2 craft come on with the preset.
    await openRailGroup(page, 'Spacecraft')
    await expect(page.getByRole('switch', { name: /L1 & L2/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )

    await openRailGroup(page, 'Near Earth')
    const window = page.getByRole('group', { name: /closest approach/i })
    await window.getByRole('button', { name: /within a day/i }).click()
    await expect.poll(() => attr(page, 'data-orrery-asteroids')).toBe('1')
    await window.getByRole('button', { name: /within a week/i }).click()
    await expect.poll(() => attr(page, 'data-orrery-asteroids')).toBe('3')
    await page.getByRole('switch', { name: /risk list only/i }).click()
    await expect.poll(() => attr(page, 'data-orrery-asteroids')).toBe('1')
    await page.getByRole('switch', { name: /risk list only/i }).click()
    await page.getByRole('switch', { name: /hazardous only/i }).click()
    await expect.poll(() => attr(page, 'data-orrery-asteroids')).toBe('1')
    await expect(page.getByText(/1 of 4 drawn/)).toBeVisible()
    await page.getByRole('switch', { name: /hazardous only/i }).click()
    await window.getByRole('button', { name: /within 30 days/i }).click()
    await expect.poll(() => attr(page, 'data-orrery-asteroids')).toBe('4')
  })

  test('a hazardous approach opens in the panel, its pass drawn, the terms kept apart', async ({
    page,
  }) => {
    await openOrrery(page)
    await page.getByRole('combobox', { name: /find/i }).fill('2026 TA1')
    await page.getByRole('option', { name: /^2026 TA1/ }).click()
    await waitForPanel(page)
    await expect(subjectOf(page, /2026 TA1/)).toBeVisible()
    await openDetails(page)
    await expect(
      panel(page).getByText('Potentially hazardous asteroid', { exact: false }),
    ).toBeVisible()
    const terms = panel(page)
      .getByRole('list', { name: /impact terms/i })
      .getByRole('listitem')
    await expect(terms).toHaveCount(4)
    await expect(terms.nth(3)).toContainText('Confirmed impact: No')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'sb:2026 TA1')
    await expect
      .poll(async () => Number(await attr(page, 'data-orrery-asteroid-path')))
      .toBeGreaterThan(40)
    // Focused, it sits in the open frame.
    await expect.poll(() => attr(page, 'data-orrery-earth-frame')).toBe('1.00')
  })

  test('an object looked up at JPL that is also a close approach is drawn once (#216)', async ({
    page,
  }) => {
    // SBDB's answer for the same object as the approach `sb:2026 TA1`, keyed by SPK-ID.
    const twin = {
      id: 'sb:54000001',
      spkid: '54000001',
      name: '(2026 TA1)',
      designation: '2026 TA1',
      prefix: null,
      kind: 'asteroid',
      orbitClass: null,
      neo: true,
      pha: true,
    }
    await page.route('**/api/trajectory?*', (route) => {
      const url = new URL(route.request().url())
      const q = (k: string) => url.searchParams.get(k) ?? ''
      return route.fulfill({ json: lookupTrajectory(twin, q('start'), q('end'), q('step')) })
    })
    await openOrrery(page, '/#place=lookup:54000001')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'lookup:54000001', {
      timeout: 30_000,
    })
    await expect.poll(() => attr(page, 'data-orrery-asteroids')).toBe('4')
    // The close approach draws it: the lookup's marker, line and label hide, and the chosen key
    // follows the approach, which draws its pass.
    await expect.poll(() => attr(page, 'data-orrery-lookup')).toBe('')
    await expect.poll(() => attr(page, 'data-orrery-lookup-path')).toBe('0')
    await expect
      .poll(async () => Number(await attr(page, 'data-orrery-asteroid-path')))
      .toBeGreaterThan(40)
    await expect(page.locator('[data-orrery-page] button[data-kind="lookup"]:visible')).toHaveCount(
      0,
    )
    // Once the approaches' filter leaves it out and nothing chooses it, the lookup draws it.
    await openRailGroup(page, 'Near Earth')
    await page.getByRole('switch', { name: /risk list only/i }).click()
    await waitForPanel(page)
    await closePanel(page)
    await expect.poll(() => attr(page, 'data-orrery-asteroids')).toBe('1')
    await expect.poll(() => attr(page, 'data-orrery-lookup')).toBe('lookup:54000001')
  })
})

test.describe('scale mode on an Earth view (#187)', () => {
  for (const [button, preset] of [
    ['Earth orbit', 'orbit'],
    ['Earth–Moon', 'earth'],
  ] as const) {
    test(`${button} stays ${preset} when the scale changes`, async ({ page }) => {
      await openOrrery(page)
      await clickRail(page, button)
      await expect(canvas(page)).toHaveAttribute('data-orrery-focus', preset)
      await clickRail(page, 'Log distance')
      await expect(canvas(page)).toHaveAttribute('data-orrery-scale', 'log')
      await expect(canvas(page)).toHaveAttribute('data-orrery-focus', preset)
    })
  }
})

test.describe('re-entry objects outside the switched-on groups (#154)', () => {
  test('a Starlink prediction with Starlink off draws one ring and a label, without downloading the group', async ({
    page,
  }) => {
    await serveMoons(page)
    await serveNeo(page)
    const requested = await serveSats(page)
    await serveStarlinkReentry(page)
    await openHome(page, '/', { controls: false })
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
      timeout: 30_000,
    })
    await clickRail(page, 'Earth orbit')
    await expect.poll(() => attr(page, 'data-orrery-sat-mode')).toBe('points')
    await openRailGroup(page, 'Earth orbit')
    await expect(page.getByRole('switch', { name: 'Starlink' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    // The default switches draw 55, and the prediction's own object is not one of them.
    await expect.poll(async () => Number(await attr(page, 'data-orrery-sat-drawn'))).toBe(55)
    await expect.poll(async () => Number(await attr(page, 'data-orrery-sat-reentries'))).toBe(1)
    // Its label says what it is, when it is predicted down, how sure, and whose data it is.
    // The stage's own label, not the Earth orbit tab's "re-entry due" pick button.
    const label = page.locator('[role="group"][aria-label="Bodies"] button[data-kind="reentry"]')
    await expect(label).toBeVisible()
    await expect(label).toContainText(REENTRY_NAME)
    await expect(label).toContainText('±12 h')
    await expect(label).toContainText('Space-Track.org')
    expect(requested).not.toContain('starlink')
  })

  // 2026-11-07 had five predictions at once, all Starlinks: every one is ringed, and the labels
  // that show keep off each other and off the rest (#127, #131).
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`five predictions: five rings, labels that do not overlap at ${String(viewport.width)} px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport)
      await serveMoons(page)
      await serveNeo(page)
      await serveSats(page)
      await serveStarlinkReentry(page, 5)
      await openHome(page, '/', { controls: false })
      await expect(page.locator('[data-orrery-mode]')).toHaveAttribute(
        'data-orrery-mode',
        'webgl',
        { timeout: 30_000 },
      )
      await clickRail(page, 'Earth orbit')
      await expect
        .poll(async () => Number(await attr(page, 'data-orrery-sat-reentries')), {
          timeout: 20_000,
        })
        .toBe(5)
      const labels = page.locator(
        '[role="group"][aria-label="Bodies"] button[data-kind="reentry"]:not([hidden])',
      )
      await expect(labels.first()).toBeVisible()
      await expect.poll(() => overlaps(page), { timeout: 10_000 }).toEqual([])
    })
  }
})

/** Visible stage labels (a re-entry label among them) whose boxes overlap another's. */
async function overlaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const boxes = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-orrery-page] [role="group"][aria-label="Bodies"] button',
      ),
    ]
      .filter((b) => !b.hidden && b.getBoundingClientRect().width > 0)
      .map((b) => ({ text: b.textContent.slice(0, 24), r: b.getBoundingClientRect() }))
    const out: string[] = []
    boxes.forEach((a, i) => {
      for (const b of boxes.slice(i + 1)) {
        // 1 px of slack for rounding at the edges.
        if (
          a.r.left < b.r.right - 1 &&
          a.r.right > b.r.left + 1 &&
          a.r.top < b.r.bottom - 1 &&
          a.r.bottom > b.r.top + 1
        ) {
          out.push(`${a.text} x ${b.text}`)
        }
      }
    })
    return out
  })
}
