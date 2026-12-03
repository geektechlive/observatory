/**
 * The orrery's guide at the home (#159; rebuilt for #383 after the flip deleted the classic
 * `/orrery/` spec). A drawer of lessons whose "Show me" buttons apply a shareable link (#108)
 * through the same path a pasted address takes. Every lesson is opened in one page, in the order
 * the guide lists them, and each must show its own subject, not just open a panel: the Jupiter
 * lesson, last, only passes if the Voyager lesson's 2012 clock was returned to now first, because
 * the moons exist only within days of today.
 *
 * Already pinned by unit tests, so not repeated: the lessons' data (`orrery-guide-lessons.test
 * .ts`), the bar (`orrery-guide-bar.test.tsx`), the sections and glossary (`orrery-guide-
 * sections.test.ts`, `orrery-glossary.test.ts`), the hint's storage rules, including a
 * localStorage that throws (`orrery-guide-hint.test.tsx`), and an inspector term's note
 * (`orrery-term.test.tsx`).
 *
 * The classic Controls sheet's own Guide button is gone at the home (`ControlRail` draws it only
 * when it is not the corner's panel, `ControlRail.tsx`: `onGuide && !corner`); the corner's Guide
 * button is covered by `chrome.spec.ts`.
 *
 * Gone too: "the subtitle still says how to slide once the chip is gone (#185)". The subtitle is
 * the orrery page's voice strip, which the home keeps in the DOM but hides (CLAUDE.md: "the orrery
 * page's hidden voice strip"); Playwright finds `voiceSub` with the text and reports it hidden.
 */
import { expect, type Page, test } from '@playwright/test'

import { clickRail, openHome } from './homeOpen'
import { moonPayload } from './moonPayload'
import { serveNeo } from './neoPayload'
import { openDetails, subjectOf } from './panelHelpers'
import { serveSats } from './satPayload'
import { OUMUAMUA_ID, serveSmallBodies } from './smallBodiesPayload'
import { offlineSun } from './swpc'
import { voyager1 } from './voyagerPayload'

test.setTimeout(120_000)

async function mockAll(page: Page) {
  await offlineSun(page)
  const payload = moonPayload()
  payload.bodies.push(voyager1() as never)
  await page.route('**/api/orrery-bodies', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'X-Data-Age': '3600' },
      body: JSON.stringify(payload),
    }),
  )
  await serveNeo(page)
  await serveSats(page)
  // The 'Oumuamua lesson opens it from the comet data (#99), loaded on demand.
  await serveSmallBodies(page, { withOumuamua: true })
}

async function openOrrery(page: Page) {
  await mockAll(page)
  await openHome(page, '/', { controls: false })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
}

