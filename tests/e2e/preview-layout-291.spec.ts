/**
 * Layout and type findings of the #291 UI/UX review of the `?next=1` preview, each as the visitor
 * would see it: the desktop panel's width and its tab row, the one visible "Today" on a raised
 * phone sheet, the Planets strip's 11 px floor, the corner block's backing and its step aside on a
 * phone, and Find forgetting its text when the camera returns home. The classic `/orrery/` is not
 * touched by any of these (its Inspector is `min(340px, ...)` still).
 */
import { expect, type Page, test } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { serveNearFeeds } from './nearPayload'
import { gotoPreview, orreryCanvas } from './openingPayload'
import { serveSunFeeds } from './sunPayload'
import { offlineSun } from './swpc'
import { serveTodayFeeds } from './todayPayload'

test.setTimeout(120_000)

const panel = (page: Page) => page.locator('aside[data-destination]')
const chrome = (page: Page) => page.locator('[data-chrome]')

async function openEarth(page: Page, tab = ''): Promise<void> {
  await offlineSun(page)
  await serveEarthFeeds(page)
  await page.route('**/api/planets', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        updatedAt: new Date().toISOString(),
        bodies: [
          { name: 'Sun', raHours: 16.4, decDeg: -21, mag: -26.7, elongation: 0 },
          { name: 'Venus', raHours: 18.2, decDeg: -24, mag: -3.9, elongation: 30 },
          { name: 'Mars', raHours: 3.1, decDeg: 18, mag: 0.1, elongation: 150 },
          { name: 'Jupiter', raHours: 7.9, decDeg: 21, mag: -2.3, elongation: 110 },
        ],
      }),
    }),
  )
  await gotoPreview(page, { url: `/?next=1#place=earth${tab ? `&tab=${tab}` : ''}` })
  await expect(panel(page)).toBeVisible({ timeout: 60_000 })
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', {
    timeout: 60_000,
  })
}

test.describe('the desktop panel (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('is about 440 px wide, as the build spec says', async ({ page }) => {
    await openEarth(page)
    const box = await panel(page).boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(430)
    expect(box?.width).toBeLessThanOrEqual(450)
  })

  for (const [place, tab] of [
    ['sun', 'now'],
    ['earth', 'quakes'],
    ['jupiter', 'now'],
  ] as const) {
    test(`${place}: no tab is cut off without a fade on the row's edge`, async ({ page }) => {
      await offlineSun(page)
      await serveEarthFeeds(page)
      await serveSunFeeds(page)
      await gotoPreview(page, { url: `/?next=1#place=${place}&tab=${tab}` })
      await expect(panel(page)).toBeVisible({ timeout: 60_000 })
      const row = panel(page).getByRole('tablist')
      const verdict = await row.evaluate((list) => {
        const r = list.getBoundingClientRect()
        const clipped = [...list.querySelectorAll<HTMLElement>('[role="tab"]')].filter((t) => {
          const b = t.getBoundingClientRect()
          return b.left < r.left - 0.5 || b.right > r.right + 0.5
        })
        return {
          clipped: clipped.length,
          fade: (list as HTMLElement).dataset['fade'] ?? '',
          mask: getComputedStyle(list).maskImage,
        }
      })
      if (verdict.clipped > 0) {
        expect(verdict.fade).not.toBe('')
        expect(verdict.mask).not.toBe('none')
      }
    })
  }

  test('the clock and LIVE light have a panel backing and a rule, so lines do not strike through', async ({
    page,
  }) => {
    await openEarth(page)
    const clock = chrome(page)
      .locator('[data-label-obstacle]')
      .filter({ has: page.locator('[data-live-light]') })
    const style = await clock.evaluate((el) => {
      const s = getComputedStyle(el)
      return { bg: s.backgroundColor, border: s.borderTopWidth, borderColor: s.borderTopColor }
    })
    expect(style.bg).toBe('rgba(0, 0, 0, 0.78)')
    expect(style.border).toBe('1px')
    expect(style.borderColor).toBe('rgb(42, 42, 42)')
  })

  test('Find forgets its text when the camera returns home', async ({ page }) => {
    await offlineSun(page)
    await serveEarthFeeds(page)
    await gotoPreview(page, { craft: false })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere', {
      timeout: 60_000,
    })
    const find = page.getByRole('combobox', { name: 'Find a body' })
    await find.fill('Earth')
    await find.press('Enter')
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(find).toHaveValue('Earth')
    await find.evaluate((el) => {
      ;(el as HTMLElement).blur()
    })
    await page.keyboard.press('Escape')
    await expect(panel(page)).toHaveCount(0)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere', {
      timeout: 30_000,
    })
    await expect(find).toHaveValue('')
  })

  test('Find keeps keyboard focus when Back returns home and empties it', async ({ page }) => {
    await offlineSun(page)
    await serveEarthFeeds(page)
    await gotoPreview(page, { craft: false })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere', {
      timeout: 60_000,
    })
    const find = page.getByRole('combobox', { name: 'Find a body' })
    await find.fill('Earth')
    await find.press('Enter')
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    // Esc inside the box is the box's own (it closes the list), so the selection is cleared the
    // way a keyboard visitor also can with focus left in Find: the browser's Back.
    await find.focus()
    await page.goBack()
    await expect(panel(page)).toHaveCount(0)
    await expect(find).toHaveValue('')
    await expect(find).toBeFocused()
  })

  test("the Planets strip's labels render at 11 px or more", async ({ page }) => {
    await openEarth(page, 'tonight')
    await expect(panel(page).getByRole('img', { name: /Planet positions/ })).toBeVisible({
      timeout: 30_000,
    })
    const px = await panel(page).evaluate(() => {
      const svg = document.querySelector<SVGSVGElement>('svg[aria-label^="Planet positions"]')
      if (!svg) return []
      const scale = svg.getBoundingClientRect().height / svg.viewBox.baseVal.height
      return [...svg.querySelectorAll('text')].map(
        (t) => parseFloat(getComputedStyle(t).fontSize) * scale,
      )
    })
    expect(px.length).toBeGreaterThan(0)
    for (const size of px) expect(size).toBeGreaterThanOrEqual(11)
  })
})

