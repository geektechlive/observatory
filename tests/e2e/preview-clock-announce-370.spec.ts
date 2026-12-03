/**
 * The preview's corner clock ticks every second and is essential (WCAG 2.2.2, ADR 0040's
 * 2026-12-02 addendum, #370). On the real page it must sit under no live region, so a screen reader
 * does not read it each second, and it keeps its one stable name.
 */
import { expect, test } from '@playwright/test'

import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

test('the corner clock is not in a live region and keeps its name while it ticks', async ({
  page,
}) => {
  // Reduced motion skips the opening sweep, so the spec never races its Skip button.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await offlineSun(page)
  await gotoPreview(page, { craft: false })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere', {
    timeout: 60_000,
  })
  const clock = page.getByRole('group', { name: 'Scene date and time, UTC' })
  await expect(clock).toHaveCount(1)
  const announced = await clock.evaluate(
    (el) =>
      el.closest(
        '[aria-live]:not([aria-live="off"]),[role="status"],[role="alert"],[role="log"],[role="timer"],[role="marquee"]',
      ) !== null,
  )
  expect(announced).toBe(false)
  const before = await clock.textContent()
  await expect.poll(() => clock.textContent(), { timeout: 5_000 }).not.toBe(before)
  await expect(page.getByRole('group', { name: 'Scene date and time, UTC' })).toHaveCount(1)
})
