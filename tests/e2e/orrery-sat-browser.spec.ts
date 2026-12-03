/**
 * The satellite browser at the home (#158, #284; rebuilt for #383 after the flip deleted the
 * classic `/orrery/` spec). It lives in the Earth orbit stop's Satellites tab, fed by the page's
 * own switches, on the mocked satellites (`satPayload.ts`) and Space-Track
 * (`spaceTrackPayload.ts`): find a satellite that is not a station without knowing its name, a
 * switched-off group offers its switch, Space-Track's lists load on request, a link to a
 * satellite opens it (or drops gracefully), and nothing scrolls sideways at 375 px.
 *
 * Browse-by filtering, the 100-row cap, the "N more" line, the sort orders and the group
 * wording are pinned by `orrery-sat-browse.test.ts` and `orrery-sat-browser.test.tsx`; the link
 * parsing by `orrery-sat-link.test.ts`. These tests are the wiring: the panel, the page's
 * switches, the feeds and the renderer.
 *
 * Gone with the classic page: "scrolled to the bottom, the controls sheet clears the fixed dial
 * bar" (the dial, `src/components/nav/OrbitalDial.tsx`, is in the flip's removal commit
 * `0dd2c3a2`). The same browser is also behind the Controls panel's "Browse satellites" button
 * (`SatControls.tsx:102`); one test below drives that door, the rest use the Satellites tab.
 */
import { expect, type Page, test } from '@playwright/test'

import { clickRail, openHome } from './homeOpen'
import { gotoPreview } from './openingPayload'
import { serveOrbitFeeds } from './orbitPayload'
import { subjectOf } from './panelHelpers'
import { openRailGroup } from './railFolds'
import { serveSats } from './satPayload'
import { serveSpaceTrack } from './spaceTrackPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)
test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})

const panel = (page: Page) => page.locator('aside[data-destination]')
const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const browser = (page: Page) => panel(page).getByRole('region', { name: 'Satellite browser' })
const browseBy = (page: Page) => browser(page).getByRole('combobox', { name: 'Browse by' })
// The browser's rows; a ringed re-entry object also has a button of its own on the stage (#154).
const listed = (page: Page, name: RegExp) =>
  browser(page).getByRole('listitem').getByRole('button', { name })

/** Opens the Earth orbit stop's Satellites tab (or `place`) with the feeds mocked. */
async function openOrbit(page: Page, place = 'earth-orbit&tab=satellites', panelUp = true) {
  await serveOrbitFeeds(page, { history: false })
  // Registered after, so these win: Space-Track's list for the radar and owner views, and the
  // satellite groups with their request log.
  await serveSpaceTrack(page)
  const requested = await serveSats(page)
  await gotoPreview(page, { craft: false, url: `/#place=${place}` })
  if (panelUp) await expect(panel(page)).toBeVisible({ timeout: 60_000 })
  else
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
      timeout: 60_000,
    })
  return requested
}

