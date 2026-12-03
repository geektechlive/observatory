/**
 * Labels and rim markers keep off each other and off the stage's furniture at the home (#160,
 * #132), and crowded views still name what fits (#131, #127, #130). Rebuilt for #383 after the
 * flip deleted the classic spec. /api/orrery-bodies answers with Earth, the Moon, the moons and
 * Voyager 1 (a rim marker outside Heliosphere), and /api/orrery-neo with four close approaches.
 *
 * The placement rules (slots, obstacles, twins, crowding) are pinned by `orrery-label-keepout
 * .test.ts`, `orrery-label-obstacles.test.ts`, `orrery-label-crowding.test.ts` and
 * `orrery-labels.test.ts`; the labels under the Today hub and the destination panel by
 * `preview-labels-under-panels.spec.ts`. These tests lay out the real page. The furniture is
 * what the corner marks `data-label-obstacle` (wordmark, clock, Find, the buttons, the scale
 * badge) and, with a panel open, the panel.
 */
import { expect, type Page, test } from '@playwright/test'

import { clickRail, openHome } from './homeOpen'
import { moonPayload } from './moonPayload'
import { serveNeo } from './neoPayload'
import { waitForPanel } from './panelHelpers'
import { offlineSun } from './swpc'
import { voyager1 } from './voyagerPayload'

test.setTimeout(120_000)

const DAY_MS = 86_400_000
const JD_UNIX = 2440587.5
const AU_KM = 149_597_870.7
/** Today 12:00 UTC: a link with `t` opens paused, so the scene holds still. */
const NOON_MS = Math.floor(Date.now() / DAY_MS) * DAY_MS + DAY_MS / 2
const NOON_ISO = new Date(NOON_MS).toISOString().replace('.000Z', 'Z')
const NOON_JD = NOON_MS / DAY_MS + JD_UNIX

/**
 * Jupiter's four big moons at fixed angles at today's noon, so the cluster looks the same
 * every day (moonPayload's phases follow the calendar, and on some days Callisto had a
 * free slot and on others not).
 */
function jovianMoons(phasesDeg: readonly [number, number, number, number]) {
  const moons = [
    ['501', 'Io', 422_000, 1.77],
    ['502', 'Europa', 671_000, 3.55],
    ['503', 'Ganymede', 1_070_000, 7.155],
    ['504', 'Callisto', 1_883_000, 16.691],
  ] as const
  const start = NOON_JD - 3
  const step = 1 / 24
  return moons.map(([naifId, name, km, period], k) => {
    const r = km / AU_KM
    const w = (2 * Math.PI) / period
    const samples: number[] = []
    for (let i = 0; i <= 6 * 24; i += 1) {
      const a = ((phasesDeg[k] ?? 0) * Math.PI) / 180 + w * (start + i * step - NOON_JD)
      samples.push(
        r * Math.cos(a),
        r * Math.sin(a),
        0,
        -r * w * Math.sin(a),
        r * w * Math.cos(a),
        0,
      )
    }
    return {
      id: `naif:${naifId}`,
      naifId,
      name,
      parent: { naifId: '599', name: 'Jupiter' },
      center: '500@599',
      target: `${name} (${naifId})`,
      periodDays: period,
      semiMajorAxisKm: km,
      fine: { start, step, samples },
    }
  })
}

async function open(page: Page, url: string, moons?: ReturnType<typeof jovianMoons>) {
  await offlineSun(page)
  await serveNeo(page)
  const base = moonPayload()
  const body = JSON.stringify({
    ...base,
    bodies: [...base.bodies, voyager1()],
    ...(moons ? { moons } : {}),
  })
  await page.route('**/api/orrery-bodies', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body }),
  )
  await openHome(page, url, { controls: false })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
}

interface Found {
  text: string
  rim: string
  furniture: boolean
  l: number
  t: number
  r: number
  b: number
}

/** The stage's furniture: what the corner marks, the badge, and a panel when one is up. */
const FURNITURE = '[data-label-obstacle], aside[data-destination]'

/** Every shown label and rim marker, and every piece of stage furniture, as boxes. */
async function boxes(page: Page, furnitureSelector: string): Promise<Found[]> {
  return page.evaluate((selector) => {
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { l: r.left, t: r.top, r: r.right, b: r.bottom }
    }
    const labels = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-orrery-page] [role="group"][aria-label="Bodies"] button',
      ),
    ]
      .filter((b) => !b.hidden && b.getBoundingClientRect().width > 0)
      .map((b) => ({
        text: b.textContent,
        rim: b.dataset['rim'] ?? '',
        furniture: false,
        ...rect(b),
      }))
    const furniture = [...document.querySelectorAll<HTMLElement>(selector)]
      .filter((e) => e.getBoundingClientRect().width > 0 && getComputedStyle(e).display !== 'none')
      .map((e) => ({ text: e.textContent.slice(0, 30), rim: '', furniture: true, ...rect(e) }))
    return [...labels, ...furniture]
  }, furnitureSelector)
}

