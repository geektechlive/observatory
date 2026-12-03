/**
 * Where the first Tab lands after the opening (#374). A visitor who waits out the sweep, or cuts
 * it with the Skip button, and then presses Tab must start at the top of the page: the skip link
 * (`index.html`, the first element in the body) is the first stop, not Pause motion or Find. The
 * #344 walk focuses the skip link itself first, so it cannot see this.
 */
import { expect, type Page, test } from '@playwright/test'

import { orreryCanvas, serveOpeningCraft } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

test.use({ viewport: { width: 1440, height: 900 } })

/** Where focus is now: the element's own tag, class and target, never its text. */
const focusedStop = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement
    if (!el || el === document.body) return 'body'
    return `${el.tagName.toLowerCase()}.${el.className} ${el.getAttribute('href') ?? ''}`.trim()
  })

const SKIP_LINK = 'a.skip-link #main-content'

async function openPreview(page: Page) {
  await offlineSun(page)
  await serveOpeningCraft(page)
  await page.goto('/?next=1')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'running', {
    timeout: 60_000,
  })
}

test('after the sweep ends on its own, the first Tab is the skip link', async ({ page }) => {
  await openPreview(page)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'done', { timeout: 40_000 })
  await expect(page.locator('[data-opening-hud]')).toHaveCount(0)
  await page.keyboard.press('Tab')
  expect(await focusedStop(page)).toBe(SKIP_LINK)
})

test('a keyboard visitor who uses Skip keeps their place in the stage', async ({ page }) => {
  await openPreview(page)
  await page.getByRole('button', { name: 'Skip opening' }).focus()
  await page.keyboard.press('Enter')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')
  await expect(page.locator('[data-opening-hud]')).toHaveCount(0)
  // The removed button's place is the stage, not the top of the page and not `body`.
  expect(await focusedStop(page)).toMatch(/^section\./)
  await expect(page.locator('[data-orrery-page] [aria-label="Orrery"]')).toBeFocused()
})
