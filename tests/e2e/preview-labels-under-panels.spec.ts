/**
 * Scene labels do not show through the panels (#343): the panel stays at the spec's 78 percent
 * black, and a label whose box would sit under it is hidden instead (owner, 2026-11-30). Checked on
 * the Today hub at home and on a destination panel, at 1440.
 */
import { expect, type Locator, type Page, test } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

test.use({ viewport: { width: 1440, height: 900 } })

const LABELS = '[data-orrery-labels] > :is(button, span):not([hidden])'

interface Box {
  x: number
  y: number
  width: number
  height: number
}

const intersects = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** The names of the drawn labels, with text, whose box meets the panel's. */
async function labelsUnder(page: Page, panel: Locator): Promise<string[]> {
  const box = await panel.boundingBox()
  if (!box) throw new Error('no panel box')
  const under: string[] = []
  for (const label of await page.locator(LABELS).all()) {
    const text = ((await label.textContent()) ?? '').trim()
    const at = await label.boundingBox()
    // The DSN rings are empty and aria-hidden: not labels.
    if (!text || !at || at.width === 0) continue
    if (intersects(at, box)) under.push(text)
  }
  return under
}

test('no scene label sits under the Today hub at home', async ({ page }) => {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await gotoPreview(page)
  const hub = page.locator('[data-today-hub]')
  await expect(hub).toBeVisible({ timeout: 60_000 })
  await expect(page.locator(LABELS).first()).toBeVisible({ timeout: 60_000 })

  // The labels are laid out each drawn frame; read after a few have gone by.
  await page.waitForTimeout(1500)

  expect(await labelsUnder(page, hub)).toEqual([])
})

test('expanding the hub with the camera still lays the labels out again', async ({ page }) => {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await gotoPreview(page)
  const hub = page.locator('[data-today-hub]')
  await expect(hub).toBeVisible({ timeout: 60_000 })
  // Any key holds the drift: from here nothing moves, so no frame is drawn for the hub's sake.
  await page.keyboard.press('Shift')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
    timeout: 30_000,
  })

  await hub.getByRole('button', { name: 'Expand' }).click()
  await expect(hub).toHaveAttribute('data-expanded', '')
  // The hub's own 200 ms rise and the width it grows to have both finished.
  await page.waitForTimeout(1200)

  expect(await labelsUnder(page, hub)).toEqual([])
})

/** How far the hub is pushed down in the offset case: the Pause motion button's 36 px (#294). */
const HUB_OFFSET_PX = 36

for (const expandFirst of [false, true]) {
  test(`a hub that sits lower than usual from the first paint has no label under it, ${expandFirst ? 'expanded' : 'at home'} (#369)`, async ({
    page,
  }) => {
    // The hub is lower from the start, as it was with the Pause motion button under the clock.
    await page.addInitScript((offset) => {
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style')
        style.textContent = `[data-today-hub][data-placement='stage'] { margin-top: ${String(offset)}px !important; }`
        document.head.append(style)
      })
    }, HUB_OFFSET_PX)
    await offlineSun(page)
    await serveEarthFeeds(page)
    await gotoPreview(page)
    const hub = page.locator('[data-today-hub]')
    await expect(hub).toBeVisible({ timeout: 60_000 })
    // Any key holds the drift: from here nothing moves, so no frame is drawn for the hub's sake.
    await page.keyboard.press('Shift')
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
      timeout: 30_000,
    })
    if (expandFirst) {
      await hub.getByRole('button', { name: 'Expand' }).click()
      await expect(hub).toHaveAttribute('data-expanded', '')
    }
    await page.waitForTimeout(1200)

    expect(await labelsUnder(page, hub)).toEqual([])
  })
}

test('the classic /orrery/ has neither panel, so its labels lay out as before', async ({
  page,
}) => {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await page.goto('/orrery/')

  await expect(page.locator(LABELS).first()).toBeVisible({ timeout: 60_000 })
  await expect(page.locator('[data-today-hub], aside[data-destination]')).toHaveCount(0)
})

test('no scene label sits under a destination panel', async ({ page }) => {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await gotoPreview(page, { url: '/?next=1#place=earth' })
  const panel = page.locator('aside[data-destination]')
  await expect(panel).toBeVisible({ timeout: 60_000 })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
    timeout: 60_000,
  })
  await page.waitForTimeout(1500)

  expect(await labelsUnder(page, panel)).toEqual([])
})
