import { expect, test } from '@playwright/test'

import { offlineSun } from './swpc'

test.describe('Mobile layout (390 x 844)', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('page has no horizontal overflow', async ({ page }) => {
    await offlineSun(page)
    await page.goto('/')
    const overflowing = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    )
    expect(overflowing).toBe(false)
  })

  test('the corner chrome is reachable without scrolling', async ({ page }) => {
    await offlineSun(page)
    await page.goto('/')
    await expect(page.getByRole('button', { name: /about/i })).toBeInViewport()
    await expect(page.getByRole('button', { name: 'Controls', exact: true })).toBeInViewport()
  })
})
