/**
 * The scene time in the home's address (#382): an old shared orrery link keeps its date. The old
 * `/orrery/#t=…&focus=Mars` is rewritten to the home's `#t=…&place=mars`, arrives at Mars with the
 * clock on that date and paused, a scrub writes the new time in place, and Now removes it.
 */
import { expect, type Page, test } from '@playwright/test'

import { openHome } from './homeOpen'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(90_000)

test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})

const hash = (page: Page) => page.evaluate(() => window.location.hash)
const historyLength = (page: Page) => page.evaluate(() => window.history.length)
const bar = (page: Page) => page.getByRole('group', { name: 'Simulation time' })

test('an old dated link arrives at Mars on that date, paused; a scrub writes t; Now removes it', async ({
  page,
}) => {
  await openHome(page, '/orrery/#t=2012-08-25T00:00:00Z&focus=Mars')

  await expect(page.locator('canvas[data-orrery-webgl]')).toHaveAttribute(
    'data-orrery-focus',
    'Mars',
    { timeout: 30_000 },
  )
  await expect(page.locator('aside[data-destination]')).toBeVisible()
  await expect(bar(page).locator('output')).toContainText('2012-08-25')
  await expect(bar(page).getByRole('button', { name: 'Play' })).toBeVisible()
  await expect(page.locator('[data-clock]')).toContainText('2012')
  await expect.poll(() => hash(page)).toMatch(/^#t=2012-08-25T00:00:00Z&place=mars/)

  const entries = await historyLength(page)
  await bar(page).getByRole('slider').focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => hash(page)).toMatch(/^#t=2012-08-26T00:00:00Z&place=mars/)
  expect(await historyLength(page)).toBe(entries)

  await bar(page).getByRole('button', { name: 'Now', exact: true }).click()
  await expect.poll(() => hash(page)).not.toContain('t=')
  await expect(bar(page).getByRole('button', { name: 'Pause' })).toBeVisible()
  expect(await hash(page)).toMatch(/^#place=mars/)
})

test('Back moves between places only: it never pulls a visitor out of live time', async ({
  page,
}) => {
  await openHome(page, '/#t=2012-08-25&place=mars')
  await expect(bar(page).locator('output')).toContainText('2012-08-25')
  await page.getByRole('button', { name: 'Back out to the solar system' }).click()
  await expect(page.locator('aside[data-destination]')).toHaveCount(0)
  await bar(page).getByRole('button', { name: 'Now', exact: true }).click()
  await expect(bar(page).getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect.poll(() => hash(page)).not.toContain('t=')

  await page.goBack()
  await expect(page.locator('aside[data-destination]')).toBeVisible()
  await expect(bar(page).getByRole('button', { name: 'Pause' })).toBeVisible()
  await expect(bar(page).locator('output')).not.toContainText('2012-08-25')
  await expect.poll(() => hash(page)).toMatch(/^#place=mars/)
  expect(await hash(page)).not.toContain('t=')
})

test('a hand-typed change of t moves the clock', async ({ page }) => {
  await openHome(page, '/#t=2012-08-25&place=mars')
  await expect(bar(page).locator('output')).toContainText('2012-08-25')
  await page.evaluate(() => {
    window.location.hash = '#t=2020-01-02T03:04:05Z&place=mars'
  })
  await expect(bar(page).locator('output')).toContainText('2020-01-02')
  await expect(bar(page).getByRole('button', { name: 'Play' })).toBeVisible()
})
