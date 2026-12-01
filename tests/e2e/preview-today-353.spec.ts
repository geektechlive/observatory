/**
 * The Today hub's list shows that it scrolls (#353): a list longer than its panel is cut mid-row,
 * so the panel fades the edge that has more beyond it, the way the tab row does (`tabFade.ts`).
 * The cue is a vertical mask on the scrolling element, set from its scroll position, so it is gone
 * where there is nothing more and needs no opaque background behind it.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'
import { serveTodayFeeds } from './todayPayload'

test.setTimeout(120_000)

const hub = (page: Page) => page.locator('[data-today-hub]')
const panel = (page: Page) => hub(page).locator('[data-destination-panel]')

test.describe('the hub list on a desktop (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('fades the foot while there is more to scroll to, the head once scrolled, and neither at the end', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveTodayFeeds(page)
    await gotoPreview(page, { craft: false, url: '/?next=1' })
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    await expect(hub(page).locator('ol li button').first()).toBeVisible({ timeout: 30_000 })
    // The hub's list is cut by the panel (609 px in 453 in the review).
    expect(await panel(page).evaluate((el) => el.scrollHeight > el.clientHeight + 1)).toBe(true)

    // At the top: more below only.
    await expect(panel(page)).toHaveAttribute('data-fade', 'end')
    expect(await panel(page).evaluate((el) => getComputedStyle(el).maskImage)).not.toBe('none')

    // Part way: more on both sides.
    await panel(page).evaluate((el) => {
      el.scrollTop = 20
    })
    await expect(panel(page)).toHaveAttribute('data-fade', 'both')

    // At the end: more above only, and the foot is clear.
    await panel(page).evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await expect(panel(page)).toHaveAttribute('data-fade', 'start')
  })
})

test.describe('the hub list on a tall desktop window (1440 x 1600)', () => {
  test.use({ viewport: { width: 1440, height: 1600 } })

  test('a list that fits has no fade', async ({ page }) => {
    await offlineSun(page)
    await serveTodayFeeds(page)
    await gotoPreview(page, { craft: false, url: '/?next=1' })
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    await expect(hub(page).locator('ol li button').first()).toBeVisible({ timeout: 30_000 })

    expect(await panel(page).evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
    await expect(panel(page)).not.toHaveAttribute('data-fade', /.+/)
    expect(await panel(page).evaluate((el) => getComputedStyle(el).maskImage)).toBe('none')
  })
})
