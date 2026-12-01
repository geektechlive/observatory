/**
 * Mocked feeds for the Sun stop (#285), on top of the Earth stop's (`serveEarthFeeds`, which
 * carries the Kp and solar-wind answer): GOES X-ray with the NOAA scales, the geomagnetic
 * answer, the CME model, ten SWPC alerts, SWPC's real flare odds and regions of 2026-11-12,
 * the solar cycle, seven DONKI flares and SDO's image times. `pnpm preview` serves no Pages
 * Functions, so each is answered here; the SDO and SOHO images are a 1 px stand-in, so no test
 * waits on NASA (the images are served from their own hosts, never through a Function).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Page } from '@playwright/test'

import { parseProbabilities, parseRegions } from '../../src/lib/swpcRegions'
import { serveEarthFeeds } from './earthPayload'

const FIXTURES = join(import.meta.dirname, '..', 'unit', 'functions', 'fixtures')
const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')) as unknown

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

/** What the Sun stop reads on top of the Earth feeds, by path. */
function sunAnswers(): Record<string, unknown> {
  const now = new Date()
  const iso = now.toISOString()
  const day = iso.slice(0, 10)
  const hour = 3_600_000
  const scale = (offset: number, label: string) => ({
    offset,
    date: day,
    label,
    forecast: offset > 0,
    r: offset > 0 ? null : 1,
    s: offset > 0 ? null : 0,
    g: 1,
    rMinorProb: offset > 0 ? 25 : null,
    rMajorProb: offset > 0 ? 5 : null,
    sProb: offset > 0 ? 3 : null,
  })
  return {
    '/api/solar-activity': {
      xray: {
        series: [2e-7, 3e-7, 5e-7, 4e-7, 4.83e-7],
        currentFlux: 4.83e-7,
        currentClass: 'B4.8',
      },
      scales: [scale(0, 'Now'), scale(1, 'Today'), scale(2, 'Mon'), scale(3, 'Tue')],
      updatedAt: iso,
    },
    '/api/geomag': {
      dstSeries: [-12, -20, -35, -30, -22],
      currentDst: -22,
      bzSeries: [1, -2, -4, -3, -1],
      currentBz: -1,
      updatedAt: iso,
    },
    '/api/cme': {
      inbound: false,
      arrival: null,
      earthSpeed: 410,
      earthDensity: 4.2,
      updatedAt: iso,
    },
    '/api/swpc-alerts': {
      alerts: Array.from({ length: 10 }, (_, i) => ({
        productId: `ALTK0${String(i)}`,
        issued: new Date(now.getTime() - i * hour).toISOString(),
        summary: `Test alert number ${String(i + 1)}`,
        text: `Test alert number ${String(i + 1)}\nValid From: 2026 Dec 01 0500 UTC\nValid To: 2026 Dec 01 1200 UTC\n\nNOAA Scale: G1 (Minor), a long second paragraph that runs well past the old cut of one hundred and twenty characters.`,
      })),
      updatedAt: iso,
    },
    '/api/solar-regions': {
      probabilities: parseProbabilities(fixture('swpc-solar-probabilities.json')),
      regions: parseRegions(fixture('swpc-solar-regions.json')),
      updatedAt: iso,
    },
    '/api/solar-cycle': {
      cycle: [20, 40, 80, 120, 140, 130].map((ssn, i) => ({
        month: `2025-0${String(i + 1)}`,
        ssn,
      })),
      latestSsn: 130,
      latestF107: 160,
      kpForecast: [2, 3, 5, 4].map((kp, i) => ({
        time: new Date(now.getTime() + i * 3 * hour).toISOString(),
        kp,
        kind: 'predicted',
        scale: null,
      })),
      updatedAt: iso,
    },
    '/api/donki': {
      flares: [1, 2, 3, 4, 5, 6, 7].map((i) => ({
        flrID: `flare-${String(i)}`,
        beginTime: new Date(now.getTime() - i * 5 * hour).toISOString(),
        classType: `M${String(i)}.0`,
        sourceLocation: 'S10W20',
      })),
      cmes: [],
      geomagneticStorms: [],
      seps: [],
    },
    '/api/sdo-times': {
      times: { '0171': iso, '0193': iso, '0211': iso, '0304': iso, HMIB: iso },
      updatedAt: iso,
    },
  }
}

/** Answer the Sun stop's feeds and its images. Call before opening the page. */
export async function serveSunFeeds(page: Page): Promise<void> {
  await serveEarthFeeds(page)
  const answers = sunAnswers()
  // Registered after the Earth stop's catch-all, so it is asked first.
  await page.route('**/api/*', async (route) => {
    const body = answers[new URL(route.request().url()).pathname]
    if (body === undefined) {
      await route.fallback()
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(body),
    })
  })
  for (const host of ['https://sdo.gsfc.nasa.gov/**', 'https://soho.nascom.nasa.gov/**']) {
    await page.route(host, (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }))
  }
}
