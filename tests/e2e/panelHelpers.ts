/**
 * The destination panel opens once the flight to its object lands (#349), so a test that picks a stop
 * and then measures the panel (a box, the stage it sits in, the view inset) waits for it first.
 */
import { expect, type Locator, type Page } from '@playwright/test'

/**
 * The destination panel's Follow button for an object, which names it: a craft or a satellite's
 * panel is headed by its stop ("Beyond", "Earth orbit") and the object is in the line under the
 * heading and in this button, so a spec that asks "is Voyager 1 open" looks here.
 */
export function subjectOf(page: Page, name: string | RegExp): Locator {
  const escaped = typeof name === 'string' ? name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : ''
  const label = typeof name === 'string' ? new RegExp(`^Follow ${escaped}$`) : name
  return page.locator('aside[data-destination]').getByRole('button', { name: label })
}

/** Closes the destination panel with its own control: "Back out to the solar system". */
export async function closePanel(page: Page): Promise<void> {
  await page
    .locator('aside[data-destination]')
    .getByRole('button', { name: 'Back out to the solar system' })
    .click()
  await expect(page.locator('aside[data-destination]')).toHaveCount(0)
}

/**
 * Opens the panel's "Details and sources" fold if it is shut: an object's source line, facts and
 * notes sit inside it (hidden until opened, so a spec that reads them opens it first).
 */
export async function openDetails(page: Page): Promise<void> {
  const fold = page
    .locator('aside[data-destination]')
    .getByRole('button', { name: /^Details and sources/ })
  if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click()
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
}

/** The destination panel, shown: a pick's flight has landed. Resolves to the panel's locator. */
export async function waitForPanel(page: Page, timeout = 60_000) {
  const panel = page.locator('aside[data-destination]')
  await expect(panel).toBeVisible({ timeout })
  return panel
}
