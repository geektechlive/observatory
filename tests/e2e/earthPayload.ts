/**
 * Mocked feeds for the Earth stop (#283). `pnpm preview` serves no Pages Functions, so every
 * /api/* the stop reads is answered here: the quakes (four, a quarter turn apart on the equator, so
 * some face the camera and some are behind Earth), the aftershock odds, US alerts, the Kp, EONET,
 * CO2 and the ISS's elements, and empty answers for the rest.
 */
import type { Page } from '@playwright/test'

import { AFTERSHOCKS, CO2, EONET, ISS_TLE, NWS_ALERTS, SOLAR_WIND } from './feedFixtures'

const HOUR = 3_600_000

export const QUAKE_COUNT = 4

const quakes = () => {
  const now = Date.now()
  return {
    updatedAt: new Date(now).toISOString(),
    quakes: [-90, 0, 90, 180].map((lon, i) => ({
      id: `us-earth-${String(i)}`,
      mag: 6.4 - i,
      place: `Test quake ${String(i)}, ${String(lon)} degrees`,
      lat: 0,
      lon,
      depthKm: 10 + i * 20,
      time: now - (i + 1) * HOUR,
      tsunami: i === 0,
      url: `https://earthquake.usgs.gov/earthquakes/eventpage/us-earth-${String(i)}`,
    })),
  }
}

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify(body),
})

/** The feeds the Earth stop's tabs and markers read. Call before opening the page. */
export async function serveEarthFeeds(page: Page): Promise<void> {
  const answers: Record<string, unknown> = {
    quakes: quakes(),
    aftershocks: AFTERSHOCKS,
    'nws-alerts': NWS_ALERTS,
    'solar-wind': SOLAR_WIND,
    eonet: EONET,
    co2: CO2,
    'iss-tle': ISS_TLE,
    fires: { fires: [], total: 0, updatedAt: new Date().toISOString() },
    gdacs: { events: [], updatedAt: new Date().toISOString() },
  }
  await page.route('**/api/*', async (route) => {
    const name = new URL(route.request().url()).pathname.replace('/api/', '')
    const body = answers[name]
    if (body === undefined) {
      // The rest of the page's feeds are not the point here: an honest "down" answer.
      await route.fulfill({ status: 503, contentType: 'text/plain', body: 'test' })
      return
    }
    await route.fulfill(json(body))
  })
}
