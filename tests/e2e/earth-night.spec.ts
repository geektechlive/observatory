/**
 * The night side on the orrery's Earth (#296, ADR 0040 option B's condition), behind `?next=1`.
 * City lights and the terminator are pixels, proved by real-GPU frames; this pins what a page
 * does: the preview fetches the 2048 night map once and says so on the canvas, the classic
 * orrery and `/` fetch none, and the preview's Earth card credits the map.
 */
import { expect, type Page, test } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const watchTextures = (page: Page): string[] => {
  const seen: string[] = []
  page.on('request', (req) => {
    const m = /\/textures\/[^?]*\.webp/.exec(req.url())
    if (m) seen.push(m[0])
  })
  return seen
}

test.use({ viewport: { width: 1440, height: 900 } })

test('the preview fetches the 2048 night map once at Earth, never a 4096 map, and credits it', async ({
  page,
}) => {
  const textures = watchTextures(page)
  await offlineSun(page)
  await serveEarthFeeds(page)
  await gotoPreview(page, { url: '/?next=1' })
  // At home no Earth map is wanted yet (Earth is a dot).
  await page.evaluate(() => {
    window.location.hash = '#place=earth&tab=now'
  })
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', { timeout: 60_000 })
  await expect(canvas(page)).toHaveAttribute('data-orrery-night', 'on', { timeout: 60_000 })
  expect(textures.filter((t) => t.includes('night-2048'))).toHaveLength(1)
  expect(textures.some((t) => t.includes('4096'))).toBe(false)
  const panel = page.locator('aside[data-destination]')
  await expect(panel).toContainText('NASA Visible Earth')
  await expect(panel).toContainText('NASA Earth Observatory, served by NASA GIBS')
})

test('the classic orrery on Earth fetches no night map and draws none', async ({ page }) => {
  const textures = watchTextures(page)
  await offlineSun(page)
  await serveEarthFeeds(page)
  await page.goto('/orrery/#focus=Earth')
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', { timeout: 60_000 })
  await expect(canvas(page)).toHaveAttribute('data-orrery-skins', /Earth/, { timeout: 60_000 })
  await expect(canvas(page)).not.toHaveAttribute('data-orrery-night', /.*/)
  expect(textures.some((t) => t.includes('night'))).toBe(false)
  expect(textures.some((t) => t.includes('4096'))).toBe(false)
})

test("/ without the flag asks for the classic globe's own 2048 pair and nothing new", async ({
  page,
}) => {
  const textures = watchTextures(page)
  await offlineSun(page)
  await serveEarthFeeds(page)
  await page.goto('/')
  await expect(page.locator('[data-preview-home]')).toHaveCount(0)
  await page.waitForTimeout(3_000)
  // The globe preloads and draws this pair at 07c0ddd too (bundle-and-loading.md); the night
  // side on the orrery's Earth adds no request here, and the orrery canvas is not even drawn.
  expect(textures.sort()).toEqual(['/textures/day-2048.webp', '/textures/night-2048.webp'])
  await expect(canvas(page)).toHaveCount(0)
})
