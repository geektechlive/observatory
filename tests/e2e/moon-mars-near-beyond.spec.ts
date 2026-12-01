/**
 * The Moon, Mars, Near Earth and Beyond stops, and the card for every other object (#286, ADR
 * 0040), behind the `?next=1` preview. Each opens with its tabs, Expand shows the lists in full, the
 * camera arrives by the setting for that stop, and times read the same in a browser that is not at
 * UTC. The classic `/orrery/`, `/sky/` and `/` stay as they were and fetch none of the stops' chunks.
 */
import { expect, type Page, test } from '@playwright/test'

import {
  EXOPLANET_COUNT,
  FIREBALL_COUNT,
  type MarsFeed,
  NEO_WEEK,
  SENTRY_COUNT,
  serveNearFeeds,
} from './nearPayload'
import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const panel = (page: Page) => page.locator('aside[data-destination]')
const body = (page: Page) => panel(page).getByRole('tabpanel')
const hash = (page: Page) => page.evaluate(() => window.location.hash)
const expand = (page: Page) => panel(page).getByRole('button', { name: 'Expand' })

async function open(page: Page, place: string, tab = '', mars?: MarsFeed): Promise<void> {
  await offlineSun(page)
  await serveNearFeeds(page, mars === undefined ? {} : { mars })
  await gotoPreview(page, {
    craft: false,
    url: `/?next=1#place=${place}${tab ? `&tab=${tab}` : ''}`,
  })
  await expect(panel(page)).toBeVisible({ timeout: 60_000 })
}

