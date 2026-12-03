import { expect, test } from '@playwright/test'

import { offlineSun } from './swpc'

test.describe('Landing page', () => {
  test.beforeEach(async ({ page }) => {
    await offlineSun(page)
  })

  test('loads and has correct title', async ({ page }) => {
    await page.goto('/')
    // The search terms (#181), and the home's own title since the flip (#292).
    await expect(page).toHaveTitle(/^Observatory: live 3D orrery/)
  })

  test('main content area is present', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('main')).toBeVisible()
  })

  test('the page has one h1, the name, read by screen readers', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Observatory')
  })

  test('skip link is in the DOM', async ({ page }) => {
    await page.goto('/')
    const skipLink = page.locator('a.skip-link, a[href="#main-content"]')
    await expect(skipLink).toHaveCount(1)
  })

  test('the skip link keeps its anchor in the address instead of rewriting it away', async ({
    page,
  }) => {
    await page.goto('/')
    await page.evaluate(() => {
      window.location.hash = '#main-content'
    })
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => window.location.hash)).toBe('#main-content')
  })

  test('About opens from the corner and closes on Escape', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: /about/i }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('cosmo-tui').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
  })
})
