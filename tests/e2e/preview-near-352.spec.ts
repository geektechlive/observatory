/**
 * The close-approach table fits the panel (#352): in the short tab no cell runs past the panel's
 * edge (DIAMETER was cut off at 440 px), and Expand keeps every column.
 */
import { expect, type Page, test } from '@playwright/test'

import { serveNearFeeds } from './nearPayload'
import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const panel = (page: Page) => page.locator('aside[data-destination]')
const body = (page: Page) => panel(page).getByRole('tabpanel')
const table = (page: Page) => body(page).getByRole('table').first()

async function openApproaches(page: Page): Promise<void> {
  await offlineSun(page)
  await serveNearFeeds(page, {})
  await gotoPreview(page, { craft: false, url: '/?next=1#place=near-earth&tab=approaches' })
  await expect(panel(page)).toBeVisible({ timeout: 60_000 })
  await expect(table(page)).toBeVisible({ timeout: 30_000 })
}

/** Cells whose right edge is past the panel body's, and whether the table scrolls sideways. */
const overflow = (page: Page) =>
  table(page).evaluate((t) => {
    const scroller = t.parentElement as HTMLElement
    const edge = scroller.getBoundingClientRect().right
    const cells = [...t.querySelectorAll<HTMLElement>('th, td')].filter(
      (c) => getComputedStyle(c).display !== 'none',
    )
    return {
      past: cells.filter((c) => c.getBoundingClientRect().right > edge + 0.5).length,
      scrolls: scroller.scrollWidth > scroller.clientWidth + 1,
    }
  })

for (const [name, viewport] of [
  ['1440 px', { width: 1440, height: 900 }],
  ['390 px', { width: 390, height: 844 }],
] as const) {
  test.describe(`the close-approach table at ${name}`, () => {
    test.use({ viewport })

    test('fits the panel, so no column is cut off', async ({ page }) => {
      await openApproaches(page)

      const fit = await overflow(page)

      expect(fit).toEqual({ past: 0, scrolls: false })
      await expect(table(page).getByRole('columnheader', { name: /Diameter/ })).toBeVisible()
    })

    test('Expand keeps every column', async ({ page }) => {
      await openApproaches(page)
      const short = await table(page).getByRole('columnheader').count()

      await panel(page).getByRole('button', { name: 'Expand' }).click()

      await expect(panel(page)).toHaveAttribute('data-expanded', '')
      // Hidden columns are out of the accessibility tree: Expand has more headers than the short tab.
      const expanded = await table(page).getByRole('columnheader').count()
      expect(expanded).toBe(6)
      expect(short).toBeLessThan(expanded)
    })
  })
}
