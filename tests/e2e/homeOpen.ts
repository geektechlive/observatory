/**
 * Opening the home for the specs that were written for the orrery page (#292). Before the flip
 * they went to `/#orrery` or `/orrery/#focus=…`, where the control rail sat beside the stage. Every
 * path is the home now: the opening is skipped and the rail is the Controls panel, which a click on
 * the corner's Controls button opens (wide screens; a phone has its own sheet, `orrery-controls-
 * sheet.spec.ts`).
 */
import { expect, type Page } from '@playwright/test'

import { gotoPreview } from './openingPayload'

/** Opens the rail's panel when it is shut; a no-op when it is already showing. */
export async function openControls(page: Page): Promise<void> {
  const rail = page.getByRole('region', { name: 'Orrery controls' })
  if (await rail.isVisible()) return
  await page.getByRole('button', { name: 'Controls', exact: true }).click()
  await expect(rail).toBeVisible()
}

/**
 * Clicks a button in the Controls panel (a preset, a scale, a switch), opening the panel first.
 * Choosing a preset shuts the panel at the home, so a spec that chooses twice needs this each time.
 */
export async function clickRail(page: Page, name: string): Promise<void> {
  await openControls(page)
  await page
    .getByRole('region', { name: 'Orrery controls' })
    .getByRole('button', { name, exact: true })
    .click()
}

/**
 * Goes to `url` (any old path or hash: the router rewrites it), skips the opening, and opens the
 * Controls panel unless `controls` is false. The spec mocks its own /api/orrery-bodies, so no
 * craft are served for the sweep.
 */
export async function openHome(
  page: Page,
  url = '/',
  { controls = true }: { controls?: boolean } = {},
): Promise<void> {
  await gotoPreview(page, { craft: false, url })
  if (controls) await openControls(page)
}

/**
 * The flat map the specs once reached with the lens's Map button: since the flip it is the Earth
 * stop's Expand view (`EarthMap`, #283), whose layer switches are shown with it. Waits for the map's
 * canvas. A spec that mocks feeds does it before calling this.
 */
export async function openEarthMap(
  page: Page,
  viewport: { width: number; height: number } = { width: 1440, height: 900 },
  tab = 'quakes',
): Promise<void> {
  await page.setViewportSize(viewport)
  await gotoPreview(page, { url: `/#place=earth&tab=${tab}` })
  const panel = page.locator('aside[data-destination]')
  await expect(panel).toBeVisible({ timeout: 60_000 })
  await panel.getByRole('button', { name: 'Expand' }).click()
  await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 30_000 })
}
