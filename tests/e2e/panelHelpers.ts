/**
 * The destination panel opens once the flight to its object lands (#349), so a test that picks a stop
 * and then measures the panel (a box, the stage it sits in, the view inset) waits for it first.
 */
import { expect, type Page } from '@playwright/test'

/** The destination panel, shown: a pick's flight has landed. Resolves to the panel's locator. */
export async function waitForPanel(page: Page, timeout = 60_000) {
  const panel = page.locator('aside[data-destination]')
  await expect(panel).toBeVisible({ timeout })
  return panel
}
