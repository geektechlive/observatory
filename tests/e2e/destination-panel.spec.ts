/**
 * The destination panel (#281, ADR 0040): in the `?next=1` preview, picking an object opens a panel
 * with a tab row, Follow and Expand; on a phone it is the bottom sheet; the place and tab live in
 * the address; the default `/orrery/` keeps the classic Inspector.
 *
 * Every object has one tab for now ("Now"), so the multi-tab keyboard pattern (Arrow, Home, End
 * moving between tabs) is proved in tests/unit/destination-tabs.test.tsx with a fake registry; here
 * the keys are checked on the real single tab.
 */
import { expect, type Page, test } from '@playwright/test'

import { PLUTO_ID, serveDwarfs } from './dwarfsPayload'
import { serveMoons } from './moonPayload'
import { serveNeo } from './neoPayload'
import { gotoPreview } from './openingPayload'
import { waitForPanel } from './panelHelpers'
import { COMET_ID, serveSmallBodies } from './smallBodiesPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const panel = (page: Page) => page.locator('aside[data-destination]')

/** The canvas's view inset in force: right, bottom, top (px). */
async function inset(page: Page): Promise<{ right: number; bottom: number; top: number }> {
  const raw = (await canvas(page).getAttribute('data-orrery-inset')) ?? '0,0,0'
  const [right = 0, bottom = 0, top = 0] = raw.split(',').map(Number)
  return { right, bottom, top }
}

/** Pick Saturn by its label. A drifting label never holds still for the click: pause it first. */
async function pickSaturn(page: Page): Promise<void> {
  await page.keyboard.press('Shift')
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'false', { timeout: 10_000 })
  await page.getByRole('button', { name: 'Saturn', exact: true }).first().click()
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Saturn')
  // The panel opens once the flight lands (#349).
  await waitForPanel(page)
}

async function openPreview(page: Page): Promise<void> {
  await offlineSun(page)
  await gotoPreview(page)
  await expect(canvas(page)).toHaveAttribute('data-orrery-drifting', 'true', { timeout: 60_000 })
}

/** A phone shows few labels at home, so the address opens the object. */
async function openSaturnByAddress(page: Page): Promise<void> {
  await offlineSun(page)
  await gotoPreview(page, { url: '/?next=1#place=saturn&tab=now' })
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Saturn', { timeout: 60_000 })
  await expect(panel(page)).toBeVisible()
}

const hash = (page: Page) => page.evaluate(() => window.location.hash)