/** A `t=` parameter, not the tail of `preset=`. */
const HAS_TIME = /[#&]t=/
const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const hash = (page: Page) => page.evaluate(() => window.location.hash)
const drawer = (page: Page) => page.getByRole('complementary', { name: 'Guide', exact: true })
const bar = (page: Page) => page.getByRole('complementary', { name: 'Lesson on show' })
const panel = (page: Page) => page.locator('aside[data-destination]')
const guideButton = (page: Page) => page.getByRole('button', { name: 'Guide', exact: true }).first()
const chip = (page: Page) => page.getByRole('note').filter({ hasText: 'New here?' })
const timeBar = (page: Page) => page.getByRole('group', { name: 'Simulation time' })
const subject = subjectOf

async function openGuide(page: Page) {
  await guideButton(page).click()
  await expect(drawer(page)).toBeVisible()
}

async function showLesson(page: Page, id: string) {
  await page.locator(`button[data-lesson="${id}"]`).click()
  await expect(bar(page)).toBeVisible()
}

async function backToGuide(page: Page) {
  await bar(page).getByRole('button', { name: 'Back to guide' }).click()
  await expect(drawer(page)).toBeVisible()
}

type Box = { x: number; y: number; width: number; height: number } | null

/** No shared area; a missing box counts as overlapping, so a vanished element can't pass. */
function boxesApart(a: Box, b: Box): boolean {
  if (!a || !b) return false
  return (
    a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
  )
}

test.describe('The guide (#159)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('every lesson shows its own subject, and the drawer comes back each time', async ({
    page,
  }) => {
    await openOrrery(page)
    await openGuide(page)
    await expect(page.locator('button[data-lesson]')).toHaveCount(7)

    // The first four lessons pair a preset with an object: the preset takes the camera, the
    // address carries the object as the place, and the object's card opens beside the bar (#386).

    // 1. Voyager 1 at the heliopause: paused on the day, the Heliosphere view, craft focused.
    await showLesson(page, 'voyager-1')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere')
    await expect.poll(() => hash(page)).toContain('place=naif:-31')
    await expect.poll(() => hash(page)).toContain('t=2012-08-25T00:00:00Z')
    await expect(subject(page, 'Voyager 1')).toBeVisible({ timeout: 30_000 })
    // The drawer collapsed to a bar, and the card sits clear of it.
    await expect(drawer(page)).toBeHidden()
    expect(boxesApart(await panel(page).boundingBox(), await bar(page).boundingBox())).toBe(true)

    // 2. L1: back to now (no date in the link), the Earth frame opened on the marker.
    await backToGuide(page)
    await showLesson(page, 'l1')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'earth')
    await expect.poll(() => hash(page)).toContain('place=L1')
    await expect.poll(() => hash(page)).not.toMatch(HAS_TIME)
    await expect(subject(page, 'L1')).toBeVisible({ timeout: 30_000 })
    await expect
      .poll(async () => Number((await canvas(page).getAttribute('data-orrery-earth-frame')) ?? 0))
      .toBeGreaterThan(0)

    // 3. The closest asteroid pass in the data: TA1 here, at the moment of the pass.
    await backToGuide(page)
    await showLesson(page, 'closest-asteroid')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'earth')
    await expect.poll(() => hash(page)).toContain('place=sb:2026%20TA1')
    await expect.poll(() => hash(page)).toMatch(HAS_TIME)
    await expect(subject(page, /2026 TA1/)).toBeVisible({ timeout: 30_000 })

    // 4. Mars: opposition day, the Inner view.
    await backToGuide(page)
    await showLesson(page, 'mars-retrograde')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'inner')
    await expect.poll(() => hash(page)).toContain('place=mars')
    await expect.poll(() => hash(page)).toContain('t=2025-01-16T00:00:00Z')
    await expect(subject(page, 'Mars')).toBeVisible({ timeout: 30_000 })

    // 5. The geostationary ring: the Earth orbit view, the satellites drawn at full strength.
    await backToGuide(page)
    await showLesson(page, 'geostationary')
    await expect(canvas(page)).toHaveAttribute('data-orrery-sat-mode', 'points', {
      timeout: 30_000,
    })

    // 6. 'Oumuamua: the comet data loads on demand, its switch comes on, and it is focused
    // on its perihelion day, drawn once (#99).
    await backToGuide(page)
    await showLesson(page, 'oumuamua')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', OUMUAMUA_ID, {
      timeout: 30_000,
    })
    await expect(panel(page)).toBeVisible({ timeout: 30_000 })
    await expect(canvas(page)).toHaveAttribute('data-orrery-lookup', '')
    await expect.poll(() => hash(page)).toContain('t=2017-09-09T12:00:00Z')

    // 7. Jupiter's moons: only drawn if the clock really went back to now.
    await backToGuide(page)
    await showLesson(page, 'jupiter-moons')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Jupiter', { timeout: 30_000 })
    await expect(subject(page, 'Jupiter')).toBeVisible({ timeout: 30_000 })
    await expect
      .poll(async () =>
        ((await canvas(page).getAttribute('data-orrery-moons')) ?? '').split(',').sort(),
      )
      .toEqual(['Callisto', 'Europa', 'Ganymede', 'Io'])
    await expect(page.locator('[data-orrery-nodata]')).toHaveCount(0)
    await expect.poll(() => hash(page)).not.toMatch(HAS_TIME)
  })

  // A lesson with a preset and an object opens the object's card: the preset's flight ends on
  // the pick, so the card's landing arrives (#386).
  test('a lesson with a preset opens the object’s card (#386)', async ({ page }) => {
    await openOrrery(page)
    await openGuide(page)
    await showLesson(page, 'voyager-1')
    await expect(subject(page, 'Voyager 1')).toBeVisible({ timeout: 30_000 })
    await backToGuide(page)
    await showLesson(page, 'l1')
    await expect(subject(page, 'L1')).toBeVisible({ timeout: 30_000 })
    await backToGuide(page)
    await showLesson(page, 'closest-asteroid')
    await expect(subject(page, /2026 TA1/)).toBeVisible({ timeout: 30_000 })
    await backToGuide(page)
    await showLesson(page, 'mars-retrograde')
    await expect(subject(page, 'Mars')).toBeVisible({ timeout: 30_000 })
  })

  test('a lesson’s Play at button plays at the speed its tip asks for; Show me works again after the camera has moved', async ({
    page,
  }) => {
    await openOrrery(page)
    await openGuide(page)
    await showLesson(page, 'voyager-1')
    const rate = page.getByRole('group', { name: 'Playback rate' })
    await bar(page).getByRole('button', { name: 'Play at 1 day/s' }).click()
    await expect(rate.getByRole('button', { name: '1 day/s' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
    // The address keeps the lesson's link: no rate is written into it.
    expect(await hash(page)).not.toMatch(/rate=/)
    // A lesson with no rate in its tip offers no button.
    await backToGuide(page)
    await showLesson(page, 'l1')
    await expect(bar(page).getByRole('button', { name: /^Play at/ })).toHaveCount(0)

    await backToGuide(page)
    await showLesson(page, 'jupiter-moons')
    const moons = async () =>
      ((await canvas(page).getAttribute('data-orrery-moons')) ?? '').split(',').filter(Boolean)
    await expect.poll(moons, { timeout: 30_000 }).toHaveLength(4)
    // Zoom far out: the moons are hidden when the planet is a dot.
    await clickRail(page, 'Outer')
    await expect.poll(moons).toHaveLength(0)
    // The address still names Jupiter, so a hash edit would not fire; Show me must.
    await openGuide(page)
    await showLesson(page, 'jupiter-moons')
    await expect.poll(moons).toHaveLength(4)
  })

  test('Esc closes the guide and returns focus to the Guide button; in the Find box it only dismisses the suggestions', async ({
    page,
  }) => {
    await openOrrery(page)
    await openGuide(page)
    const find = page.getByRole('combobox', { name: /find/i })
    await find.fill('mar')
    await expect(page.getByRole('listbox')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('listbox')).toHaveCount(0)
    await expect(drawer(page)).toBeVisible()
    await drawer(page).getByRole('heading', { name: 'Guide', level: 2 }).focus()
    await page.keyboard.press('Escape')
    await expect(drawer(page)).toHaveCount(0)
    await expect(guideButton(page)).toBeFocused()
  })

  test('the reference sections open, and the glossary lists the terms; an inspector term defines itself', async ({
    page,
  }) => {
    await openOrrery(page)
    await openGuide(page)
    await drawer(page).getByText('Where the data comes from').click()
    await expect(drawer(page).getByRole('link', { name: 'JPL Horizons' })).toBeVisible()
    await drawer(page).getByText('Glossary', { exact: true }).click()
    await expect(drawer(page).getByText('Heliopause', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await page.evaluate(() => {
      window.location.hash = '#place=naif:-31&tab=now'
    })
    await expect(subject(page, 'Voyager 1')).toBeVisible({ timeout: 30_000 })
    // The term is in the card's "Details and sources" fold (the lead line's own "Light time" is a
    // label, not a term).
    await openDetails(page)
    await panel(page).getByRole('button', { name: 'Light time' }).click()
    await expect(panel(page).getByRole('note')).toContainText('How long light')
  })

  test('the first-visit hint shows once, never as a modal, clear of the time bar, and stays gone once dismissed', async ({
    page,
  }) => {
    await openOrrery(page)
    await expect(chip(page)).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(chip(page)).toContainText('Right-drag to slide')
    expect(boxesApart(await chip(page).boundingBox(), await timeBar(page).boundingBox())).toBe(true)
    await chip(page)
      .getByRole('button', { name: /dismiss/i })
      .click()
    await expect(chip(page)).toHaveCount(0)
    await page.reload()
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
      timeout: 30_000,
    })
    await expect(chip(page)).toHaveCount(0)
  })

  test('opening the guide from the hint retires it', async ({ page }) => {
    await openOrrery(page)
    await page.getByRole('button', { name: 'Open the guide' }).click()
    await expect(drawer(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await page.reload()
    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
      timeout: 30_000,
    })
    await expect(page.getByRole('button', { name: 'Open the guide' })).toHaveCount(0)
  })
})

test.describe('The guide on a phone (#159)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the hint gives the touch gestures and fits, clear of the time bar and Controls', async ({
    page,
  }) => {
    await openOrrery(page)
    await expect(chip(page)).toContainText('Two fingers slide')
    const box = await chip(page).boundingBox()
    expect((box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 999) <= 390).toBe(true)
    expect(boxesApart(box, await timeBar(page).boundingBox())).toBe(true)
    expect(
      boxesApart(box, await page.getByRole('button', { name: 'Controls' }).boundingBox()),
    ).toBe(true)
  })

  test('the guide opens as a sheet with no sideways scroll, and a lesson collapses it to a bar kept clear of the panel and the notices', async ({
    page,
  }) => {
    await openOrrery(page)
    const noSideways = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    expect(await noSideways()).toBe(true)

    await page.getByRole('button', { name: 'Open the guide' }).click()
    await expect(drawer(page)).toBeVisible()
    expect(await noSideways()).toBe(true)
    const sheet = await drawer(page).boundingBox()
    expect((sheet?.x ?? -1) >= 0 && (sheet?.x ?? 0) + (sheet?.width ?? 999) <= 390).toBe(true)

    // On 25 August 2012 the moons have no data: the stage says so during the lesson too (#164).
    await showLesson(page, 'voyager-1')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere')
    expect(await noSideways()).toBe(true)
    const strip = await bar(page).boundingBox()
    expect((strip?.x ?? -1) >= 0 && (strip?.x ?? 0) + (strip?.width ?? 999) <= 390).toBe(true)
    const notice = page.locator('[data-orrery-nodata]')
    await expect(notice).toContainText('no data for this date')
    // All of it is readable: nothing clipped.
    await expect(notice).toContainText('Positions are never extrapolated.')
    expect(await notice.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
    // The camera settles before the boxes are judged: the refit after the bar arrives is a flight.
    await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
      timeout: 15_000,
    })
    // Under the bar, not on top of it; and the card (open, #386) clear of the bar and the notice.
    const apart = (a: Box, b: Box) =>
      !a || !b || a.y + a.height <= b.y + 4 || b.y + b.height <= a.y + 4
    expect(apart(await notice.boundingBox(), await bar(page).boundingBox())).toBe(true)
    await expect(subject(page, 'Voyager 1')).toBeVisible({ timeout: 30_000 })
    expect(boxesApart(await panel(page).boundingBox(), await bar(page).boundingBox())).toBe(true)
    expect(boxesApart(await panel(page).boundingBox(), await notice.boundingBox())).toBe(true)

    await backToGuide(page)
    await drawer(page).getByRole('button', { name: 'Close' }).click()
    await expect(drawer(page)).toHaveCount(0)
  })
})
