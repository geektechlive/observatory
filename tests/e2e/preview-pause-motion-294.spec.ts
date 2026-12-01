/**
 * Pause motion (#294, WCAG 2.2.2 Pause, Stop, Hide), behind `?next=1`: a visible, labelled switch
 * for the camera drift and the news pulse. Pressing it stops both and holds them until the visitor
 * resumes (an arrival or the idle stop does not free it); its state is announced with
 * `aria-pressed` and kept in this browser. Under reduced motion there is no motion and no control.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'
import { serveTodayFeeds } from './todayPayload'

test.setTimeout(120_000)

const toggle = (page: Page) => page.getByRole('button', { name: 'Pause motion' })

async function open(page: Page): Promise<void> {
  await offlineSun(page)
  await serveTodayFeeds(page)
  await gotoPreview(page, { craft: false })
}

/** The camera's offset and target, from `data-orrery-camera`. */
const camera = (page: Page) => orreryCanvas(page).getAttribute('data-orrery-camera')

for (const size of [
  { name: '1440 px', width: 1440, height: 900 },
  { name: '390 px', width: 390, height: 844 },
]) {
  test.describe(`at ${size.name}`, () => {
    test.use({ viewport: { width: size.width, height: size.height } })

    test('pressing it stops the drift and the news pulse, and resuming starts them again', async ({
      page,
    }) => {
      await open(page)
      await expect(toggle(page)).toBeVisible()
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drifting', 'true', {
        timeout: 30_000,
      })
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', /Earth/, {
        timeout: 30_000,
      })

      await toggle(page).click()
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-motion-paused', 'true')
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drifting', 'false', {
        timeout: 10_000,
      })
      // The news ring is frozen, not removed: the place still reports its news, and no frame is
      // kept going for it.
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', /Earth/)
      // The camera holds still, and the loop stops (the 1x clock's once-a-second wake aside).
      const held = await camera(page)
      await page.waitForTimeout(1500)
      expect(await camera(page)).toBe(held)
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false')
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', /Earth/)

      // Resuming runs both again, though the press on the button also held the drift as input.
      await toggle(page).click()
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false')
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drifting', 'true', {
        timeout: 10_000,
      })
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', /Earth/, {
        timeout: 10_000,
      })
      await expect.poll(() => camera(page)).not.toBe(held)
    })

    test('a pause survives picking a place: the arrival does not drift, and the control stays pressed', async ({
      page,
    }) => {
      await open(page)
      await toggle(page).click()
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-motion-paused', 'true')
      await page.evaluate(() => {
        window.location.hash = '#place=earth'
      })
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', {
        timeout: 60_000,
      })
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
        timeout: 60_000,
      })
      // An arrival frees an input hold; it must not free the visitor's pause.
      await page.waitForTimeout(1000)
      // The camera's offset from its target (the target follows the body as the clock runs).
      const offset = async () => (await camera(page))?.split(',').slice(0, 3).join(',')
      const landed = await offset()
      await page.waitForTimeout(1500)
      expect(await offset()).toBe(landed)
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drifting', 'false')
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-motion-paused', 'true')
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
      // Resuming at the stop starts the arrival drift.
      await toggle(page).click()
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drifting', 'true', {
        timeout: 10_000,
      })
    })

    test('works from the keyboard, and holds across a reload', async ({ page }) => {
      await open(page)
      await toggle(page).focus()
      await page.keyboard.press('Space')
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drifting', 'false', {
        timeout: 10_000,
      })

      await page.reload()
      await expect(orreryCanvas(page)).toHaveAttribute(
        'data-orrery-sweep',
        /^(running|skipped|done)$/,
        { timeout: 60_000 },
      )
      await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true', { timeout: 60_000 })
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-motion-paused', 'true')
    })
  })
}

test.describe('reduced motion', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('has nothing to pause, so the control is not drawn', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-drift', 'off')
    await expect(toggle(page)).toHaveCount(0)
  })
})
