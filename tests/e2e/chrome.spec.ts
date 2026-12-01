/**
 * The redesign's chrome (#288, ADR 0040), behind the `?next=1` preview: the stage fills the
 * viewport with the classic page's frame gone, the corners carry the wordmark, Find, Following, the
 * clock and the LIVE light, the Controls button opens the existing rail as a panel, About lists
 * every source and the footer carries the credits. The classic pages keep their frame.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'
import { serveTodayFeeds } from './todayPayload'

test.setTimeout(120_000)

const chrome = (page: Page) => page.locator('[data-chrome]')
const stage = (page: Page) => page.getByRole('region', { name: 'Orrery', exact: true })
const panel = (page: Page) => page.locator('aside[data-destination]')
const hash = (page: Page) => page.evaluate(() => window.location.hash)

async function open(page: Page, url = '/?next=1'): Promise<void> {
  await offlineSun(page)
  await serveTodayFeeds(page)
  await gotoPreview(page, { craft: false, url })
}

test.describe('at 1440 px', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the stage fills the viewport, with the classic frame gone round it', async ({ page }) => {
    await open(page)
    const box = await stage(page).boundingBox()
    const credits = await page.locator('[data-credits]').boundingBox()
    expect(box).not.toBeNull()
    expect(credits).not.toBeNull()
    // The full width, from the top; the footer's strip takes the foot of the viewport.
    expect(Math.round(box?.x ?? -1)).toBe(0)
    expect(Math.round(box?.y ?? -1)).toBe(0)
    expect(Math.round(box?.width ?? 0)).toBe(1440)
    expect(Math.round((box?.height ?? 0) + (credits?.height ?? 0))).toBe(900)
    // No border or rounded corners on the stage, no header sentence or source line, no page scroll.
    await expect(stage(page)).toHaveCSS('border-top-width', '0px')
    await expect(stage(page)).toHaveCSS('border-top-left-radius', '0px')
    await expect(page.getByText('Solar system in 3D')).toBeHidden()
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
      900,
    )
  })

  test('the corners carry the wordmark, the clock and the LIVE light, and Find, Following, Controls, Guide and About', async ({
    page,
  }) => {
    await open(page)
    const c = chrome(page)
    await expect(c.getByText('Observatory', { exact: true })).toBeVisible()
    await expect(c.locator('[data-clock]')).toContainText(/\d{1,2} [A-Z]{3} \d{4}/)
    await expect(c.locator('[data-clock]')).toContainText(/\d{2}:\d{2}:\d{2} UTC/)
    await expect(c.locator('[data-clock]')).toContainText('Real time')
    await expect(c.locator('[data-live-light]')).toHaveAttribute(
      'data-status',
      /^(syncing|live|degraded)$/,
    )
    for (const name of ['Following', 'Controls', 'Guide', 'About']) {
      await expect(c.getByRole('button', { name: new RegExp(name) })).toBeVisible()
    }
    await expect(c.getByRole('combobox', { name: 'Find a body' })).toBeVisible()
    // The wordmark is not a second h1: the page has one.
    await expect(page.locator('h1')).toHaveCount(1)
  })

  test('Find is the orrery’s own search, and there is only one of it', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('combobox', { name: 'Find a body' })).toHaveCount(1)
    await page.getByRole('button', { name: 'Controls' }).click()
    await expect(page.getByRole('combobox', { name: 'Find a body' })).toHaveCount(1)
    await page.getByRole('button', { name: 'Close controls' }).click()
    const find = page.getByRole('combobox', { name: 'Find a body' })
    await find.fill('Mars')
    await page.getByRole('option', { name: 'Mars' }).click()
    await expect(panel(page)).toBeVisible()
    await expect.poll(() => hash(page)).toContain('place=mars')
  })

  test('Controls opens the existing rail as a panel, with every control reachable', async ({
    page,
  }) => {
    await open(page)
    const rail = page.getByRole('region', { name: 'Orrery controls' })
    await expect(rail).toBeHidden()
    await page.getByRole('button', { name: 'Controls' }).click()
    await expect(rail).toBeVisible()
    // The presets, the scale, the layer groups and the time controls (the time bar is still there).
    for (const name of ['Sun', 'Inner', 'Outer', 'Heliosphere', 'Earth–Moon', 'Earth orbit']) {
      await expect(rail.getByRole('button', { name, exact: true })).toBeVisible()
    }
    await expect(rail.getByRole('button', { name: 'Big bodies' })).toBeVisible()
    await expect(rail.getByRole('button', { name: /Solar system/ })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
    // Find and Guide are in the corner, not repeated in the rail.
    await expect(rail.getByRole('combobox')).toHaveCount(0)
    await expect(rail.getByRole('heading', { name: 'Learn' })).toHaveCount(0)
    // A preset works from the panel, and the panel steps aside to show the new view, as the phone's
    // sheet does (`onPreset` closes it).
    await rail.getByRole('button', { name: 'Outer', exact: true }).click()
    await expect(rail).toBeHidden()
    // Focus was on the preset button, which is now hidden: it goes back to Controls, not the page.
    await expect(page.getByRole('button', { name: 'Controls' })).toBeFocused()
    await page.getByRole('button', { name: 'Controls' }).click()
    await expect(rail.getByRole('button', { name: 'Outer', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.getByRole('button', { name: 'Close controls' }).click()
    await expect(rail).toBeHidden()
  })

  test('the Controls panel takes focus when it opens, and Escape closes it without deselecting', async ({
    page,
  }) => {
    await open(page, '/?next=1#place=earth')
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    const rail = page.getByRole('region', { name: 'Orrery controls' })
    await chrome(page).getByRole('button', { name: 'Controls' }).click()
    // The panel is before the stage in the page, so Tab from the button would miss it.
    await expect(rail.getByRole('button', { name: 'Sun', exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(rail).toBeHidden()
    await expect(chrome(page).getByRole('button', { name: 'Controls' })).toBeFocused()
    // Escape was taken by the panel: the place is still open.
    await expect(panel(page)).toBeVisible()
  })

  test('one Escape closes only the top layer: About over Controls, then Controls', async ({
    page,
  }) => {
    await open(page)
    const rail = page.getByRole('region', { name: 'Orrery controls' })
    await chrome(page).getByRole('button', { name: 'Controls' }).click()
    await expect(rail).toBeVisible()
    const about = chrome(page).getByRole('button', { name: 'About' })
    await about.click()
    const dialog = page.getByRole('dialog', { name: 'About' })
    await expect(dialog).toBeVisible()
    // The dialog's effect moves focus in and attaches its keys together: wait for it, or a loaded
    // machine can press Escape before the listener is there.
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
    await page.keyboard.press('Escape')
    // About closed alone: the panel under it is still open, and focus is back where About was opened.
    await expect(dialog).toHaveCount(0)
    await expect(rail).toBeVisible()
    await expect(about).toBeFocused()
    // A second Escape is the Controls panel's.
    await page.keyboard.press('Escape')
    await expect(rail).toBeHidden()
    await expect(chrome(page).getByRole('button', { name: 'Controls' })).toBeFocused()
  })

  test('Tab stays in About after a click on its text', async ({ page }) => {
    await open(page)
    await chrome(page).getByRole('button', { name: 'About' }).click()
    const dialog = page.getByRole('dialog', { name: 'About' })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
    await dialog
      .getByText('Observatory is a live dashboard of NASA and other open space data')
      .click()
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab')
      expect(
        await page.evaluate(() =>
          document.querySelector('[data-about]')?.contains(document.activeElement),
        ),
      ).toBe(true)
    }
  })

  test('the Guide button in the corner opens the guide', async ({ page }) => {
    await open(page)
    await chrome(page).getByRole('button', { name: 'Guide' }).click()
    await expect(page.locator('#orrery-guide')).toBeVisible()
  })

  test('Following lists a starred place and flies there; it survives a reload', async ({
    page,
  }) => {
    await open(page, '/?next=1#place=earth')
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await panel(page).getByRole('button', { name: 'Follow Earth' }).click()
    const following = chrome(page).getByRole('button', { name: /Following/ })
    await expect(following).toContainText('1')
    // Home, then pick it from the list.
    await panel(page).getByRole('button', { name: 'Back out to the solar system' }).click()
    await expect(panel(page)).toHaveCount(0)
    await following.click()
    const list = page.getByRole('region', { name: 'Following' })
    await expect(list.getByRole('listitem')).toHaveCount(1)
    await list.getByRole('button', { name: 'Earth', exact: true }).click()
    await expect(panel(page)).toBeVisible()
    await expect.poll(() => hash(page)).toContain('place=earth')
    await page.reload()
    await expect(chrome(page).getByRole('button', { name: /Following/ })).toContainText('1')
  })

  test('About lists every source, closes on Escape, and leaves the chosen place open', async ({
    page,
  }) => {
    await open(page, '/?next=1#place=earth')
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await chrome(page).getByRole('button', { name: 'About' }).click()
    const dialog = page.getByRole('dialog', { name: 'About' })
    await expect(dialog).toBeVisible()
    for (const name of [
      'USGS',
      'NOAA National Weather Service',
      'US Naval Observatory',
      'Open-Meteo',
      'RocketLaunch.Live',
      'NASA Deep Space Network',
      'NASA SDO and ESA/NASA SOHO',
      'NOAA Global Monitoring Laboratory',
      'NASA Curiosity weather (REMS)',
      'NASA Exoplanet Archive',
      'Spaceflight News API',
      'OpenAQ',
      'adsb.lol',
    ]) {
      await expect(dialog.getByRole('link', { name }).first()).toBeVisible()
    }
    await expect(dialog.getByText('Data from Space-Track.org')).toBeVisible()
    await expect(dialog.getByText('Data by RocketLaunch.Live')).toBeVisible()
    await expect(dialog.getByRole('link', { name: 'cosmo-tui' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    // Escape was taken by About: the place is still open.
    await expect(panel(page)).toBeVisible()
  })

  test('the footer carries the credits and the way out of the preview', async ({ page }) => {
    await open(page)
    const credits = page.locator('[data-credits]')
    await expect(credits.getByRole('link', { name: 'cosmo-tui' })).toBeVisible()
    await expect(credits).toContainText('Data from NASA')
    await expect(credits).toContainText('Built by Chris Favero')
    await expect(credits.getByRole('link', { name: 'Leave preview' })).toHaveAttribute(
      'href',
      '/?next=0',
    )
    await credits.getByRole('button', { name: 'Sources' }).click()
    await expect(page.getByRole('dialog', { name: 'About' })).toBeVisible()
  })

  test('the Today hub sits under the corner block, clear of the controls and the time bar', async ({
    page,
  }) => {
    await open(page)
    const hub = page.locator('[data-today-hub]')
    await expect(hub).toBeVisible({ timeout: 60_000 })
    const h = await hub.boundingBox()
    const wordmark = await chrome(page).getByText('Observatory', { exact: true }).boundingBox()
    const bar = await page.getByRole('group', { name: 'Simulation time' }).boundingBox()
    const badge = await page.locator('[data-orrery-badge]').boundingBox()
    expect(bar).not.toBeNull()
    expect(badge).not.toBeNull()
    expect(h?.y ?? 0).toBeGreaterThan((wordmark?.y ?? 0) + (wordmark?.height ?? 0))
    // Under the scale badge, which is under the corner block.
    expect(h?.y ?? 0).toBeGreaterThanOrEqual((badge?.y ?? 0) + (badge?.height ?? 0))
    expect(h?.x ?? 0).toBeLessThan(40)
    expect((h?.y ?? 0) + (h?.height ?? 0)).toBeLessThanOrEqual(bar?.y ?? 0)
  })

  test('the LIVE light names the stop on screen', async ({ page }) => {
    await open(page, '/?next=1#place=earth')
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(chrome(page)).toHaveAttribute('data-stop', 'earth')
    await panel(page).getByRole('button', { name: 'Back out to the solar system' }).click()
    await expect(chrome(page)).toHaveAttribute('data-stop', 'home')
  })
})

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the stage is the whole screen, and the corners fit in three rows', async ({ page }) => {
    await open(page)
    const box = await stage(page).boundingBox()
    expect(Math.round(box?.width ?? 0)).toBe(390)
    expect(Math.round(box?.height ?? 0)).toBe(844)
    // Every corner control is on screen and none runs off the right edge.
    for (const name of ['Following', 'Controls', 'Guide', 'About']) {
      const b = await chrome(page)
        .getByRole('button', { name: new RegExp(name) })
        .boundingBox()
      expect(b, name).not.toBeNull()
      expect((b?.x ?? 0) + (b?.width ?? 0), name).toBeLessThanOrEqual(390)
      expect(b?.height ?? 0, name).toBeGreaterThanOrEqual(44)
    }
    const find = await chrome(page).getByRole('combobox', { name: 'Find a body' }).boundingBox()
    expect((find?.x ?? 0) + (find?.width ?? 0)).toBeLessThanOrEqual(390)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })

  test('Controls opens the sheet, with the time controls in it', async ({ page }) => {
    await open(page)
    await chrome(page).getByRole('button', { name: 'Controls' }).click()
    const rail = page.getByRole('region', { name: 'Orrery controls' })
    await expect(rail).toBeVisible()
    await expect(rail.getByRole('button', { name: 'Inner', exact: true })).toBeVisible()
    await expect(rail.getByRole('textbox', { name: /date/i })).toBeVisible()
  })

  test('Expand takes the whole screen, and Collapse gives the stage back', async ({ page }) => {
    await open(page, '/?next=1#place=earth')
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await panel(page).getByRole('button', { name: 'Expand' }).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    const box = await panel(page).boundingBox()
    expect(Math.round(box?.y ?? -1)).toBeLessThanOrEqual(1)
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBeGreaterThanOrEqual(843)
    // The corner block steps aside; the camera is not left in a broken state.
    await expect(chrome(page)).toBeHidden()
    const inset = await orreryCanvas(page).getAttribute('data-orrery-inset')
    expect(inset).toMatch(/^[\d.]+,[\d.]+,[\d.]+$/)
    await panel(page).getByRole('button', { name: 'Collapse' }).click()
    await expect(chrome(page)).toBeVisible()
  })
})

test.describe('at 320 px, the narrowest phone', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })

  test('the corners fit, and what sits under them follows where they wrap', async ({ page }) => {
    await open(page)
    for (const name of ['Following', 'Controls', 'Guide', 'About']) {
      const b = await chrome(page)
        .getByRole('button', { name: new RegExp(name) })
        .boundingBox()
      expect(b, name).not.toBeNull()
      expect((b?.x ?? 0) + (b?.width ?? 0), name).toBeLessThanOrEqual(320)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    // The scale badge starts below the lowest piece of the corner block, wherever it wrapped to.
    const find = await chrome(page).getByRole('combobox', { name: 'Find a body' }).boundingBox()
    const clock = await chrome(page).locator('[data-clock]').boundingBox()
    const badge = await page.locator('[data-orrery-badge]').boundingBox()
    const lowest = Math.max(
      (find?.y ?? 0) + (find?.height ?? 0),
      (clock?.y ?? 0) + (clock?.height ?? 0),
    )
    expect(badge?.y ?? 0).toBeGreaterThanOrEqual(lowest - 1)
  })
})

test.describe('the classic pages keep their frame', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('/orrery/ still has its rail with Find and Guide in it, and no corner chrome', async ({
    page,
  }) => {
    await offlineSun(page)
    await page.goto('/orrery/')
    const rail = page.getByRole('region', { name: 'Orrery controls' })
    await expect(rail).toBeVisible({ timeout: 60_000 })
    await expect(rail.getByRole('combobox', { name: 'Find a body' })).toBeVisible()
    await expect(rail.getByRole('heading', { name: 'Learn' })).toBeVisible()
    await expect(page.locator('[data-chrome]')).toHaveCount(0)
    await expect(page.locator('[data-credits]')).toHaveCount(0)
  })
})