test.describe('the four stops (1440 px, a browser in Auckland)', () => {
  // Auckland is UTC+13 in November: a zone-less UTC time read as local would be a day off.
  test.use({ viewport: { width: 1440, height: 900 }, timezoneId: 'Pacific/Auckland' })

  test('#place=moon opens the Moon: phase, rise and set, next phases, and the camera on the Earth-Moon frame', async ({
    page,
  }) => {
    await open(page, 'moon')
    await expect(panel(page)).toHaveAttribute('data-stop', 'moon')
    await expect(panel(page).getByRole('tab')).toHaveText(['Now', 'Next phases'])
    await expect(panel(page).getByRole('heading', { name: 'Moon' })).toBeVisible()
    await expect(body(page)).toContainText('87%', { timeout: 30_000 })
    await expect(body(page)).toContainText('Waning Gibbous')
    await expect(body(page).getByLabel('Moonrise and moonset')).toContainText('20:12')
    // The card for the Moon is last in Now, so nothing it said is lost.
    await expect(body(page)).toContainText('Drawn in the Earth frame')
    // The camera arrives at the Earth-Moon frame, not at a flight to a speck.
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'earth')
    await expect.poll(() => hash(page)).toBe('#place=naif:301&tab=now')
  })

  test('the Moon lists four next phases in the visitor’s own time, and twelve in Expand', async ({
    page,
  }) => {
    await open(page, 'moon', 'phases')
    await expect(body(page).getByRole('listitem')).toHaveCount(4)
    const first = await body(page).getByRole('listitem').first().textContent()
    expect(first).toMatch(
      /(New Moon|First Quarter|Full Moon|Last Quarter)\s*[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}, \d{2}:\d{2}/,
    )
    await expand(page).click()
    await expect(body(page).getByRole('listitem')).toHaveCount(12)
  })

  test('the Moon says so when USNO does not answer, and still names the next phase', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveNearFeeds(page)
    await page.route('**/api/sun-moon*', (route) =>
      route.fulfill({ status: 503, contentType: 'text/plain', body: 'test' }),
    )
    await gotoPreview(page, { craft: false, url: '/?next=1#place=moon' })
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(body(page)).toContainText('USNO service is not answering', { timeout: 60_000 })
    await expect(body(page)).toContainText('The next phase is')
  })

  test('#place=mars opens Mars on its weather, with the reading’s own date and age, and the camera flies in', async ({
    page,
  }) => {
    await open(page, 'mars')
    await expect(panel(page)).toHaveAttribute('data-stop', 'mars')
    await expect(panel(page).getByRole('tab')).toHaveText(['Weather', 'Now'])
    await expect(body(page)).toContainText('Sol 4,995', { timeout: 30_000 })
    await expect(body(page)).toContainText('(96 days ago)')
    await expect(body(page)).toContainText('not today’s weather')
    await expect(body(page)).toContainText('-5°C')
    // Sunrise and sunset are Mars solar time, labelled so, and not shifted by this browser's zone.
    const sun = body(page).locator('[data-lead]')
    await expect(sun).toContainText('06:46')
    await expect(sun).toContainText('18:51')
    // The high and low are the panel's, once: the lead does not say them again (#350).
    await expect(sun).not.toContainText('°C')
    await expect(body(page)).toContainText('Mars local solar time')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Mars')
    await expect.poll(() => hash(page)).toBe('#place=mars')
    await panel(page).getByRole('tab', { name: 'Now' }).click()
    await expect.poll(() => hash(page)).toBe('#place=mars&tab=now')
  })

  test('Mars does not invent a reading when the feed is down', async ({ page }) => {
    await open(page, 'mars', '', 'down')
    await expect(body(page)).toContainText('weather feed is not answering', { timeout: 60_000 })
    await expect(body(page)).not.toContainText('°C')
    await expect(body(page)).not.toContainText('Sunrise')
  })

  test('#place=near-earth opens L1 in the Near Earth stop with four tabs', async ({ page }) => {
    await open(page, 'near-earth')
    await expect(panel(page)).toHaveAttribute('data-stop', 'near-earth')
    await expect(panel(page).getByRole('tab')).toHaveText([
      'Now',
      'Close approaches',
      'Impact risk',
      'Fireballs',
    ])
    await expect.poll(() => hash(page)).toBe('#place=L1&tab=now')
  })

  test('Close approaches: the console’s twelve, every row in Expand, and the orrery’s own list flies to an object', async ({
    page,
  }) => {
    await open(page, 'near-earth', 'approaches')
    const week = body(page).getByRole('table')
    await expect(week.getByRole('row')).toHaveCount(12 + 1, { timeout: 30_000 })
    const list = body(page).getByRole('region', { name: 'Close approaches in the orrery' })
    await expect(list.getByRole('listitem')).toHaveCount(4)
    await expand(page).click()
    await expect(week.getByRole('row')).toHaveCount(NEO_WEEK + 1)
    await list.getByRole('button', { name: '2026 TA1' }).click()
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'sb:2026 TA1')
    // Still the Near Earth stop, on its way to the new object.
    await expect(panel(page)).toHaveAttribute('data-stop', 'near-earth')
  })

  test('the active sort header is ink, a choice, not the cyan of telemetry', async ({ page }) => {
    await open(page, 'near-earth', 'approaches')
    const table = body(page).getByRole('table')
    await expect(table).toBeVisible({ timeout: 30_000 })
    const colours = await table.evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--signal)'
      document.body.append(probe)
      const cyan = getComputedStyle(probe).color
      probe.remove()
      const header = el.querySelector(
        'th[aria-sort="ascending"] button, th[aria-sort="descending"] button',
      )
      return { cyan, header: header ? getComputedStyle(header).color : null }
    })
    expect(colours.header).not.toBeNull()
    expect(colours.header).not.toBe(colours.cyan)
  })

  test('Impact risk: the top eight, and every listed object in Expand', async ({ page }) => {
    await open(page, 'near-earth', 'risk')
    await expect(body(page).getByRole('table').getByRole('row')).toHaveCount(8 + 1, {
      timeout: 30_000,
    })
    await expand(page).click()
    await expect(body(page).getByRole('table').getByRole('row')).toHaveCount(SENTRY_COUNT + 1)
  })

  test('Fireballs: eight, then all thirty, each at the UTC time the feed gave', async ({
    page,
  }) => {
    await open(page, 'near-earth', 'fireballs')
    const items = body(page).getByRole('listitem')
    await expect(items).toHaveCount(8, { timeout: 30_000 })
    await expand(page).click()
    await expect(items).toHaveCount(FIREBALL_COUNT)
    // 03:14:45 UTC, not 16:14 (Auckland, UTC+13).
    await expect(body(page)).toContainText('2026-10-30 03:14 UTC')
  })

  test('#place=beyond opens Voyager 1 in Beyond with the exoplanets, and the camera takes the heliosphere', async ({
    page,
  }) => {
    await open(page, 'beyond')
    await expect(panel(page)).toHaveAttribute('data-stop', 'beyond')
    await expect(panel(page).getByRole('tab')).toHaveText(['Now', 'Exoplanets'])
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'heliosphere')
    await expect.poll(() => hash(page)).toBe('#place=naif:-31&tab=now')
    await panel(page).getByRole('tab', { name: 'Exoplanets' }).click()
    await expect(body(page)).toContainText(EXOPLANET_COUNT.toLocaleString('en-US'), {
      timeout: 30_000,
    })
    // The count is a number, not a spacecraft: it is not drawn in the cyan that is for telemetry.
    const [count, signal] = await body(page)
      .getByText(EXOPLANET_COUNT.toLocaleString('en-US'))
      .evaluate((el) => {
        // The cyan as the rest of the page has it: a probe on the body, outside the tab's override.
        const probe = document.createElement('span')
        probe.style.color = 'var(--signal)'
        document.body.append(probe)
        const out = [getComputedStyle(el).color, getComputedStyle(probe).color]
        probe.remove()
        return out
      })
    expect(count).not.toBe(signal)
  })

  test('every other object gets the card of live numbers, with Follow that is remembered', async ({
    page,
  }) => {
    await open(page, 'jupiter')
    await expect(panel(page)).toHaveAttribute('data-stop', 'object')
    await expect(panel(page).getByRole('tab')).toHaveText(['Now'])
    await expect(body(page)).toContainText('Jupiter')
    const follow = panel(page).getByRole('button', { name: 'Follow Jupiter' })
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
    await follow.click()
    await expect(follow).toHaveAttribute('aria-pressed', 'true')
    await page.reload()
    await expect(panel(page).getByRole('button', { name: 'Follow Jupiter' })).toHaveAttribute(
      'aria-pressed',
      'true',
      { timeout: 60_000 },
    )
  })

  test('Earth’s Hazards tab draws the fireballs on the Earth, and no other tab does', async ({
    page,
  }) => {
    await open(page, 'earth', 'hazards')
    const marks = page.locator('[data-earth-markers] [aria-label^="Fireball"]')
    await expect(marks).toHaveCount(FIREBALL_COUNT, { timeout: 30_000 })
    await panel(page).getByRole('tab', { name: 'Quakes' }).click()
    await expect(marks).toHaveCount(0)
  })

  const STOP_TABS: readonly (readonly [string, readonly string[]])[] = [
    ['moon', ['Now', 'Next phases']],
    ['mars', ['Weather', 'Now']],
    ['near-earth', ['Now', 'Close approaches', 'Impact risk', 'Fireballs']],
    ['beyond', ['Now', 'Exoplanets']],
  ]
  for (const [place, names] of STOP_TABS) {
    test(`every tab of the ${place} stop expands and Esc collapses it`, async ({ page }) => {
      await open(page, place)
      for (const name of names) {
        await panel(page).getByRole('tab', { name }).click()
        await expand(page).click()
        await expect(panel(page)).toHaveAttribute('data-expanded', '')
        await page.keyboard.press('Escape')
        await expect(panel(page)).not.toHaveAttribute('data-expanded', '')
      }
    })
  }

  test('the Moon asks USNO for the visitor’s own day and offset, not UTC’s', async ({ page }) => {
    const asked: URL[] = []
    page.on('request', (req) => {
      if (req.url().includes('/api/sun-moon')) asked.push(new URL(req.url()))
    })
    await open(page, 'moon')
    await expect.poll(() => asked.length, { timeout: 30_000 }).toBeGreaterThan(0)
    const query = asked[0]?.searchParams
    // Auckland is UTC+13 in November, and its calendar date is not always UTC's.
    expect(query?.get('tz')).toBe('13')
    expect(query?.get('date')).toBe(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Auckland' }).format(new Date()),
    )
  })
})

