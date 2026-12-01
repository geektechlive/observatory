/**
 * The phone's collapsed corner row (#357, #364): while a sheet is raised the corner block is one
 * row, the wordmark, the LIVE light, Following and About. On the narrowest phones the four must
 * not run into each other, the wordmark must be whole, and LIVE must still be readable, even with
 * its longest word (Degraded). Pause motion (#294) floats under About, outside the row.
 */
import { expect, type Page, test } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const panel = (page: Page) => page.locator('aside[data-destination]')

interface Box {
  x: number
  y: number
  width: number
  height: number
}

interface Row {
  mark: Box
  markClipped: boolean
  live: Box
  liveWord: Box
  liveWordClipped: boolean
  liveText: string
  follow: Box
  about: Box
  motion: Box | null
}

/** Measures the row with LIVE set to its longest word, in one synchronous turn so nothing re-renders. */
function measureRow(page: Page): Promise<Row> {
  return page.evaluate(() => {
    const chrome = document.querySelector('[data-chrome]')
    if (!chrome) throw new Error('no corner block')
    const rect = (el: Element): Box => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }
    const find = (selector: string) => {
      const el = chrome.querySelector(selector)
      if (!el) throw new Error(`missing ${selector}`)
      return el
    }
    const live = find('[data-live-light]')
    const word = live.querySelector('span:not([aria-hidden])')
    if (!word) throw new Error('no LIVE word')
    word.textContent = 'Degraded'
    const mark = find('p[data-label-obstacle]')
    const button = (name: RegExp) => {
      const el = Array.from(chrome.querySelectorAll('button')).find((b) =>
        name.test(b.textContent ?? ''),
      )
      if (!el) throw new Error(`missing button ${String(name)}`)
      return el
    }
    const motion = chrome.querySelector('[data-motion-toggle]')
    return {
      mark: rect(mark),
      markClipped: mark.scrollWidth > mark.clientWidth,
      live: rect(live),
      liveWord: rect(word),
      liveWordClipped: live.scrollWidth > live.clientWidth,
      liveText: (live.textContent ?? '').trim(),
      follow: rect(button(/Following/)),
      about: rect(button(/^About$/)),
      motion: motion ? rect(motion) : null,
    }
  })
}

const right = (b: Box) => b.x + b.width

/** Up to this width the collapsed row shows LIVE's light alone (chrome.module.css). */
const NO_WORD_BELOW = 374

for (const width of [320, 360, 375, 390]) {
  test.describe(`the collapsed row at ${String(width)} px (#364)`, () => {
    test.use({ viewport: { width, height: 568 }, hasTouch: true, isMobile: true })

    test('the wordmark, LIVE, Following and About do not overlap, and LIVE is readable', async ({
      page,
    }) => {
      await offlineSun(page)
      await serveEarthFeeds(page)
      await gotoPreview(page, { url: '/?next=1#place=earth' })
      await expect(panel(page)).toBeVisible({ timeout: 60_000 })
      await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', {
        timeout: 60_000,
      })
      await expect(page.locator('[data-chrome]')).toHaveAttribute('data-sheet', '')

      const row = await measureRow(page)

      // The wordmark is whole: wider than a letter-by-letter clip, and not cut by its column.
      expect(row.markClipped).toBe(false)
      expect(row.mark.width).toBeGreaterThan(80)
      // Left to right, each clear of the next.
      expect(right(row.mark)).toBeLessThanOrEqual(row.live.x + 0.5)
      expect(right(row.live)).toBeLessThanOrEqual(row.follow.x + 0.5)
      expect(right(row.follow)).toBeLessThanOrEqual(row.about.x + 0.5)
      expect(right(row.about)).toBeLessThanOrEqual(width + 0.5)
      expect(row.liveWordClipped).toBe(false)
      if (width <= NO_WORD_BELOW) {
        // Only the light shows; the word stays for a screen reader (the status region's text).
        expect(row.liveWord.width).toBeLessThanOrEqual(1.5)
        expect(row.live.width).toBeGreaterThanOrEqual(8)
        expect(row.liveText).toBe('Degraded')
      } else {
        // LIVE shows its word, inside its own box.
        expect(row.liveWord.width).toBeGreaterThan(20)
        expect(row.liveWord.x).toBeGreaterThanOrEqual(row.live.x - 0.5)
        expect(right(row.liveWord)).toBeLessThanOrEqual(right(row.live) + 0.5)
      }
      // Pause motion is not in the row: it floats under About.
      if (row.motion)
        expect(row.motion.y).toBeGreaterThanOrEqual(row.about.y + row.about.height - 0.5)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
    })
  })
}
