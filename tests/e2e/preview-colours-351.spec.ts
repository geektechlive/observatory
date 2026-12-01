/**
 * Cyan is for spacecraft and telemetry only (look A, #351). The console panels the stops reuse
 * draw cyan and green for choices and "all is well": a miss distance, the next Moon phase, a B
 * flare, an elongation, a low aftershock chance, a selected wavelength. This opens each affected
 * tab with real payloads and walks every element of the tab panel: none may be drawn in the
 * site's cyan or green (resolved in the page from the classic tokens), whatever the colour
 * property it arrives by (text, border, background, an SVG fill or stroke).
 */
import { expect, type Page, test } from '@playwright/test'

import { serveNearFeeds } from './nearPayload'
import { gotoPreview } from './openingPayload'
import { serveSunFeeds } from './sunPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)
test.use({ viewport: { width: 1440, height: 900 } })

const panel = (page: Page) => page.locator('aside[data-destination]')
const body = (page: Page) => panel(page).getByRole('tabpanel')

/** The elements of the tab panel drawn in the classic cyan or green, as `tag.class: property`. */
async function offenders(page: Page): Promise<string[]> {
  return body(page).evaluate((root) => {
    // The reference colours come from the page's own tokens, read where no preview wrapper is.
    const reference = new Set<string>()
    for (const token of ['--signal', '--signal-2', '--terminal', '--green', '--cyan']) {
      const probe = document.createElement('i')
      probe.style.color = `var(${token})`
      document.body.append(probe)
      reference.add(getComputedStyle(probe).color)
      probe.remove()
    }
    const found: string[] = []
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const s = getComputedStyle(el)
      const colours: [string, string][] = [
        ['color', s.color],
        ['border-top', s.borderTopColor],
        ['border-bottom', s.borderBottomColor],
        ['border-left', s.borderLeftColor],
        ['border-right', s.borderRightColor],
        ['background', s.backgroundColor],
        ['outline', s.outlineColor],
        ['fill', s.fill],
        ['stroke', s.stroke],
      ]
      for (const [property, value] of colours) {
        if (reference.has(value)) {
          found.push(`${el.tagName.toLowerCase()}.${String(el.getAttribute('class'))}: ${property}`)
        }
      }
    }
    return found
  })
}

async function stubPlanetsAndMoon(page: Page): Promise<void> {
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
  // A next phase, which the console draws as a link-coloured line under the Moon.
  await page.route('**/api/sun-moon*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        date: new Date().toISOString().slice(0, 10),
        tz: 0,
        lat: 51.5,
        lon: 0,
        curPhase: 'Waning Gibbous',
        fracIllum: 87,
        closestPhase: { phase: 'Last Quarter', date: 'Dec 5', time: '12:00' },
        sun: {
          rise: '07:00',
          set: '16:00',
          transit: '11:30',
          civilBegin: '06:30',
          civilEnd: '16:30',
        },
        moon: { rise: '20:12', set: null },
        updatedAt: new Date().toISOString(),
      }),
    }),
  )
}

test('Earth Tonight: the Moon’s next phase and the planets’ elongations are not cyan or green', async ({
  page,
}) => {
  await offlineSun(page)
  await serveNearFeeds(page, {})
  await stubPlanetsAndMoon(page)
  await gotoPreview(page, { url: '/?next=1#place=earth&tab=tonight' })
  await expect(panel(page)).toBeVisible({ timeout: 60_000 })
  await expect(body(page)).toContainText('Last Quarter', { timeout: 30_000 })
  await expect(body(page)).toContainText('Venus', { timeout: 30_000 })

  expect(await offenders(page)).toEqual([])
})

test('Near Earth approaches: the miss distances are not cyan', async ({ page }) => {
  await offlineSun(page)
  await serveNearFeeds(page, {})
  await gotoPreview(page, { craft: false, url: '/?next=1#place=near-earth&tab=approaches' })
  await expect(body(page).getByRole('table').first()).toBeVisible({ timeout: 60_000 })

  expect(await offenders(page)).toEqual([])
})

test('Sun Now, expanded: the flare class and the selected wavelength are not green or cyan or amber-outlined', async ({
  page,
}) => {
  await offlineSun(page)
  await serveSunFeeds(page)
  await gotoPreview(page, { craft: false, url: '/?next=1#place=sun' })
  await expect(panel(page)).toBeVisible({ timeout: 60_000 })
  await panel(page).getByRole('button', { name: 'Expand' }).click()
  await expect(body(page).getByRole('group', { name: 'Wavelength' })).toBeVisible({
    timeout: 30_000,
  })

  expect(await offenders(page)).toEqual([])
})

test('Earth Quakes, expanded: the aftershock odds are not green or cyan', async ({ page }) => {
  await offlineSun(page)
  await serveNearFeeds(page, {})
  await gotoPreview(page, { craft: false, url: '/?next=1#place=earth&tab=quakes' })
  await expect(panel(page)).toBeVisible({ timeout: 60_000 })
  await panel(page).getByRole('button', { name: 'Expand' }).click()
  await expect(body(page)).toContainText('Aftershock', { timeout: 30_000 })

  expect(await offenders(page)).toEqual([])
})
