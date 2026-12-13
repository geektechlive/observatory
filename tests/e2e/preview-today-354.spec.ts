/**
 * A raised Today sheet on a phone has no band holding only Expand (#354): the control sits in the
 * handle's row, so the tabs start right under the handle.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'
import { serveTodayFeeds, settledSheet } from './todayPayload'

test.setTimeout(120_000)

const hub = (page: Page) => page.locator('[data-today-hub]')

test.describe('a raised Today sheet on a phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('Expand sits in the handle row, so the tabs start right under the handle', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveTodayFeeds(page)
    await gotoPreview(page, { craft: false, url: '/?next=1' })
    const handle = page.getByRole('button', { name: /^Today/ })
    await expect(handle).toBeVisible({ timeout: 60_000 })
    await handle.click()
    await expect(hub(page)).toBeVisible()
    await settledSheet(page)

    const grab = await handle.boundingBox()
    const expand = await hub(page).getByRole('button', { name: 'Expand' }).boundingBox()
    const firstTab = await hub(page).getByRole('tab').first().boundingBox()
    expect(grab && expand && firstTab).toBeTruthy()
    if (!grab || !expand || !firstTab) return

    // Expand is drawn inside the handle's row, and is still a 44 px target.
    expect(expand.y).toBeGreaterThanOrEqual(grab.y - 0.5)
    expect(expand.y + expand.height).toBeLessThanOrEqual(grab.y + grab.height + 0.5)
    expect(expand.height).toBeGreaterThanOrEqual(43.5)
    // No band between the handle and the tab row.
    expect(firstTab.y - (grab.y + grab.height)).toBeLessThanOrEqual(8)
  })
})

for (const height of [500, 340]) {
  test.describe(`a raised Today sheet on a short phone, with a list that scrolls (390 x ${String(height)})`, () => {
    test.use({ viewport: { width: 390, height }, hasTouch: true, isMobile: true })

    test('Expand is painted (not masked away by the scroll fade) and opens Expand', async ({
      page,
    }) => {
      await offlineSun(page)
      await serveTodayFeeds(page)
      await gotoPreview(page, { craft: false, url: '/?next=1' })
      const handle = page.getByRole('button', { name: /^Today/ })
      await expect(handle).toBeVisible({ timeout: 60_000 })
      await handle.click()
      await expect(hub(page)).toBeVisible()
      await expect(hub(page).locator('ol li button').first()).toBeVisible({ timeout: 30_000 })
      // The list overflows, so a fade is on (on the panel, never on the hub that holds Expand).
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document.querySelectorAll('[data-today-hub][data-fade], [data-today-hub] [data-fade]')
                .length,
          ),
        )
        .toBeGreaterThan(0)

      // A mask on the hub would clip the control that is drawn in the handle's row above its box.
      await expect(hub(page)).not.toHaveAttribute('data-fade', /.+/)
      expect(await hub(page).evaluate((el) => getComputedStyle(el).maskImage)).toBe('none')

      const expand = hub(page).getByRole('button', { name: 'Expand' })
      const box = await expand.boundingBox()
      expect(box).not.toBeNull()
      if (!box) return
      // The element at the control's centre is the control itself: it is painted and hit.
      const hit = await page.evaluate(
        ([x, y]) => {
          const el = document.elementFromPoint(x ?? 0, y ?? 0)
          return el?.closest('button')?.textContent ?? ''
        },
        [box.x + box.width / 2, box.y + box.height / 2],
      )
      expect(hit).toBe('Expand')
      // No ancestor masks it: the mask-bearing element's box contains the control.
      const clipped = await expand.evaluate((el) => {
        const r = el.getBoundingClientRect()
        for (let n = el.parentElement; n; n = n.parentElement) {
          if (getComputedStyle(n).maskImage === 'none') continue
          const b = n.getBoundingClientRect()
          if (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5) return true
        }
        return false
      })
      expect(clipped).toBe(false)

      await expand.click()
      await expect(hub(page)).toHaveAttribute('data-expanded', '')
    })
  })
}