test.describe('wide (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('picking an object opens the panel with a title, Follow, Expand and the Now tab', async ({
    page,
  }) => {
    await openPreview(page)
    await expect(panel(page)).toHaveCount(0)
    await pickSaturn(page)
    await expect(panel(page)).toBeVisible()
    await expect(panel(page).getByRole('heading', { name: 'Saturn' })).toBeVisible()
    await expect(panel(page).getByRole('tablist', { name: 'Saturn' })).toBeVisible()
    await expect(panel(page).getByRole('tab', { name: 'Now', selected: true })).toBeVisible()
    await expect(panel(page).getByRole('button', { name: 'Follow Saturn' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await expect(panel(page).getByRole('tabpanel', { name: 'Now' })).toContainText('From the Sun')
    // The page keeps the view inset in step with the panel: a drawer on the right.
    await expect.poll(async () => (await inset(page)).right).toBeGreaterThan(300)
    expect((await inset(page)).bottom).toBe(0)
    expect(await hash(page)).toBe('#place=saturn&tab=now')
  })

  test('the tab keys keep focus on the one tab, and the panel is labelled by it', async ({
    page,
  }) => {
    await openPreview(page)
    await pickSaturn(page)
    const now = panel(page).getByRole('tab', { name: 'Now' })
    await now.focus()
    await expect(now).toHaveAttribute('tabindex', '0')
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
      await page.keyboard.press(key)
      await expect(now).toBeFocused()
    }
    const panelId = await now.getAttribute('aria-controls')
    const labelledBy = await panel(page).getByRole('tabpanel').getAttribute('aria-labelledby')
    expect(labelledBy).toBe(await now.getAttribute('id'))
    expect(await panel(page).getByRole('tabpanel').getAttribute('id')).toBe(panelId)
  })

  test('Expand widens the panel and keeps the object at the edge; Esc and the control collapse it', async ({
    page,
  }) => {
    await openPreview(page)
    await pickSaturn(page)
    // The orrery's stage, which the panel sits in: the rail takes some of the viewport.
    const stageWidth = await panel(page).evaluate((el) =>
      el instanceof HTMLElement ? (el.offsetParent?.getBoundingClientRect().width ?? 0) : 0,
    )
    const before = (await panel(page).boundingBox())?.width ?? 0
    const expand = panel(page).getByRole('button', { name: 'Expand' })
    await expand.click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    await expect(panel(page).getByRole('button', { name: 'Collapse' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    // Focus goes into the panel.
    await expect(panel(page).getByRole('heading', { name: 'Saturn' })).toBeFocused()
    const wide = (await panel(page).boundingBox())?.width ?? 0
    expect(wide).toBeGreaterThan(before * 2)
    expect(wide).toBeGreaterThan(stageWidth * 0.65)
    // Still a drawer on the right: the object has a free strip at the left edge.
    await expect.poll(async () => (await inset(page)).right).toBeGreaterThan(stageWidth * 0.65)
    expect((await inset(page)).bottom).toBe(0)
    // Esc collapses and leaves the object open; focus returns to the control.
    await page.keyboard.press('Escape')
    await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
    await expect(panel(page).getByRole('button', { name: 'Expand' })).toBeFocused()
    await expect(panel(page)).toBeVisible()
    await expect.poll(async () => (await inset(page)).right).toBeLessThan(stageWidth * 0.4)
    // The control collapses too.
    await panel(page).getByRole('button', { name: 'Expand' }).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    await panel(page).getByRole('button', { name: 'Collapse' }).click()
    await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
    // With nothing expanded, Esc deselects as it always did.
    await page.keyboard.press('Escape')
    await expect(panel(page)).toHaveCount(0)
  })

  test('Follow survives a reload', async ({ page }) => {
    await openPreview(page)
    await pickSaturn(page)
    const star = panel(page).getByRole('button', { name: 'Follow Saturn' })
    await star.click()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await expect(panel(page).getByRole('button', { name: 'Follow Saturn' })).toHaveAttribute(
      'aria-pressed',
      'true',
      { timeout: 60_000 },
    )
    await panel(page).getByRole('button', { name: 'Follow Saturn' }).click()
    await expect(panel(page).getByRole('button', { name: 'Follow Saturn' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  test('an address with a place and a tab restores them, and Back and Forward work', async ({
    page,
  }) => {
    await offlineSun(page)
    await gotoPreview(page, { url: '/?next=1#place=jupiter&tab=now' })
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Jupiter', { timeout: 60_000 })
    await expect(panel(page).getByRole('heading', { name: 'Jupiter' })).toBeVisible()
    await expect(panel(page)).toHaveAttribute('data-tab', 'now')
    // A place in the address means a visitor going somewhere: no opening sweep.
    await expect(canvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')

    // A typed address is a new history entry; Back and Forward walk between the two.
    await page.evaluate(() => {
      window.location.hash = '#place=saturn&tab=now'
    })
    await expect(panel(page).getByRole('heading', { name: 'Saturn' })).toBeVisible()
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Saturn')
    await page.goBack()
    await expect(panel(page).getByRole('heading', { name: 'Jupiter' })).toBeVisible()
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Jupiter')
    await page.goForward()
    await expect(panel(page).getByRole('heading', { name: 'Saturn' })).toBeVisible()
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Saturn')
  })

  test("the visitor's own picks are history steps: Back undoes a pick and Close", async ({
    page,
  }) => {
    await openPreview(page)
    await pickSaturn(page)
    expect(await hash(page)).toBe('#place=saturn&tab=now')
    // Closing is a step too: Back reopens.
    await panel(page).getByRole('button', { name: 'Back out to the solar system' }).click()
    await expect(panel(page)).toHaveCount(0)
    expect(await hash(page)).toBe('')
    await page.goBack()
    await expect(panel(page).getByRole('heading', { name: 'Saturn' })).toBeVisible()
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Saturn')
    await page.goBack()
    await expect(panel(page)).toHaveCount(0)
    await page.goForward()
    await expect(panel(page).getByRole('heading', { name: 'Saturn' })).toBeVisible()
  })

  test('an orrery link focus opens its object, and an unknown tab falls back to Now', async ({
    page,
  }) => {
    await offlineSun(page)
    await gotoPreview(page, { url: '/?next=1#focus=Mars' })
    // Exact: Mars has its own stop since #286, whose Weather tab holds a "Mars Weather" heading.
    await expect(panel(page).getByRole('heading', { name: 'Mars', exact: true })).toBeVisible({
      timeout: 60_000,
    })
    await page.goto('/?next=1#place=venus&tab=nonsense')
    await expect(panel(page).getByRole('heading', { name: 'Venus' })).toBeVisible({
      timeout: 60_000,
    })
    await expect(panel(page).getByRole('tab', { name: 'Now', selected: true })).toBeVisible()
  })

  test('an unknown place opens nothing and breaks nothing', async ({ page }) => {
    await offlineSun(page)
    await gotoPreview(page, { url: '/?next=1#place=not-a-real-place' })
    await expect(canvas(page)).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(panel(page)).toHaveCount(0)
  })
})

test.describe('places the catalog does not hold yet (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  /** The data a link to these asks for loads on demand; close approaches settle first. */
  async function openAt(page: Page, hash: string) {
    await offlineSun(page)
    await serveMoons(page)
    await serveNeo(page)
    const comets = await serveSmallBodies(page)
    const dwarfs = await serveDwarfs(page)
    await gotoPreview(page, { url: `/?next=1${hash}` })
    return { comets, dwarfs }
  }

  test('a place that is a dwarf planet, by name, loads its data and opens it', async ({ page }) => {
    const { dwarfs } = await openAt(page, '#place=pluto&tab=now')
    await expect.poll(() => dwarfs.length).toBeGreaterThan(0)
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', PLUTO_ID, { timeout: 60_000 })
    await expect(panel(page).getByRole('heading', { name: 'Pluto' })).toBeVisible()
    await expect(panel(page)).toContainText('Dwarf planet')
    // The address says the object's scene key, which reloads to the same place.
    await expect.poll(() => hash(page)).toBe(`#place=${PLUTO_ID}&tab=now`)
  })

  test('a place that is a comet key loads the small bodies and opens it', async ({ page }) => {
    const { comets } = await openAt(page, `#place=${COMET_ID}&tab=now`)
    await expect.poll(() => comets.length).toBeGreaterThan(0)
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', COMET_ID, { timeout: 60_000 })
    await expect(panel(page).getByRole('heading', { name: 'C/2026 A2 (Bok)' })).toBeVisible()
    expect(await hash(page)).toBe(`#place=${COMET_ID}&tab=now`)
  })

  test('a pick of such an object is written so a reload restores it', async ({ page }) => {
    await openAt(page, `#place=${COMET_ID}`)
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', COMET_ID, { timeout: 60_000 })
    await page.reload()
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', COMET_ID, { timeout: 60_000 })
  })

  test('a junk tab and an unknown place tidy the address without adding history', async ({
    page,
  }) => {
    await offlineSun(page)
    // An unknown place is only unknown once the bodies and close approaches have answered.
    await serveMoons(page)
    await serveNeo(page)
    await gotoPreview(page, { url: '/?next=1#place=saturn&tab=junk' })
    await expect(panel(page).getByRole('heading', { name: 'Saturn' })).toBeVisible({
      timeout: 60_000,
    })
    await expect.poll(() => hash(page)).toBe('#place=saturn&tab=now')
    const length = await page.evaluate(() => window.history.length)
    await page.evaluate(() => {
      window.history.replaceState(null, '', '/?next=1#place=nowhere-at-all')
    })
    await page.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')))
    await expect.poll(() => hash(page)).toBe('#place=saturn&tab=now')
    expect(await page.evaluate(() => window.history.length)).toBe(length)
  })
})

test.describe('the default site is unchanged', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('/orrery/?next=0 shows the classic Inspector, with no tabs, Follow or Expand', async ({
    page,
  }) => {
    const requested: string[] = []
    page.on('request', (r) => requested.push(r.url()))
    await offlineSun(page)
    await page.goto('/orrery/?next=0')
    await expect(canvas(page)).toHaveAttribute('data-orrery-flight-style', 'classic', {
      timeout: 60_000,
    })
    await page.getByRole('button', { name: 'Saturn', exact: true }).first().click()
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Saturn')
    const aside = page
      .locator('aside')
      .filter({ has: page.getByRole('heading', { name: 'Saturn' }) })
    await expect(aside).toBeVisible()
    await expect(aside.getByRole('button', { name: 'Close' })).toBeVisible()
    await expect(page.locator('[data-destination]')).toHaveCount(0)
    await expect(aside.getByRole('tab')).toHaveCount(0)
    await expect(aside.getByRole('button', { name: /Follow|Expand/ })).toHaveCount(0)
    // None of the preview's code, and no stylesheet chunk shared with it, is fetched.
    expect(requested.filter((u) => /NextHome|destination|orrery\.module/.test(u))).toEqual([])
    // The classic link carries `focus`, not `place`.
    expect(await hash(page)).toContain('focus=Saturn')
    expect(await hash(page)).not.toContain('place=')
  })
})

test.describe('phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('the panel is a bottom sheet with the object visible above it, and its tab row scrolls', async ({
    page,
  }) => {
    await openSaturnByAddress(page)
    const sheet = await panel(page).boundingBox()
    expect(sheet).not.toBeNull()
    const view = page.viewportSize()
    expect(view).not.toBeNull()
    // Along the bottom, nearly the full width, and not the whole screen.
    expect(sheet?.width ?? 0).toBeGreaterThan(300)
    // The sheet sits on the bottom edge of the orrery's stage (the page's own bottom sheet).
    const stageBottom = await panel(page).evaluate((el) =>
      el instanceof HTMLElement ? (el.offsetParent?.getBoundingClientRect().bottom ?? 0) : 0,
    )
    expect(Math.abs((sheet?.y ?? 0) + (sheet?.height ?? 0) - stageBottom)).toBeLessThan(24)
    expect(sheet?.height ?? 0).toBeLessThan((view?.height ?? 0) * 0.65)
    // The page asks the renderer to keep the object above the sheet: an inset from the bottom.
    await expect.poll(async () => (await inset(page)).bottom).toBeGreaterThan(150)
    expect((await inset(page)).right).toBe(0)
    // The tab row is its own sideways scroller.
    const overflowX = await panel(page)
      .getByRole('tablist')
      .evaluate((el) => getComputedStyle(el).overflowX)
    expect(overflowX).toBe('auto')
    // Touch targets.
    const tab = await panel(page).getByRole('tab', { name: 'Now' }).boundingBox()
    expect(tab?.height ?? 0).toBeGreaterThanOrEqual(44)
    // The sheet clears the screen edge (safe-area insets are 0 in Chromium, so this is the floor).
    expect(sheet?.x ?? 0).toBeGreaterThanOrEqual(0)
  })

  // The build spec's "Phone: Expand fills the screen" (the stage is the viewport since #288). The
  // sheet covers it all, so the page's inset is the whole height; collapsing gives the stage back.
  test('Expand takes the whole screen, and Collapse gives the stage back', async ({ page }) => {
    await openSaturnByAddress(page)
    const collapsed = (await panel(page).boundingBox())?.height ?? 0
    await panel(page).getByRole('button', { name: 'Expand' }).click()
    await expect(panel(page)).toHaveAttribute('data-expanded', '')
    // On a phone the sheet stays a sheet: the page reads it as the bottom, not the right.
    await expect(panel(page)).not.toHaveAttribute('data-side', 'right')
    const stageHeight = await panel(page).evaluate((el) =>
      el instanceof HTMLElement ? (el.offsetParent?.getBoundingClientRect().height ?? 0) : 0,
    )
    expect(stageHeight).toBeGreaterThan(300)
    const lifted = (await panel(page).boundingBox())?.height ?? 0
    expect(lifted).toBeGreaterThanOrEqual(collapsed)
    expect(lifted).toBeGreaterThanOrEqual(stageHeight - 1)
    await expect.poll(async () => (await inset(page)).bottom).toBeGreaterThan(stageHeight * 0.95)
    expect((await inset(page)).right).toBe(0)
    await page.keyboard.press('Escape')
    await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
    await expect.poll(async () => (await inset(page)).bottom).toBeLessThan(stageHeight * 0.8)
  })
})