/**
 * Records every value of the canvas's `data-orrery-focus-px` (where the focus is drawn, "x,y,r")
 * from the moment `data-orrery-focus` changes, so a test can tell a cut from a flight by what was
 * drawn, however slowly the machine draws.
 */
async function watchFraming(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __framings: string[] }
    w.__framings = []
    let picked = false
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement
        if (r.attributeName === 'data-orrery-focus') picked = true
        else if (picked && r.attributeName === 'data-orrery-focus-px') {
          w.__framings.push(el.getAttribute('data-orrery-focus-px') ?? '')
        }
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-orrery-focus', 'data-orrery-focus-px'],
    })
  })
}

/** How many framings were drawn after the pick (see watchFraming). */
const framingsSincePick = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as { __framings: string[] }).__framings.length)

/** A quiet window at rest, and the most the 1 Hz clock tick may draw in it (2 s: 2, plus one). */
const QUIET_MS = 2000
const QUIET_MAX_DRAWS = 3

test.describe('reduced motion cuts the arrivals', () => {
  test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })

  // A flight keeps the loop animating for seconds; a cut never does. Each place arrives by a
  // different setting: Mars by a radius, the Moon by the Earth-Moon frame, Beyond by the heliosphere.
  for (const [place, focus] of [
    ['mars', 'Mars'],
    ['moon', 'earth'],
    ['beyond', 'heliosphere'],
  ] as const) {
    test(`${place} is a cut to ${focus}, with no flight`, async ({ page }) => {
      await watchFraming(page)
      await open(page, place)
      await expect(canvas(page)).toHaveAttribute('data-orrery-focus', focus, { timeout: 60_000 })
      // The loop settles: a state, not a time. How long that takes depends on how fast the
      // machine draws a frame, so no bound shorter than the test's own is put on it (#310).
      await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'false', {
        timeout: 30_000,
      })
      // A cut draws the pick's framing in one step (the Earth-Moon frame refits once as it
      // opens: two); a flight draws it in as many frames as the machine managed (3 to 5 under load).
      expect(await framingsSincePick(page)).toBeLessThanOrEqual(place === 'moon' ? 2 : 1)
      // And the loop is really idle, not just reporting it: `data-orrery-animating` is only the
      // loop's own answer, while the controls' change event can still ask for frames (#310). At
      // rest only the 1 Hz clock tick draws; a loop that never settled draws every frame.
      const draws = async () => Number(await canvas(page).getAttribute('data-orrery-draws'))
      const before = await draws()
      await page.waitForTimeout(QUIET_MS)
      expect(await draws()).toBeLessThanOrEqual(before + QUIET_MAX_DRAWS)
    })
  }
})