/** Pairs that overlap, furniture with furniture excepted. */
async function collisions(
  page: Page,
  which: (a: Found, b: Found) => boolean,
  furnitureSelector = FURNITURE,
) {
  const all = await boxes(page, furnitureSelector)
  const out: string[] = []
  for (let i = 0; i < all.length; i += 1) {
    for (let j = i + 1; j < all.length; j += 1) {
      const a = all[i]
      const b = all[j]
      if (!a || !b || (a.furniture && b.furniture) || !which(a, b)) continue
      // 1 px of slack: rounding at the boxes' edges.
      if (a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1) {
        out.push(`${a.text} × ${b.text}`)
      }
    }
  }
  return out
}

/** Any pair with a rim marker or a piece of furniture in it (#132). */
const touchesRimOrFurniture = (a: Found, b: Found) =>
  a.rim !== '' || b.rim !== '' || a.furniture || b.furniture

const RIM_MARKER = '[data-orrery-page] button[data-kind="craft"][data-rim]:not([data-rim=""])'

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test.describe(`the Earth-Moon view at ${String(viewport.width)} px (#160, #132)`, () => {
    test.use({ viewport })

    test('no label, rim marker or piece of furniture overlaps another, and with an asteroid’s panel open nothing sits under it', async ({
      page,
    }) => {
      await open(page, '/')
      await clickRail(page, 'Earth–Moon')
      await expect(page.locator(RIM_MARKER).first()).toBeVisible({ timeout: 30_000 })
      await expect
        .poll(() => collisions(page, touchesRimOrFurniture), { timeout: 10_000 })
        .toEqual([])

      const asteroid = page.locator('[data-orrery-page] button[data-kind="asteroid"]:visible')
      await expect(asteroid.first()).toBeVisible({ timeout: 20_000 })
      // Close approaches: on a phone too, no two shown labels overlap (#130).
      await expect.poll(() => collisions(page, () => true), { timeout: 10_000 }).toEqual([])
      await asteroid.first().click()
      await waitForPanel(page)
      await expect
        .poll(() => collisions(page, touchesRimOrFurniture), { timeout: 10_000 })
        .toEqual([])
    })
  })
}

test.describe('the Heliosphere view at 1280 x 720 (#131)', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('the planets keep their names, and no two labels overlap', async ({ page }) => {
    // A fixed moment, so the planets sit the same way on every run.
    await open(page, '/#t=2026-11-11T12:00:00Z')
    await clickRail(page, 'Heliosphere')
    const hiddenPlanets = () =>
      page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            '[data-orrery-page] [role="group"][aria-label="Bodies"] button:not([data-kind])',
          ),
        ]
          .filter((b) => b.hidden)
          .map((b) => b.textContent),
      )
    await expect.poll(hiddenPlanets, { timeout: 20_000 }).toEqual([])
    expect(await collisions(page, () => true)).toEqual([])
  })
})

test.describe('crowded clusters on a phone (#127)', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('Jupiter’s four moons all keep their labels', async ({ page }) => {
    // A crowded cluster: before #127, Ganymede and Callisto lost every slot here.
    await open(page, `/#place=jupiter&t=${NOON_ISO}`, jovianMoons([20, 40, 200, 160]))
    const shownMoons = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('[data-orrery-page] button[data-kind="moon"]')]
          .filter((b) => !b.hidden)
          .map((b) => b.textContent)
          .sort(),
      )
    await expect
      .poll(shownMoons, { timeout: 30_000 })
      .toEqual(['Callisto', 'Europa', 'Ganymede', 'Io'])
  })
})

test.describe('the labels follow the furniture (#132 review)', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('opening the Controls sheet, with nothing selected, redraws the labels', async ({
    page,
  }) => {
    // Paused by the link, so nothing else asks for a frame.
    await open(page, `/#t=${NOON_ISO}`)
    const canvas = page.locator('canvas[data-orrery-webgl]')
    const draws = async () => Number((await canvas.getAttribute('data-orrery-draws')) ?? 0)
    // Wait for the scene to settle: two reads a second apart agree.
    let before = -1
    await expect
      .poll(async () => {
        const a = await draws()
        await page.waitForTimeout(1000)
        const b = await draws()
        before = b
        return a === b
      })
      .toBe(true)
    await page.getByRole('button', { name: 'Controls', exact: true }).click()
    await expect.poll(draws).toBeGreaterThan(before)
  })
})
