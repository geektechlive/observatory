/**
 * Mocked feeds for the Earth orbit stop (#284), on top of the Earth stop's (`serveEarthFeeds`):
 * the stations group (the ISS to fly to), Space-Track's catalogue and its element-set history
 * (`part=history`, a thinned copy of the real payload recorded from production 2026-11-29),
 * the crew, the launches and the tracked satellites. `pnpm preview` serves no Pages Functions, so
 * each is answered here. `/api/spacetrack` is told apart by its `part`, not only its path.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Page } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { serveMoons } from './moonPayload'
import { serveSats } from './satPayload'

const fixtureDir = join(process.cwd(), 'tests', 'unit', 'fixtures', 'spacetrack')
const read = (name: string): unknown => JSON.parse(readFileSync(join(fixtureDir, name), 'utf8'))

export const HISTORY = read('history-payload.json')

const PEOPLE = {
  number: 3,
  expedition: '74',
  updatedAt: new Date().toISOString(),
  people: [
    {
      name: 'Test Crew A',
      craft: 'ISS',
      country: 'USA',
      agency: 'NASA',
      flagCode: 'us',
      launched: 1_760_000_000,
    },
    {
      name: 'Test Crew B',
      craft: 'ISS',
      country: 'Russia',
      agency: 'Roscosmos',
      flagCode: 'ru',
      launched: 1_760_000_000,
    },
    {
      name: 'Test Crew C',
      craft: 'ISS',
      country: 'USA',
      agency: 'NASA',
      flagCode: 'us',
      launched: 1_760_000_000,
    },
  ],
}

const launch = (id: number, name: string, days: number) => ({
  id,
  name,
  sort_date: String(Math.floor(Date.now() / 1000) + days * 86_400),
  t0: new Date(Date.now() + days * 86_400_000).toISOString(),
  provider: { id: 1, name: 'Test Launch Co' },
  vehicle: { id: 1, name: 'Test Rocket' },
  pad: { id: 1, name: 'Pad 1', location: { id: 1, name: 'Cape', state: 'FL' } },
})

const LAUNCHES = {
  valid_auth: true,
  count: 2,
  result: [launch(1, 'Test Mission One', 2), launch(2, 'Test Mission Two', 5)],
}

const json = (body: unknown, headers: Record<string, string> = {}) => ({
  status: 200,
  contentType: 'application/json',
  headers,
  body: JSON.stringify(body),
})

/** What each `/api/spacetrack?part=` answers; `requested` collects the parts the page asks for. */
export async function serveOrbitFeeds(page: Page, { history = true } = {}): Promise<string[]> {
  const requested: string[] = []
  await serveEarthFeeds(page)
  // Earth and the Moon, so the Earth orbit view opens and the satellites load.
  await serveMoons(page)
  await page.route('**/api/people-in-space', (route) => route.fulfill(json(PEOPLE)))
  await page.route('**/api/launches', (route) => route.fulfill(json(LAUNCHES)))
  await page.route('**/api/satellites', (route) =>
    route.fulfill(
      json({
        // Hubble's and Tiangong's elements from production, recorded 2026-11-29 (`/api/satellites`).
        satellites: [
          {
            name: 'Hubble',
            line1: '1 20580U 90037B   26333.19321755  .00005702  00000+0  16941-3 0  9991',
            line2: '2 20580  28.4747  31.3753 0002260 173.9932 186.0691 15.32448907813898',
          },
          {
            name: 'Tiangong',
            line1: '1 48274U 21035A   26333.15845606  .00016545  00000+0  20356-3 0  9997',
            line2: '2 48274  41.4709  39.4086 0009546 315.7590  44.2484 15.59823084318931',
          },
        ],
        updatedAt: new Date().toISOString(),
      }),
    ),
  )
  await page.route('**/api/spacetrack*', async (route) => {
    const part = new URL(route.request().url()).searchParams.get('part') ?? 'catalog'
    requested.push(part)
    if (part === 'history') {
      if (!history) {
        await route.fulfill({ status: 503, contentType: 'text/plain', body: 'test' })
        return
      }
      await route.fulfill(json(HISTORY, { 'X-Data-Age': '700000', 'X-Data-Source': 'kv' }))
      return
    }
    await route.fulfill(json(read('catalog-payload.json'), { 'X-Data-Age': '3600' }))
  })
  // Registered last, so it wins over the generic answer for its own path and query.
  await serveSats(page)
  return requested
}