test.describe('without reduced motion the same arrival is a flight', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('Mars keeps the loop animating after the pick', async ({ page }) => {
    await open(page, 'mars')
    await expect(canvas(page)).toHaveAttribute('data-orrery-animating', 'true', { timeout: 5000 })
  })
})

test.describe('the stops on a phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('Near Earth’s Close approaches is the bottom sheet and the page is no wider than the screen', async ({
    page,
  }) => {
    await open(page, 'near-earth', 'approaches')
    await expect(body(page).getByRole('table')).toBeVisible({ timeout: 30_000 })
    await panel(page).getByRole('tab', { name: 'Fireballs' }).focus()
    await expect(panel(page).getByRole('tab', { name: 'Fireballs' })).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })

  test('Mars on a phone: the reading and its age are in the sheet', async ({ page }) => {
    await open(page, 'mars')
    await expect(body(page)).toContainText('days ago', { timeout: 30_000 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

test.describe('everyone else sees what they saw', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  const STOP_CHUNKS =
    /\/assets\/(MoonNowTab|PhasesTab|WeatherTab|ApproachesTab|RiskTab|FireballsTab|ExoplanetsTab|moonPhases|approachRows|nearStore)-/

  test('the classic /orrery/ picks Mars and the Moon as it did, with no destination panel and none of the new files', async ({
    page,
  }) => {
    const chunks: string[] = []
    page.on('request', (req) => {
      if (STOP_CHUNKS.test(req.url())) chunks.push(req.url())
    })
    await offlineSun(page)
    await serveNearFeeds(page)
    await page.goto('/orrery/#focus=Mars')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Mars', { timeout: 60_000 })
    await expect(panel(page)).toHaveCount(0)
    // A moon still sends the camera to its planet, not to a frame: the classic page sets none.
    await page.goto('/orrery/#focus=naif:301')
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', 'Earth', { timeout: 60_000 })
    expect(chunks).toEqual([])
  })

  test('the classic /sky/ keeps twelve approaches and eight fireballs and fetches none of the new files', async ({
    page,
  }) => {
    const chunks: string[] = []
    page.on('request', (req) => {
      if (STOP_CHUNKS.test(req.url())) chunks.push(req.url())
    })
    await offlineSun(page)
    await serveNearFeeds(page)
    await page.goto('/sky/')
    await expect(
      page.getByRole('table', { name: /near-earth objects/i }).getByRole('row'),
    ).toHaveCount(12 + 1, { timeout: 60_000 })
    await expect(panel(page)).toHaveCount(0)
    expect(chunks).toEqual([])
  })

  test('/ without the flag is the default site, with none of the preview', async ({ page }) => {
    const preview: string[] = []
    page.on('request', (req) => {
      if (/\/assets\/(NextHome|MoonNowTab|WeatherTab|ApproachesTab)-/.test(req.url())) {
        preview.push(req.url())
      }
    })
    await offlineSun(page)
    await serveNearFeeds(page)
    await page.goto('/')
    await expect(page.locator('[data-preview-home]')).toHaveCount(0)
    await expect(panel(page)).toHaveCount(0)
    expect(preview).toEqual([])
  })
})
