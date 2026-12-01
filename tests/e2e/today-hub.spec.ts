/**
 * The Today hub on home, the news pulse and the Deep Space Network lines (#287, ADR 0040), behind
 * the `?next=1` preview. The hub lists what changed and flies to what you pick; it sits over the
 * orrery's stage on a wide screen and under it on a phone; it is gone while a place is open. The
 * pulse is the only looping motion and stops under reduced motion and in a hidden tab. The lines run
 * from Earth to each craft the Deep Space Network is in contact with. The classic pages are as they
 * were and fetch none of the new files.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview, orreryCanvas } from './openingPayload'
import { offlineSun } from './swpc'
import {
  APOD_CREDIT,
  APOD_TITLE,
  dsnXml,
  LAUNCH_NAME,
  NEWS_TITLE,
  serveTodayFeeds,
} from './todayPayload'

test.setTimeout(120_000)

const hub = (page: Page) => page.locator('[data-today-hub]')
const panel = (page: Page) => page.locator('aside[data-destination]')
const hash = (page: Page) => page.evaluate(() => window.location.hash)
const row = (page: Page, name: RegExp) => hub(page).getByRole('button', { name })

async function open(page: Page, url = '/?next=1'): Promise<void> {
  await offlineSun(page)
  await serveTodayFeeds(page)
  await gotoPreview(page, { craft: false, url })
}

test.describe('home at 1440 px (a browser in Auckland)', () => {
  // Auckland is UTC+13 in November: a time read as local instead of UTC would be a day off.
  test.use({ viewport: { width: 1440, height: 900 }, timezoneId: 'Pacific/Auckland' })

  test('the hub lists what changed over the stage, with its four tabs and its sources credited', async ({
    page,
  }) => {
    await open(page)
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    await expect(hub(page)).toHaveAttribute('data-placement', 'stage')
    await expect(hub(page).getByRole('heading', { name: 'Today' })).toBeVisible()
    await expect(hub(page).getByRole('tab')).toHaveText([
      'Today',
      'Launches',
      'News',
      'Picture of the day',
    ])
    // The sources it reads, as rows: a hazard quake, a close pass, the week's re-entries, a flare.
    await expect(row(page, /Strongest quake/)).toBeVisible({ timeout: 30_000 })
    await expect(row(page, /Strongest quake/)).toHaveAttribute('data-hazard', '')
    await expect(row(page, /Asteroid 2026 TA1 (passes|passed)/)).toBeVisible()
    await expect(row(page, /Re-entries due this week/)).toBeVisible()
    await expect(row(page, /Solar flare/)).toContainText('M2.3')
    // A re-entry's time is UTC, the same in this browser's zone.
    await expect(row(page, /Re-entries due this week/)).toContainText(
      /\d{1,2} [A-Z][a-z]{2} \d{2}:\d{2} UTC/,
    )
    await expect(hub(page)).toContainText('Space-Track.org')
    // The hazard comes first, then what is coming up.
    const titles = await hub(page).locator('ol li button').allTextContents()
    expect(titles[0]).toContain('Strongest quake')
  })

  test('it sits clear of the stage’s Guide button and of the time bar, and left of the middle', async ({
    page,
  }) => {
    await open(page)
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    const box = await hub(page).boundingBox()
    // The stage's own Guide button is the last "Guide" (the control rail has one too).
    const guide = await page
      .getByRole('button', { name: 'Guide', exact: true })
      .last()
      .boundingBox()
    const bar = await page.getByRole('button', { name: 'Now', exact: true }).boundingBox()
    expect(box).not.toBeNull()
    expect(guide).not.toBeNull()
    expect(bar).not.toBeNull()
    if (!box || !guide || !bar) return
    expect(box.y).toBeGreaterThanOrEqual(guide.y + guide.height)
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y)
    expect(box.x + box.width).toBeLessThan(720)
  })

  test('picking a row flies to the place it names: the quake goes to Earth’s Quakes tab', async ({
    page,
  }) => {
    await open(page)
    await row(page, /Strongest quake/).click()
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(panel(page)).toHaveAttribute('data-stop', 'earth')
    await expect(panel(page)).toHaveAttribute('data-tab', 'quakes')
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-focus', 'Earth')
    await expect.poll(() => hash(page)).toBe('#place=earth&tab=quakes')
    // A destination panel and the hub are never open together.
    await expect(hub(page)).toHaveCount(0)
  })

  test('Back from a pick returns to home with the hub, and Close does too', async ({ page }) => {
    await open(page)
    await row(page, /Strongest quake/).click()
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await panel(page).getByRole('button', { name: 'Back out to the solar system' }).click()
    await expect(panel(page)).toHaveCount(0)
    await expect(hub(page)).toBeVisible()
    await expect.poll(() => hash(page)).toBe('')
    await row(page, /Asteroid 2026 TA1 (passes|passed)/).click()
    await expect(panel(page)).toHaveAttribute('data-stop', 'near-earth', { timeout: 60_000 })
    await page.goBack()
    await expect(panel(page)).toHaveCount(0)
    await expect(hub(page)).toBeVisible()
  })

  test('a place in the address opens no hub', async ({ page }) => {
    await open(page, '/?next=1#place=moon')
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(hub(page)).toHaveCount(0)
  })

  test('Launches, News and Picture of the day each open their own panel, with the credit and copyright line', async ({
    page,
  }) => {
    await open(page)
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    await hub(page).getByRole('tab', { name: 'Launches' }).click()
    await expect(hub(page)).toContainText(LAUNCH_NAME, { timeout: 30_000 })
    await hub(page).getByRole('tab', { name: 'News' }).click()
    const link = hub(page).getByRole('link', { name: new RegExp(NEWS_TITLE) })
    await expect(link).toBeVisible({ timeout: 30_000 })
    await expect(link).toHaveAttribute('href', 'https://example.com/news/1')
    await expect(link).toHaveAttribute('rel', /noopener/)
    await hub(page).getByRole('tab', { name: 'Picture of the day' }).click()
    await expect(hub(page)).toContainText(APOD_TITLE, { timeout: 30_000 })
    await expect(hub(page)).toContainText(`© ${APOD_CREDIT}`)
    await expect(hub(page).getByRole('button', { name: /View full-size/ })).toBeVisible()
    // The tab is the hub's own: the address does not carry it.
    expect(await hash(page)).toBe('')
  })

  test('the hub’s tabs move with the arrow keys, as a stop’s do', async ({ page }) => {
    await open(page)
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    await hub(page).getByRole('tab', { name: 'Today' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(hub(page).getByRole('tab', { name: 'Launches' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await page.keyboard.press('End')
    await expect(hub(page).getByRole('tab', { name: 'Picture of the day' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })
})

test.describe('the news pulse (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('rings the objects with news, and is the only thing that keeps the loop running at rest', async ({
    page,
  }) => {
    await open(page)
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    // The quake is M6.4 an hour ago and the close pass is within a day: both are news.
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', /Earth/, {
      timeout: 30_000,
    })
    // Hold the drift, which is the other thing that loops: the pulse alone keeps frames coming.
    await page.keyboard.press('Shift')
    const draws = () => orreryCanvas(page).getAttribute('data-orrery-draws').then(Number)
    const before = await draws()
    await page.waitForTimeout(1500)
    expect(await draws()).toBeGreaterThan(before + 5)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'true')
  })

  test('stops when the tab is hidden, and starts again when it is shown', async ({ page }) => {
    await open(page)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', /Earth/, {
      timeout: 60_000,
    })
    await page.keyboard.press('Shift')
    const setVisibility = (state: 'hidden' | 'visible') =>
      page.evaluate((s) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s })
        document.dispatchEvent(new Event('visibilitychange'))
      }, state)
    await setVisibility('hidden')
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', '', { timeout: 10_000 })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
      timeout: 10_000,
    })
    const settled = Number(await orreryCanvas(page).getAttribute('data-orrery-draws'))
    await page.waitForTimeout(1000)
    // The 1x clock still wakes the renderer once a second; the pulse's 30 a second is what stops.
    expect(
      Number(await orreryCanvas(page).getAttribute('data-orrery-draws')) - settled,
    ).toBeLessThanOrEqual(2)
    await setVisibility('visible')
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', /Earth/, {
      timeout: 10_000,
    })
  })

  test('no pulse while a place is open, so a stop’s own view is not ringed', async ({ page }) => {
    await open(page)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', /Earth/, {
      timeout: 60_000,
    })
    await row(page, /Asteroid 2026 TA1 (passes|passed)/).click()
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(orreryCanvas(page)).not.toHaveAttribute('data-orrery-news', /.+/)
  })
})

test.describe('reduced motion (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })

  test('has no pulse and nothing loops, though the hub and the lines are all there', async ({
    page,
  }) => {
    await open(page)
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', '', { timeout: 30_000 })
    // Lines are still, and the contact is still true, so they stay.
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-dsn', /naif:-31/, {
      timeout: 30_000,
    })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
      timeout: 30_000,
    })
    // A feed that lands after the loop went quiet is one more draw; let those finish first.
    await page.waitForTimeout(2000)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-animating', 'false')
    const before = Number(await orreryCanvas(page).getAttribute('data-orrery-draws'))
    await page.waitForTimeout(1500)
    // The 1x clock still wakes the renderer once a second (a draw or two); nothing loops.
    expect(
      Number(await orreryCanvas(page).getAttribute('data-orrery-draws')) - before,
    ).toBeLessThanOrEqual(3)
  })
})

test.describe('the Deep Space Network lines (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('run from Earth to each craft in contact that the orrery draws', async ({ page }) => {
    await open(page)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-dsn', 'naif:-31,naif:-32', {
      timeout: 60_000,
    })
  })

  test('are absent when the network is idle, and go when the clock leaves the present', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveTodayFeeds(page, { dsn: [] })
    await gotoPreview(page, { craft: false })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-news', /Earth/, {
      timeout: 60_000,
    })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-dsn', '')
  })

  test('draw only at the present: pausing the clock away from now removes them', async ({
    page,
  }) => {
    await open(page)
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-dsn', /naif:-31/, {
      timeout: 60_000,
    })
    // 1 day per second: no longer the present.
    await page.getByRole('button', { name: 'day/s' }).click()
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-dsn', '', { timeout: 15_000 })
  })

  test('update when the contact changes, with no reload', async ({ page }) => {
    let contacts: readonly (readonly [string, string])[] = [['VGR1', '-31']]
    await offlineSun(page)
    await serveTodayFeeds(page)
    // Registered after the helper's, so it answers first.
    await page.route('https://eyes.nasa.gov/dsn/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/xml', body: dsnXml(contacts) }),
    )
    await gotoPreview(page, { craft: false })
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-dsn', 'naif:-31', {
      timeout: 60_000,
    })
    contacts = [['VGR2', '-32']]
    // The page polls DSN every 15 s.
    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-dsn', 'naif:-32', {
      timeout: 40_000,
    })
  })
})

test.describe('a phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  const handle = (page: Page) => page.getByRole('button', { name: /^Today/ })

  test('the hub is a handle at the foot of the stage, above the time bar, and a tap raises it as a sheet', async ({
    page,
  }) => {
    await open(page)
    await expect(handle(page)).toBeVisible({ timeout: 60_000 })
    await expect(handle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(hub(page)).toHaveCount(0)
    // Nothing is one scroll away any more: no page scroll, no block under the stage.
    await expect(page.locator('[data-today-dock]')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
      844 + 70,
    )
    const stage = await orreryCanvas(page).boundingBox()
    const bar = await page.getByRole('group', { name: 'Simulation time' }).boundingBox()
    const grab = await handle(page).boundingBox()
    expect(stage && bar && grab).toBeTruthy()
    if (!stage || !bar || !grab) return
    // Above the time bar, not covering it, inside the stage and the width of the page; 44 px tall.
    expect(grab.y + grab.height).toBeLessThanOrEqual(bar.y + 0.5)
    expect(grab.y).toBeGreaterThan(stage.y)
    expect(grab.x).toBeGreaterThanOrEqual(0)
    expect(grab.x + grab.width).toBeLessThanOrEqual(390.5)
    expect(grab.height).toBeGreaterThanOrEqual(44)
    // A tap raises the hub as a sheet over most of the screen, with focus inside it.
    await handle(page).click()
    await expect(handle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(hub(page)).toBeVisible()
    await expect(hub(page)).toHaveAttribute('data-placement', 'sheet')
    const sheet = await hub(page).boundingBox()
    expect((sheet?.height ?? 0) + 44).toBeGreaterThan(844 * 0.6)
    expect((sheet?.x ?? -1) + (sheet?.width ?? 0)).toBeLessThanOrEqual(390.5)
    expect(
      await page.evaluate(() =>
        document.querySelector('[data-today-hub]')?.contains(document.activeElement),
      ),
    ).toBe(true)
    // A row is a 44 px target.
    const rowBox = await hub(page).locator('ol li button').first().boundingBox()
    expect(rowBox?.height ?? 0).toBeGreaterThanOrEqual(44)
    // Escape lowers it and returns focus to the handle; tapping the handle again does the same.
    await page.keyboard.press('Escape')
    await expect(hub(page)).toHaveCount(0)
    await expect(handle(page)).toBeFocused()
    await handle(page).click()
    await expect(hub(page)).toBeVisible()
    await handle(page).click()
    await expect(hub(page)).toHaveCount(0)
  })

  test('the first visit’s "New here?" note sits above the handle, not under it', async ({
    page,
  }) => {
    await open(page)
    await expect(handle(page)).toBeVisible({ timeout: 60_000 })
    const note = await page.getByRole('note').first().boundingBox()
    const grab = await handle(page).boundingBox()
    if (note && grab) expect(note.y + note.height).toBeLessThanOrEqual(grab.y + 0.5)
  })

  test('picking a row on a phone opens the stop as the bottom sheet, and the hub goes', async ({
    page,
  }) => {
    await open(page)
    await handle(page).click()
    await row(page, /Strongest quake/).click()
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(panel(page)).toHaveAttribute('data-stop', 'earth')
    await expect(hub(page)).toHaveCount(0)
  })
})

const expandButton = (page: Page) => hub(page).getByRole('button', { name: 'Expand' })
const collapseButton = (page: Page) => hub(page).getByRole('button', { name: 'Collapse' })
const newsLinks = (page: Page) => hub(page).locator('ol li a')

async function openNews(page: Page): Promise<void> {
  await hub(page).getByRole('tab', { name: 'News' }).click()
  await expect(newsLinks(page).first()).toBeVisible({ timeout: 30_000 })
}

test.describe('the hub’s Expand at 1440 px (#309)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('lists all eight news articles, stays clear of the time bar and the note, and Escape collapses it', async ({
    page,
  }) => {
    await open(page)
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    await openNews(page)
    await expect(newsLinks(page)).toHaveCount(7)

    await expandButton(page).click()

    await expect(newsLinks(page)).toHaveCount(8)
    await expect(hub(page)).toHaveAttribute('data-expanded', '')
    const box = await hub(page).boundingBox()
    const bar = await page.getByRole('button', { name: 'Now', exact: true }).boundingBox()
    const note = page.getByRole('note').filter({ hasText: 'New here?' })
    await expect(note).toBeVisible()
    const noteBox = await note.boundingBox()
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(bar?.y ?? 0)
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(noteBox?.y ?? 0)

    await page.keyboard.press('Escape')

    await expect(hub(page)).not.toHaveAttribute('data-expanded', '')
    await expect(newsLinks(page)).toHaveCount(7)
    await expect(expandButton(page)).toBeFocused()
  })

  test('About opened over an expanded hub takes the first Escape, and the hub stays expanded', async ({
    page,
  }) => {
    await open(page)
    await expect(hub(page)).toBeVisible({ timeout: 60_000 })
    await expandButton(page).click()
    await expect(collapseButton(page)).toBeVisible()
    await page.getByRole('button', { name: 'About' }).click()
    const dialog = page.getByRole('dialog', { name: 'About' })
    await expect(dialog).toBeVisible()
    // The dialog moves focus in and attaches its keys together: wait for it before pressing.
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()

    await page.keyboard.press('Escape')

    await expect(dialog).toHaveCount(0)
    await expect(hub(page)).toHaveAttribute('data-expanded', '')
  })
})

test.describe('the hub’s Expand on a phone (#309)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the expanded sheet keeps the scale badge visible; Escape collapses, then lowers the sheet', async ({
    page,
  }) => {
    await open(page)
    const handle = page.getByRole('button', { name: /^Today/ })
    await expect(handle).toBeVisible({ timeout: 60_000 })
    await handle.click()
    await expect(hub(page)).toBeVisible()
    await openNews(page)
    await expandButton(page).click()
    await expect(newsLinks(page)).toHaveCount(8)

    // The badge is the marker that the orrery is not to scale: the sheet may not cover it.
    const badge = page.locator('[data-orrery-badge]')
    await expect(badge).toBeVisible()
    const badgeBox = await badge.boundingBox()
    const sheetBox = await page.locator('[data-today-sheet]').boundingBox()
    expect((badgeBox?.y ?? 0) + (badgeBox?.height ?? 0)).toBeLessThanOrEqual(sheetBox?.y ?? 0)

    await page.keyboard.press('Escape')
    await expect(hub(page)).not.toHaveAttribute('data-expanded', '')
    await expect(hub(page)).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(hub(page)).toHaveCount(0)
    await expect(handle).toBeFocused()
  })
})

test.describe('the classic pages are as they were', () => {
  // The new chunks, and the preview's own (NextHome holds the hub and, since #288, the corner chrome;
  // AboutPanel is opened from it): a classic page loads none.
  const NEW_FILES =
    /\/(TodayScene|TodayTab|NewsTab|PictureTab|NextHome|AboutPanel)-[\w-]+\.(js|css)/

  for (const [name, url] of [
    ['the default home', '/'],
    ['/orrery/', '/orrery/'],
    ['/sun/', '/sun/'],
    ['/sky/', '/sky/'],
    ['/orbit/', '/orbit/'],
  ] as const) {
    test(`${name} has no hub, no scene layer and fetches none of the new files`, async ({
      page,
    }) => {
      const files: string[] = []
      page.on('request', (req) => {
        if (NEW_FILES.test(req.url())) files.push(req.url())
      })
      await offlineSun(page)
      await serveTodayFeeds(page)
      await page.goto(url)
      await page.waitForLoadState('networkidle', { timeout: 60_000 })
      await page.waitForTimeout(1500)
      await expect(hub(page)).toHaveCount(0)
      expect(files).toEqual([])
      const canvas = page.locator('canvas[data-orrery-webgl]')
      if ((await canvas.count()) > 0) {
        await expect(canvas).not.toHaveAttribute('data-orrery-news', /.*/)
        await expect(canvas).not.toHaveAttribute('data-orrery-dsn', /.*/)
      }
    })
  }
})