test.describe('a phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  const visibleToday = (page: Page) =>
    page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLElement>('[data-orrery-page] *')].filter((el) => {
          const own = [...el.childNodes]
            .filter((n) => n.nodeType === Node.TEXT_NODE)
            .map((n) => n.textContent ?? '')
            .join('')
            .trim()
          if (own.toLowerCase() !== 'today') return false
          const b = el.getBoundingClientRect()
          return b.width > 2 && b.height > 2
        }).length,
    )

  test('a raised Today sheet shows the word once, and keeps it for a screen reader', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveTodayFeeds(page)
    await gotoPreview(page, { craft: false })
    const handle = page.getByRole('button', { name: /^Today/ })
    await expect(handle).toBeVisible({ timeout: 60_000 })
    await handle.click()
    await expect(page.locator('[data-today-hub]')).toBeVisible()
    expect(await visibleToday(page)).toBe(1)
    await expect(page.getByRole('heading', { name: 'Today' })).toHaveCount(1)
    await expect(handle).toHaveAccessibleName(/^Today/)
  })

  test('the corner block steps aside to one row while the Today sheet is up', async ({ page }) => {
    await offlineSun(page)
    await serveTodayFeeds(page)
    await gotoPreview(page, { craft: false })
    const before = (await chrome(page).boundingBox())?.height ?? 0
    await page.getByRole('button', { name: /^Today/ }).click()
    await expect(page.locator('[data-today-hub]')).toBeVisible()
    await expect
      .poll(async () => (await chrome(page).boundingBox())?.height ?? 999)
      .toBeLessThan(80)
    expect(before).toBeGreaterThan(120)
  })

  test('the corner block steps aside to one row while a destination sheet is up', async ({
    page,
  }) => {
    await openEarth(page)
    await expect
      .poll(async () => (await chrome(page).boundingBox())?.height ?? 999)
      .toBeLessThan(80)
    // The clock and Find wait for the sheet to lower; the LIVE light does not (#357).
    await expect(chrome(page).locator('[data-clock]')).toBeHidden()
    await expect(chrome(page).locator('[data-chrome-find]')).toBeHidden()
  })

  /** LIVE sits inside the collapsed row and says the word its own status attribute names. */
  async function expectLiveInRow(page: Page, word?: string): Promise<void> {
    const live = chrome(page).locator('[data-live-light]')
    await expect(live).toBeVisible()
    const row = await chrome(page).boundingBox()
    const box = await live.boundingBox()
    expect(row && box).toBeTruthy()
    if (!row || !box) return
    expect(row.height).toBeLessThan(80)
    expect(box.y).toBeGreaterThanOrEqual(row.y - 0.5)
    expect(box.y + box.height).toBeLessThanOrEqual(row.y + row.height + 0.5)
    expect(box.x + box.width).toBeLessThanOrEqual(390.5)
    // The row has room for all of it: the wordmark is whole, clear of LIVE, and LIVE clear of Following.
    const mark = await chrome(page).getByText('Observatory', { exact: true }).boundingBox()
    const follow = await chrome(page)
      .getByRole('button', { name: /Following/ })
      .boundingBox()
    expect(mark && follow).toBeTruthy()
    if (!mark || !follow) return
    expect(mark.x + mark.width).toBeLessThanOrEqual(box.x + 0.5)
    expect(box.x + box.width).toBeLessThanOrEqual(follow.x + 0.5)
    const status = await live.getAttribute('data-status')
    const words = { live: 'Live', degraded: 'Degraded', syncing: 'Syncing' } as const
    expect(words[status as keyof typeof words]).toBeTruthy()
    await expect(live).toHaveText(words[status as keyof typeof words])
    if (word) await expect(live).toHaveText(word)
  }

  test('the LIVE light stays in the collapsed row while a destination sheet is up (#357)', async ({
    page,
  }) => {
    await openEarth(page)
    await expect
      .poll(async () => (await chrome(page).boundingBox())?.height ?? 999)
      .toBeLessThan(80)
    await expectLiveInRow(page)
  })

  test('the LIVE light reads the open stop, the Mars planet card, in the collapsed row (#357)', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveNearFeeds(page)
    await gotoPreview(page, { craft: false, url: '/?next=1#place=mars' })
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(chrome(page)).toHaveAttribute('data-stop', 'object')
    await expect
      .poll(async () => (await chrome(page).boundingBox())?.height ?? 999)
      .toBeLessThan(80)
    await expectLiveInRow(page)
  })

  test('the LIVE light stays in the collapsed row while the Today sheet is up (#357)', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveTodayFeeds(page)
    await gotoPreview(page, { craft: false })
    await page.getByRole('button', { name: /^Today/ }).click()
    await expect(page.locator('[data-today-hub]')).toBeVisible()
    await expect
      .poll(async () => (await chrome(page).boundingBox())?.height ?? 999)
      .toBeLessThan(80)
    await expectLiveInRow(page)
    await expect(chrome(page).locator('[data-clock]')).toBeHidden()
  })
})
