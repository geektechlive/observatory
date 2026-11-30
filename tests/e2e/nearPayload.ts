/**
 * Mocked feeds for the Moon, Mars, Near Earth and Beyond stops (#286). `pnpm preview` serves no
 * Pages Functions, so every /api/* the stops read is answered here, on top of the Earth stop's
 * (`serveEarthFeeds`, which answers anything else with a 503):
 *
 * - the orrery's bodies: Earth, the Moon and the moons (moonPayload.ts) with Voyager 1 and 2 and
 *   New Horizons, and four close approaches near Earth (neoPayload.ts);
 * - NeoWs's week (15 objects, so the console's twelve and Expand's fifteen differ), Sentry (20),
 *   fireballs (30, the feed's own cap) and the exoplanet count;
 * - Curiosity's weather: a reading from `daysOld` days ago, or down;
 * - USNO's sun and moon for the day.
 */
import type { Page } from '@playwright/test'

import { serveEarthFeeds } from './earthPayload'
import { moonPayload } from './moonPayload'
import { neoPayload } from './neoPayload'
import { craft, JD_1977, jdNow } from './openingPayload'

export const NEO_WEEK = 15
export const SENTRY_COUNT = 20
export const FIREBALL_COUNT = 30
export const EXOPLANET_COUNT = 6123

const DAY = 86_400_000

const neoWeek = () => ({
  element_count: NEO_WEEK,
  near_earth_objects: {
    [new Date().toISOString().slice(0, 10)]: Array.from({ length: NEO_WEEK }, (_, i) => ({
      id: String(3_000_000 + i),
      name: `(2026 W${String(i)})`,
      absolute_magnitude_h: 25,
      is_potentially_hazardous_asteroid: i === 0,
      estimated_diameter: {
        kilometers: { estimated_diameter_min: 0.01, estimated_diameter_max: 0.02 },
      },
      close_approach_data: [
        {
          close_approach_date: new Date().toISOString().slice(0, 10),
          miss_distance: {
            kilometers: String(1_000_000 + i * 10_000),
            lunar: String(2.6 + i / 10),
            astronomical: '0.007',
          },
          relative_velocity: { kilometers_per_second: '10.5' },
        },
      ],
    })),
  },
})

const sentry = () => ({
  count: String(SENTRY_COUNT),
  data: Array.from({ length: SENTRY_COUNT }, (_, i) => ({
    des: `2026 S${String(i)}`,
    fullname: `(2026 S${String(i)})`,
    ps_cum: (-2 - i / 10).toFixed(2),
    ip: '0.0001',
    n_imp: i + 1,
    range: '2030-2090',
  })),
})

/** CNEOS's zone-less UTC times: 03:14:45 UTC on successive days, newest first. */
export const FIREBALL_FIRST = '2026-10-30 03:14:45'
const fireballs = () => ({
  count: String(FIREBALL_COUNT),
  data: Array.from({ length: FIREBALL_COUNT }, (_, i) => ({
    date: `2026-10-${String(30 - i).padStart(2, '0')} 03:14:45`,
    energy: '5.4',
    impactE: '0.18',
    lat: String(10 + i),
    latDir: i % 2 === 0 ? 'S' : 'N',
    lon: String(20 + i * 3),
    lonDir: i % 2 === 0 ? 'W' : 'E',
    alt: '26.9',
    vel: '13.8',
  })),
})

export type MarsFeed = { daysOld: number } | 'down'

const marsReading = (daysOld: number) => ({
  sol: 4995,
  terrestrialDate: new Date(Date.now() - daysOld * DAY).toISOString().slice(0, 10),
  minTemp: -71,
  maxTemp: -5,
  pressure: 777,
  opacity: 'Sunny',
  season: 'Month 12',
  sunrise: '06:46',
  sunset: '18:51',
  uv: 'Moderate',
  updatedAt: new Date().toISOString(),
})

const sunMoon = () => ({
  date: new Date().toISOString().slice(0, 10),
  tz: 0,
  lat: 51.5,
  lon: 0,
  curPhase: 'Waning Gibbous',
  fracIllum: 87,
  closestPhase: null,
  sun: { rise: '07:00', set: '16:00', transit: '11:30', civilBegin: '06:30', civilEnd: '16:30' },
  moon: { rise: '20:12', set: null },
  updatedAt: new Date().toISOString(),
})

const bodies = () => {
  const base = moonPayload()
  return {
    ...base,
    bodies: [
      ...base.bodies,
      craft('-31', 'Voyager 1', [-32.2, -137.1, 99.2], [-0.0012, -0.00786, 0.00568], JD_1977),
      craft('-32', 'Voyager 2', [28.6, -118.4, -90.3], [0.0021, -0.0069, -0.0053], JD_1977),
      craft('-98', 'New Horizons', [31.5, 49.7, 4.1], [0.0011, 0.0035, 0.0002], jdNow() - 7600),
    ],
  }
}

const ok = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  headers: { 'X-Data-Age': '3600' },
  body: JSON.stringify(body),
})

/** Answer everything the four stops read. Call before opening the page. */
export async function serveNearFeeds(
  page: Page,
  { mars = { daysOld: 96 } }: { mars?: MarsFeed } = {},
): Promise<void> {
  await serveEarthFeeds(page)
  await page.route('**/api/*', async (route) => {
    const name = new URL(route.request().url()).pathname.replace('/api/', '')
    switch (name) {
      case 'orrery-bodies':
        return route.fulfill(ok(bodies()))
      case 'orrery-neo':
        return route.fulfill(ok(neoPayload()))
      case 'neo':
        return route.fulfill(ok(neoWeek()))
      case 'sentry':
        return route.fulfill(ok(sentry()))
      case 'fireball':
        return route.fulfill(ok(fireballs()))
      case 'exoplanets':
        return route.fulfill(ok({ count: EXOPLANET_COUNT, updatedAt: new Date().toISOString() }))
      case 'sun-moon':
        return route.fulfill(ok(sunMoon()))
      case 'mars-weather':
        return mars === 'down'
          ? route.fulfill({ status: 503, contentType: 'text/plain', body: 'test' })
          : route.fulfill(ok(marsReading(mars.daysOld)))
      default:
        return route.fallback()
    }
  })
}