test.describe('satellite browser (#158)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('finds a non-station by its orbit and opens it', async ({ page }) => {
    await openOrbit(page)
    await browseBy(page).selectOption('orbit')
    await browser(page).getByRole('combobox', { name: 'Orbit' }).selectOption('geo')
    const goes = listed(page, /GOES-2/)
    await expect(goes).toBeVisible({ timeout: 30_000 })
    await goes.click()
    await expect(subjectOf(page, 'GOES-2')).toBeVisible()
    await expect(panel(page).getByText('NORAD 41001').first()).toBeVisible()
  })

  test('the Controls panel’s own Browse satellites button opens the same browser', async ({
    page,
  }) => {
    await serveOrbitFeeds(page, { history: false })
    await serveSpaceTrack(page)
    await serveSats(page)
    await openHome(page, '/', { controls: false })
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
      timeout: 60_000,
    })
    await clickRail(page, 'Earth orbit')
    await openRailGroup(page, 'Earth orbit')
    await page.getByRole('button', { name: 'Browse satellites' }).click()
    const rail = page.getByRole('region', { name: 'Orrery controls' })
    await expect(rail.locator('[data-sat-browser]')).toBeVisible({ timeout: 30_000 })
    await rail.getByRole('searchbox').fill('41003')
    await expect(rail.getByRole('button', { name: /GOES-4/ })).toBeVisible()
  })

  test('filters by name and by NORAD number, counts what it lists, and names the groups that are off', async ({
    page,
  }) => {
    await openOrbit(page)
    await expect.poll(() => canvas(page).getAttribute('data-orrery-sat-drawn')).toBe('55')
    // The mock has 55 objects in the default groups, under the 100-row cap.
    await expect(browser(page).getByText('55 matches.')).toBeVisible()
    const off = browser(page).getByRole('group', { name: 'Switched off' })
    await expect(off.getByRole('button', { name: /Turn on Starlink/ })).toBeVisible()
    await expect(off.getByRole('button', { name: /Turn on Debris/ })).toBeVisible()
    const search = browser(page).getByRole('searchbox')
    await expect(listed(page, /GPS BIIF-3/)).toBeVisible()
    await search.fill('biif-3')
    await expect(listed(page, /GPS BIIF-3/)).toBeVisible()
    await expect(listed(page, /GOES/)).toHaveCount(0)
    await search.fill('41003')
    await expect(listed(page, /GOES-4/)).toBeVisible()
  })

  test('a group that is off offers its switch with the download size; choosing a row turns it on', async ({
    page,
  }) => {
    const requested = await openOrbit(page)
    await expect.poll(() => canvas(page).getAttribute('data-orrery-sat-drawn')).toBe('55')
    expect(requested).not.toContain('starlink')
    await browseBy(page).selectOption('kind')
    await browser(page).getByRole('combobox', { name: 'Kind' }).selectOption('starlink')
    await expect(browser(page).getByText('Starlink is switched off')).toBeVisible()
    await browser(page)
      .getByRole('button', { name: /Turn on Starlink \(about 0\.5 MB\)/ })
      .click()
    await expect.poll(() => requested).toContain('starlink')
    const row = listed(page, /STARLINK-7/)
    await expect(row).toBeVisible()
    await row.click()
    await expect(subjectOf(page, 'STARLINK-7')).toBeVisible()
    await openRailGroup(page, 'Earth orbit')
    await expect(page.getByRole('switch', { name: 'Starlink' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  test('the Space-Track lists wait for a tap, then sort by radar size and filter by owner; the predicted re-entry comes first and can be chosen', async ({
    page,
  }) => {
    await openOrbit(page)
    await expect.poll(() => canvas(page).getAttribute('data-orrery-sat-drawn')).toBe('55')
    await browseBy(page).selectOption('radar')
    await expect(listed(page, /^ISS|^CSS/)).toHaveCount(0)
    await browser(page)
      .getByRole('button', { name: /Load Space-Track/ })
      .click()
    // Large first (the ISS and Tiangong), then the medium GOES-2.
    const rows = browser(page).getByRole('listitem')
    await expect(rows.first()).toContainText(/CSS|ISS/)
    await expect(rows).toHaveCount(3)
    await browseBy(page).selectOption('owner')
    await browser(page).getByRole('combobox', { name: 'Owner' }).selectOption('PRC')
    await expect(listed(page, /CSS \(TIANHE\)/)).toBeVisible()
    await expect(listed(page, /ISS \(ZARYA\)/)).toHaveCount(0)

    await browseBy(page).selectOption('reentry')
    const tiangong = listed(page, /CSS \(TIANHE\)/)
    await expect(tiangong).toBeVisible()
    await expect(tiangong).toContainText('down ')
    await tiangong.click()
    await expect(subjectOf(page, 'CSS (TIANHE)')).toBeVisible()
  })
})

test.describe('a link to a satellite (#158)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('opens a satellite in a group that starts on, in the Earth orbit stop', async ({ page }) => {
    await openOrbit(page, 'sat:41002&tab=now')
    await expect(subjectOf(page, 'GOES-3')).toBeVisible({
      timeout: 30_000,
    })
    await expect(panel(page)).toHaveAttribute('data-stop', 'earth-orbit')
    await expect.poll(() => new URL(page.url()).hash).toContain('place=sat:41002')
  })

  test('switches on the groups that start off to find a Starlink, and puts the others back', async ({
    page,
  }) => {
    const requested = await openOrbit(page, 'sat:44004&tab=now')
    await expect(subjectOf(page, 'STARLINK-5')).toBeVisible({
      timeout: 30_000,
    })
    expect(requested).toContain('starlink')
    // Only the satellite's own group stays on: the debris the search widened to goes back.
    await openRailGroup(page, 'Earth orbit')
    await expect(page.getByRole('switch', { name: 'Starlink' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(page.getByRole('switch', { name: 'Debris' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  test('drops an unknown satellite once the groups have settled, and puts the switches back', async ({
    page,
  }) => {
    const requested = await openOrbit(page, 'sat:99999999&tab=now', false)
    // It widened to every group before giving up.
    await expect.poll(() => requested.includes('starlink'), { timeout: 30_000 }).toBe(true)
    await expect(panel(page)).toHaveCount(0)
    await openRailGroup(page, 'Earth orbit')
    for (const name of ['Starlink', 'Debris']) {
      await expect(page.getByRole('switch', { name })).toHaveAttribute('aria-checked', 'false')
    }
  })
})

test.describe('on a phone (#158)', () => {
  test.use({ viewport: { width: 375, height: 760 } })

  test('the browser fits 375 px with nothing scrolling sideways, and a row opens its card', async ({
    page,
  }) => {
    await openOrbit(page)
    await expect(listed(page, /GOES-2/)).toBeVisible({ timeout: 30_000 })
    const overflow = await page.evaluate(() => {
      const wide = [...document.querySelectorAll<HTMLElement>('[data-sat-browser] *')].filter(
        (el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible',
      )
      return {
        page: document.documentElement.scrollWidth - window.innerWidth,
        wide: wide.map((el) => el.tagName),
      }
    })
    expect(overflow.page).toBeLessThanOrEqual(0)
    expect(overflow.wide).toEqual([])
    await listed(page, /GOES-2/).click()
    await expect(subjectOf(page, 'GOES-2')).toBeVisible()
  })
})
