/**
 * The renderer says when a flight has landed (#349): `data-orrery-landed` is the focus key once the
 * camera has arrived, and absent while it flies. The destination panel opens on it. A cut (reduced
 * motion) and a drag that cancels the flight land at once.
 */
import { expect, type Page, test } from '@playwright/test'

import { MOON_KEY } from '../../src/next/destination/placeKeys'
import { serveEarthFeeds } from './earthPayload'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

test.use({ viewport: { width: 1440, height: 900 } })

const landed = (page: Page) => orreryCanvas(page).getAttribute('data-orrery-landed')

async function openHome(page: Page) {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await gotoPreview(page)
}

async function pickEarth(page: Page) {
  await page.evaluate(() => {
    window.location.hash = '#place=earth'
  })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', {
    timeout: 60_000,
  })
}

test('the flight to Earth has no landed key until it arrives, then it is Earth', async ({
  page,
}) => {
  await openHome(page)
  await pickEarth(page)

  // The ship's flight is seconds long: the key is not there at the pick.
  expect(await landed(page)).toBeNull()
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
    timeout: 60_000,
  })
})

test('a drag mid-flight cancels it and lands where the camera is', async ({ page }) => {
  await openHome(page)
  await pickEarth(page)
  expect(await landed(page)).toBeNull()

  await page.mouse.move(700, 450)
  await page.mouse.down()
  await page.mouse.move(760, 470, { steps: 4 })
  await page.mouse.up()

  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
    timeout: 10_000,
  })
})

test('picking another place takes the key away, and it comes back as that place', async ({
  page,
}) => {
  await openHome(page)
  await pickEarth(page)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
    timeout: 60_000,
  })

  await page.evaluate(() => {
    window.location.hash = '#place=sun'
  })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Sun', {
    timeout: 60_000,
  })
  expect(await landed(page)).not.toBe('Earth')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Sun', {
    timeout: 60_000,
  })
})

test('a refit (a resize) after landing does not touch the mark, not even remove and add', async ({
  page,
}) => {
  // The Moon is a frame (a preset), so a resize refits it: the case that deleted and re-set it.
  await offlineSun(page)
  await serveNearFeeds(page)
  await gotoPreview(page, { craft: false, url: '/?next=1#place=moon' })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', MOON_KEY, {
    timeout: 60_000,
  })
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas[data-orrery-webgl]')
    const log: string[] = []
    ;(window as unknown as { landedLog: string[] }).landedLog = log
    new MutationObserver((records) => {
      for (const r of records) log.push(String(r.oldValue))
    }).observe(canvas as Element, {
      attributes: true,
      attributeFilter: ['data-orrery-landed'],
      attributeOldValue: true,
    })
  })

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(1000)

  expect(
    await page.evaluate(() => (window as unknown as { landedLog: string[] }).landedLog),
  ).toEqual([])
})

test('a resize mid-flight does not land the pick early, and it still lands as itself', async ({
  page,
}) => {
  await openHome(page)
  await pickEarth(page)
  expect(await landed(page)).toBeNull()

  await page.setViewportSize({ width: 1280, height: 800 })

  expect(await landed(page)).toBeNull()
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
    timeout: 60_000,
  })
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })

  test('the key is set at once, with no flight', async ({ page }) => {
    await openHome(page)
    await pickEarth(page)

    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-landed', 'Earth', {
      timeout: 5_000,
    })
  })
})
