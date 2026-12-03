/**
 * The Controls sheet on a phone at the home (#165, #208; rebuilt for #383 after the flip deleted
 * the classic spec), and the stage on tall screens (#201, `orrery-tall-screens`). The sheet sits
 * on the stage under the corner block, so its own toggle (it reads "Close controls" while the
 * sheet is open) can always close it, and no two corner controls overlap with it open or shut.
 *
 * Gone with the classic page: "the open sheet stays inside the stage and above the dial bar".
 * The dial was deleted in the flip (`orbital-dial.test.tsx` is in the removal commit's list) and
 * the sheet's fit is `chrome.spec.ts`'s "Controls opens the sheet".
 */
import { expect, type Page, test } from '@playwright/test'

import { openHome } from './homeOpen'
import { offlineSun } from './swpc'

test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})

/** The corner's boxes, as laid out: buttons, Find and the scale badge. */
async function cornerItems(page: Page) {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        '[data-chrome] button, [data-chrome-find], [data-orrery-badge]',
      ),
    ]
      .map((el) => {
        const r = el.getBoundingClientRect()
        return {
          name: el.textContent.trim().slice(0, 24),
          l: r.left,
          r: r.right,
          t: r.top,
          b: r.bottom,
        }
      })
      .filter((b) => b.r > b.l && b.b > b.t),
  )
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 375, height: 667 },
]) {
  test.describe(`controls sheet at ${String(viewport.width)}×${String(viewport.height)} (#165)`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })

    test('the open sheet leaves its Close controls toggle visible and usable', async ({ page }) => {
      await openHome(page, '/', { controls: false })
      await page.getByRole('button', { name: 'Controls', exact: true }).click()
      const rail = page.getByRole('region', { name: 'Orrery controls' })
      await expect(rail).toBeVisible()
      const close = page.getByRole('button', { name: 'Close controls' })
      await expect(close).toBeVisible()
      // Nothing sits on top of the toggle: the topmost element at its centre is the toggle.
      const onTop = await close.evaluate((btn) => {
        const r = btn.getBoundingClientRect()
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return hit !== null && (hit === btn || btn.contains(hit))
      })
      expect(onTop).toBe(true)
      await close.click()
      await expect(rail).toBeHidden()
    })

    for (const sheet of ['closed', 'open'] as const) {
      test(`no two corner controls overlap with the sheet ${sheet} (#208)`, async ({ page }) => {
        await openHome(page, '/', { controls: false })
        if (sheet === 'open') {
          await page.getByRole('button', { name: 'Controls', exact: true }).click()
          await expect(page.getByRole('region', { name: 'Orrery controls' })).toBeVisible()
        }
        const items = await cornerItems(page)
        const names = items.map((i) => i.name)
        expect(names).toContain(sheet === 'open' ? 'Close controls' : 'Controls')
        // The corner's Guide button steps aside while the sheet is open, and is back when it
        // closes; the check above would pass trivially without this.
        if (sheet === 'open') expect(names).not.toContain('Guide')
        else expect(names).toContain('Guide')
        const overlaps: string[] = []
        for (const [i, a] of items.entries()) {
          for (const b of items.slice(i + 1)) {
            if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b)
              overlaps.push(`${a.name} × ${b.name}`)
          }
        }
        expect(overlaps).toEqual([])
      })
    }
  })
}

// The stage's height follows the viewport at any size (#201): it once stopped at 1200 px, leaving
// a 3840 x 2160 screen half empty.
for (const size of [
  { width: 2560, height: 1440 },
  { width: 3840, height: 2160 },
]) {
  test.describe(`${String(size.width)} x ${String(size.height)}`, () => {
    test.use({ viewport: size })

    test('the stage fills the screen, with no overflow', async ({ page }) => {
      await openHome(page, '/', { controls: false })
      const stage = page.getByRole('region', { name: 'Orrery', exact: true })
      await expect(stage).toBeVisible()
      const box = await stage.boundingBox()
      const credits = await page.locator('[data-credits]').boundingBox()
      expect(box).toBeTruthy()
      expect(Math.round(box?.width ?? 0)).toBe(size.width)
      // The footer's strip takes the foot of the viewport (chrome.spec.ts).
      expect(Math.round((box?.height ?? 0) + (credits?.height ?? 0))).toBe(size.height)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })
  })
}
