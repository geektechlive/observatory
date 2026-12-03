/**
 * Marker sizes against the Sun (#195, #196), measured from the renderer's own projected
 * radii (`data-orrery-px`, written only when a test sets the attribute). Zoomed into
 * Earth the Sun is at its px floor; nothing sized as a share of Earth may outgrow it.
 * In every scale mode the Sun stays above a craft icon.
 */
import { expect, type Page, test } from '@playwright/test'

import { serveCraft } from './craftPayload'
import { openHome } from './homeOpen'
import { serveMoons } from './moonPayload'
import { serveNeo } from './neoPayload'
import { openRailGroup } from './railFolds'
import { serveSats } from './satPayload'
import { serveSpaceTrack } from './spaceTrackPayload'
import { offlineSun } from './swpc'

test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})

interface Px {
  sun: number | null
  craft: number | null
  model: number | null
  moon: number | null
  l1: number | null
  asteroid: number | null
  satMarker: number | null
  satReentry: number | null
}

async function openOrrery(page: Page, withCraft = false) {
  await (withCraft ? serveCraft(page) : serveMoons(page))
  await serveNeo(page)
  await serveSats(page)
  await serveSpaceTrack(page)
  await openHome(page, '/#orrery')
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 20_000,
  })
  await canvas(page).evaluate((el) => {
    el.setAttribute('data-orrery-px', '')
  })
}

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')

async function readPx(page: Page): Promise<Px> {
  const raw = (await canvas(page).getAttribute('data-orrery-px')) ?? ''
  return raw
    ? (JSON.parse(raw) as Px)
    : {
        sun: null,
        craft: null,
        model: null,
        moon: null,
        l1: null,
        asteroid: null,
        satMarker: null,
        satReentry: null,
      }
}

async function zoomIn(page: Page) {
  const box = await canvas(page).boundingBox()
  if (!box) throw new Error('no canvas')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  for (let i = 0; i < 10; i += 1) {
    await page.mouse.wheel(0, -250)
    await page.waitForTimeout(100)
  }
}

test.describe('marker sizes against the Sun (#195, #196)', () => {
  test.use({ viewport: { width: 1920, height: 1080 } })

  for (const preset of ['Earth–Moon', 'Earth orbit'] as const) {
    test(`${preset}, zoomed in: no marker outgrows the Sun`, async ({ page }) => {
      await openOrrery(page)
      await page.getByRole('button', { name: preset, exact: true }).click()
      await openRailGroup(page, 'Earth orbit')
      await page.getByRole('switch', { name: 'Starlink' }).click()
      await page.getByRole('combobox', { name: /find/i }).fill('ISS')
      await page.getByRole('option', { name: /^ISS/ }).first().click()
      await zoomIn(page)
      await expect.poll(async () => (await readPx(page)).sun).not.toBeNull()
      await expect
        .poll(async () => {
          const px = await readPx(page)
          return [px.moon, px.l1, px.asteroid, px.satMarker, px.satReentry].filter(
            (v) => v !== null,
          ).length
        })
        .toBeGreaterThan(0)
      const px = await readPx(page)
      const sun = px.sun ?? 0
      for (const key of ['moon', 'l1', 'asteroid', 'satMarker', 'satReentry'] as const) {
        const value = px[key]
        if (value !== null) expect(value, `${key} px against the Sun`).toBeLessThanOrEqual(sun)
      }
    })
  }

  for (const [scale, view] of [
    ['Log distance', 'Heliosphere'],
    ['Proportional', 'Inner'],
  ] as const) {
    test(`${scale}: the Sun draws bigger than a spacecraft icon`, async ({ page }) => {
      await openOrrery(page, true)
      await page.getByRole('button', { name: scale, exact: true }).click()
      await page.getByRole('button', { name: view, exact: true }).click()
      await expect
        .poll(async () => {
          const px = await readPx(page)
          return px.craft !== null && px.sun !== null
        })
        .toBe(true)
      const px = await readPx(page)
      expect(px.sun ?? 0).toBeGreaterThan(px.craft ?? Infinity)
    })
  }

  for (const [scale, view] of [
    ['Big bodies', 'Inner'],
    ['Log distance', 'Inner'],
    ['Proportional', 'Inner'],
    ['Big bodies', 'Heliosphere'],
  ] as const) {
    test(`${scale}, ${view}: the focused craft's model is icon-sized, never bigger than the Sun (#204, #260)`, async ({
      page,
    }) => {
      await openOrrery(page, true)
      await page.getByRole('button', { name: scale, exact: true }).click()
      await page.getByRole('button', { name: view, exact: true }).click()
      await page.getByRole('combobox', { name: /find/i }).fill('Parker')
      await page.getByRole('option', { name: 'Parker Solar Probe', exact: true }).click()
      await expect(canvas(page)).toHaveAttribute('data-orrery-model', 'model:-96', {
        timeout: 15_000,
      })
      const bounded = async () => {
        await expect.poll(async () => (await readPx(page)).model).not.toBeNull()
        const px = await readPx(page)
        expect(px.sun, 'the Sun is measured').not.toBeNull()
        expect(px.model ?? Infinity, 'model px against the Sun').toBeLessThanOrEqual(px.sun ?? 0)
        // Icon-sized at any zoom (#260): the craft icon's 9 px radius, never the Sun's size.
        expect(px.model, 'model px').toBe(9)
      }
      await bounded()
      await zoomIn(page)
      await bounded()
    })
  }
})
