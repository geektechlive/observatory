/**
 * Keyboard order in the `?next=1` preview (#344). Tab from the top of the page (after the skip
 * link) reaches the corner block (Find, Following, Controls, Guide, About) before the scene's label
 * buttons (nine of them are always up, 18 px each), the labels stay reachable, and no stop is a
 * full-viewport element. The corner block comes first in the document, so the order matches the
 * reading order (WCAG 2.4.3 Focus Order, 1.3.2 Meaningful Sequence); a skip link would add a stop
 * and leave the order wrong for everyone who tabs past it, and a positive tabindex is brittle.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

test.use({ viewport: { width: 1440, height: 900 } })

interface Stop {
  name: string
  isLabel: boolean
  area: number
}

/** Where focus is now, in terms the order check needs. */
const activeStop = (page: Page): Promise<Stop> =>
  page.evaluate(() => {
    const el = document.activeElement
    if (!el || el === document.body) return { name: 'body', isLabel: false, area: 0 }
    const r = el.getBoundingClientRect()
    return {
      name: `${el.tagName.toLowerCase()} ${el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 24)}`,
      isLabel: el.closest('[data-orrery-labels]') !== null,
      area: (r.width * r.height) / (window.innerWidth * window.innerHeight),
    }
  })

/** A fresh visitor's Tab walk: from the skip link, the next `count` stops. */
async function tabWalk(page: Page, count: number): Promise<Stop[]> {
  await offlineSun(page)
  await gotoPreview(page, { craft: false })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere', {
    timeout: 60_000,
  })
  // The labels are placed on a drawn frame: wait until there are some to tab to.
  await expect
    .poll(() => page.locator('[data-orrery-labels] button:visible').count(), { timeout: 30_000 })
    .toBeGreaterThan(3)
  await page.locator('.skip-link').focus()
  const seen: Stop[] = []
  for (let i = 0; i < count; i += 1) {
    await page.keyboard.press('Tab')
    seen.push(await activeStop(page))
  }
  return seen
}

test('the corner block comes before any scene label, and the labels are still reachable', async ({
  page,
}) => {
  const seen = await tabWalk(page, 24)
  const names = seen.map((s) => s.name)
  const firstLabel = seen.findIndex((s) => s.isLabel)
  const at = (pattern: RegExp) => names.findIndex((n) => pattern.test(n))

  expect(firstLabel, names.join(' | ')).toBeGreaterThan(-1)
  for (const pattern of [
    /Find/,
    /Following/,
    /^button Controls/,
    /^button Guide/,
    /^button About/,
  ]) {
    const index = at(pattern)
    expect(index, `${String(pattern)} in ${names.join(' | ')}`).toBeGreaterThan(-1)
    expect(index, `${String(pattern)} before the first label`).toBeLessThan(firstLabel)
  }
})

test('no Tab stop is a full-viewport element', async ({ page }) => {
  for (const stop of await tabWalk(page, 40)) expect(stop.area, stop.name).toBeLessThan(0.5)
})
