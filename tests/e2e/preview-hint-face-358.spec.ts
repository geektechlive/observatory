/**
 * The "New here?" prompt's type face (#358). In the preview it is Archivo upright, like the rest
 * of look A (it was the last italic serif); the classic orrery keeps its own italic display face.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview, orreryCanvas, serveOpeningCraft } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)
test.use({ viewport: { width: 1440, height: 900 } })

const chipText = (page: Page) =>
  page
    .getByRole('note')
    .filter({ hasText: 'New here?' })
    .locator('span')
    .filter({ hasText: 'New here?' })
    .first()

test('the preview sets "New here?" in Archivo, upright', async ({ page }) => {
  await offlineSun(page)
  await gotoPreview(page)
  await expect(chipText(page)).toBeVisible({ timeout: 60_000 })
  const face = await chipText(page).evaluate((el) => {
    const s = getComputedStyle(el)
    return { family: s.fontFamily, style: s.fontStyle }
  })
  expect(face.family.split(',')[0]?.replace(/["']/g, '').trim()).toBe('Archivo')
  expect(face.style).toBe('normal')
})

test('the classic orrery keeps its italic display face for "New here?"', async ({ page }) => {
  await offlineSun(page)
  await serveOpeningCraft(page)
  await page.goto('/#orrery')
  await expect(orreryCanvas(page)).toBeVisible({ timeout: 60_000 })
  await expect(chipText(page)).toBeVisible({ timeout: 60_000 })
  const face = await chipText(page).evaluate((el) => {
    const s = getComputedStyle(el)
    return { family: s.fontFamily, style: s.fontStyle }
  })
  expect(face.family).not.toMatch(/archivo/i)
  expect(face.style).toBe('italic')
})
