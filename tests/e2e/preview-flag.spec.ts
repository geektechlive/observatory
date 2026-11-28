/**
 * The redesign's preview switch (#276, ADR 0040). Without it `/` is the Earth console as
 * before; `?next=1` shows the new home (for now the orrery with a Preview badge) and is
 * remembered; `?next=0` returns to the default site. Only `/` changes.
 */
import { expect, test } from '@playwright/test'

import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(90_000)

test('without the switch, / is the default site', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#console-tab-earth')).toBeVisible()
  await expect(page.locator('[data-preview-home]')).toHaveCount(0)
})

test('an in-app move off home in the preview loads the default site there', async ({ page }) => {
  await offlineSun(page)
  await page.goto('/?next=1')
  await expect(page.locator('[data-preview-home]')).toBeVisible()
  // What the orrery's Sky view link does (`navigate` in viewRoute.ts).
  await page.evaluate(() => {
    window.history.pushState(null, '', '/sun/')
    window.dispatchEvent(new Event('observatory:location'))
  })
  await expect(page.locator('#console-tab-sun')).toBeVisible()
  await expect(page.locator('[data-preview-home]')).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe('/sun/')
})

test('with the switch on, the dial back to Earth shows the preview', async ({ page }) => {
  await offlineSun(page)
  await page.goto('/sun/?next=1')
  await expect(page.locator('#console-tab-sun')).toBeVisible()
  await page.locator('#console-tab-earth').click()
  await expect(page.locator('[data-preview-home]')).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/')
})

test('?next=1 shows the new home, remembers it, and ?next=0 leaves', async ({ page }) => {
  await offlineSun(page)
  await page.goto('/?next=1')
  const home = page.locator('[data-preview-home]')
  await expect(home).toBeVisible()
  await expect(home.getByText('Preview', { exact: true })).toBeVisible()
  await page.locator('[data-orrery-mode]').first().waitFor({ timeout: 60_000 })
  await expect(page.locator('#console-tab-earth')).toHaveCount(0)

  // A later visit with no switch in the address keeps the preview.
  await page.goto('/')
  await expect(page.locator('[data-preview-home]')).toBeVisible()

  // The other paths are untouched while the preview is on.
  await page.goto('/sun/')
  await expect(page.locator('[data-preview-home]')).toHaveCount(0)
  await expect(page.locator('#console-tab-sun')).toBeVisible()

  // Leaving forgets it.
  await page.goto('/?next=0')
  await expect(page.locator('#console-tab-earth')).toBeVisible()
  await page.goto('/')
  await expect(page.locator('[data-preview-home]')).toHaveCount(0)
})
