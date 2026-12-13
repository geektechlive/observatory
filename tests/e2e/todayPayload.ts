/**
 * Mocked feeds for the Today hub (#287). `pnpm preview` serves no Pages Functions, so every /api/*
 * the hub reads is answered here, on top of the near-Earth set (`serveNearFeeds`: Earth, the
 * Moon, Voyager 1 and 2, four close approaches, Sentry, fireballs, USNO and the Earth stop's
 * quakes, one of them M6.4 an hour ago, so the Earth pulse is on):
 *
 * - Space-Track's re-entries (three this week), DONKI (an M-class flare three hours ago and a CME),
 *   the crew, the launches, the space news and the Picture of the day;
 * - NASA's Deep Space Network, answered straight from eyes.nasa.gov by the page: Voyager 1 and 2 in
 *   contact, or nobody.
 */
import { expect, type Page } from '@playwright/test'

import { serveNearFeeds } from './nearPayload'

const HOUR = 3_600_000
const DAY = 24 * HOUR

export const FLARE_CLASS = 'M2.3'
export const CME_SPEED = 1240
export const LAUNCH_NAME = 'Test Mission One'
export const NEWS_TITLE = 'Test craft reaches the heliopause'
export const NEWS_FILLER = 'Test wire item'
export const APOD_TITLE = 'A test nebula'
export const APOD_CREDIT = 'Jane Q. Astronomer'

const iso = (ms: number) => new Date(ms).toISOString()

const spaceTrack = () => ({
  generatedAt: iso(Date.now()),
  citation: 'Space-Track.org (USSPACECOM)',
  tip: {
    fetchedAt: iso(Date.now()),
    reentries: [
      ['45390', 20 * HOUR],
      ['45780', 3 * DAY],
      ['45384', 5 * DAY],
    ].map(([noradId, ahead]) => ({
      noradId: String(noradId),
      decayEpoch: iso(Date.now() + Number(ahead)),
      windowMin: 720,
      msgEpoch: iso(Date.now() - HOUR),
      lat: 21.9,
      lon: 320.3,
      highInterest: false,
    })),
  },
  decays: null,
  boxscore: null,
  satcatAt: null,
  names: { '45390': 'STARLINK-1284', '45780': 'STARLINK-1496', '45384': 'STARLINK-1267' },
  missing: [],
})

const donki = () => ({
  flares: [{ flrID: 'flare-1', beginTime: iso(Date.now() - 3 * HOUR), classType: FLARE_CLASS }],
  cmes: [{ activityID: 'cme-1', startTime: iso(Date.now() - 5 * HOUR), speed: CME_SPEED }],
  geomagneticStorms: [],
  seps: [],
})

const launch = (id: number, name: string, days: number) => ({
  id,
  name,
  sort_date: String(Math.floor((Date.now() + days * DAY) / 1000)),
  t0: iso(Date.now() + days * DAY),
  provider: { id: 1, name: 'Test Launch Co' },
  vehicle: { id: 1, name: 'Test Rocket' },
  pad: { id: 1, name: 'Pad 1', location: { id: 1, name: 'Cape', state: 'FL' } },
})

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  headers: { 'X-Data-Age': '60' },
  body: JSON.stringify(body),
})

/** DSN Now's XML for craft in contact, by [name, NAIF id]; none gives an idle network. */
export function dsnXml(contacts: readonly (readonly [string, string])[]): string {
  const signals = contacts
    .map(
      ([name, id]) =>
        `<target name="${name}" id="${id.replace('-', '')}" rtlt="${String(40_000)}"/>` +
        `<upSignal active="true" signalType="data" dataRate="16" band="X" spacecraft="${name}" spacecraftID="${id}"/>` +
        `<downSignal active="true" signalType="data" dataRate="160" band="X" spacecraft="${name}" spacecraftID="${id}"/>`,
    )
    .join('')
  return `<?xml version="1.0" encoding="utf-8"?><dsn><station name="gdscc" friendlyName="Goldstone"/><dish name="DSS14" activity="Tracking">${signals}</dish><timestamp>1</timestamp></dsn>`
}

export const VOYAGERS = [
  ['VGR1', '-31'],
  ['VGR2', '-32'],
] as const

export async function serveTodayFeeds(
  page: Page,
  { dsn = VOYAGERS }: { dsn?: readonly (readonly [string, string])[] } = {},
): Promise<void> {
  await serveNearFeeds(page)
  await page.route('**/api/spacetrack*', (route) => route.fulfill(json(spaceTrack())))
  await page.route('**/api/donki', (route) => route.fulfill(json(donki())))
  await page.route('**/api/people-in-space', (route) =>
    route.fulfill(
      json({
        number: 7,
        expedition: '74',
        updatedAt: iso(Date.now()),
        people: [],
      }),
    ),
  )
  await page.route('**/api/launches', (route) =>
    route.fulfill(
      json({
        valid_auth: true,
        count: 2,
        result: [launch(1, LAUNCH_NAME, 2), launch(2, 'Test Mission Two', 5)],
      }),
    ),
  )
  await page.route('**/api/space-news', (route) =>
    route.fulfill(
      json({
        // Eight, as the Function sends (`limit=8`): the console lists seven, Expand lists all (#309).
        articles: [
          NEWS_TITLE,
          ...Array.from({ length: 7 }, (_, i) => `${NEWS_FILLER} ${i + 2}`),
        ].map((title, i) => ({
          title,
          site: 'Test Wire',
          publishedAt: iso(Date.now() - (i + 2) * HOUR),
          url: `https://example.com/news/${i + 1}`,
        })),
        updatedAt: iso(Date.now()),
      }),
    ),
  )
  await page.route('**/api/apod', (route) =>
    route.fulfill(
      json({
        date: iso(Date.now()).slice(0, 10),
        title: APOD_TITLE,
        explanation: 'A test explanation of a test nebula.',
        // A data URL: the preview serves no network image, and the page must not wait on one.
        url: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==',
        media_type: 'image',
        service_version: 'v1',
        copyright: APOD_CREDIT,
      }),
    ),
  )
  await page.route('https://eyes.nasa.gov/dsn/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/xml', body: dsnXml(dsn) }),
  )
}

/**
 * Waits until the raised sheet can be measured: its list is in (the sheet is short while it loads)
 * and its 200 ms rise is over.
 */
export async function settledSheet(page: Page): Promise<void> {
  const hub = page.locator('[data-today-hub]')
  await expect(hub.locator('ol li button').first()).toBeVisible({ timeout: 30_000 })
  await hub.evaluate(async (el) => {
    const finite = el
      .getAnimations({ subtree: true })
      .filter((a) => Number.isFinite(Number(a.effect?.getComputedTiming().endTime)))
    await Promise.allSettled(finite.map((a) => a.finished))
  })
}
