/**
 * The orrery search's JPL fallback (#100). /api/lookup and /api/trajectory are mocked:
 * a name the orrery doesn't carry offers "Search JPL", and the card shows what SBDB says
 * and where Horizons puts it; a missing jpl-queue binding reads as "not available yet".
 */
import { expect, type Page, test } from '@playwright/test'

import { openHome } from './homeOpen'
import { lookupTrajectory } from './lookupPayload'
import { offlineSun } from './swpc'

const apophis = {
  id: 'sb:20099942',
  spkid: '20099942',
  name: '99942 Apophis (2004 MN4)',
  designation: '99942',
  prefix: null,
  kind: 'asteroid',
  orbitClass: { code: 'ATE', name: 'Aten' },
  neo: true,
  pha: true,
}

const trajectoryFor = (start: string, end: string, step = '1d') =>
  lookupTrajectory(apophis, start, end, step)

async function openOrrery(page: Page) {
  await openHome(page, '/#orrery')
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 20_000,
  })
}

test.beforeEach(async ({ page }) => {
  await offlineSun(page)
})

/**
 * JPL answers for Apophis (#145). A span request is answered with samples, or a busy
 * queue's 503 + Retry-After. Returns every trajectory request made, path and query: the
 * card and the orrery share one span (#152), so a lookup shown in the orrery asks once.
 */
async function stubJpl(page: Page, opts: { busy?: boolean } = {}) {
  const asked: string[] = []
  await page.route('**/api/lookup?*', (route) =>
    route.fulfill({
      json: { query: 'apophis', provider: 'jpl-sbdb', result: { type: 'object', object: apophis } },
    }),
  )
  await page.route('**/api/trajectory?*', (route) => {
    const url = new URL(route.request().url())
    const step = url.searchParams.get('step') ?? '1d'
    asked.push(url.pathname + url.search)
    if (opts.busy) {
      return route.fulfill({
        status: 503,
        headers: { 'Retry-After': '20', 'X-Error-Kind': 'upstream' },
        json: { error: 'busy' },
      })
    }
    return route.fulfill({
      json: trajectoryFor(
        url.searchParams.get('start') ?? '',
        url.searchParams.get('end') ?? '',
        step,
      ),
    })
  })
  return asked
}

test.describe('JPL lookup from the orrery search (#100)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('a name the orrery lacks is looked up at JPL', async ({ page }) => {
    const asked: string[] = []
    await page.route('**/api/lookup?*', (route) => {
      asked.push(route.request().url())
      return route.fulfill({
        json: {
          query: 'apophis',
          provider: 'jpl-sbdb',
          result: { type: 'object', object: apophis },
        },
      })
    })
    await page.route('**/api/trajectory?*', (route) => {
      const url = new URL(route.request().url())
      asked.push(url.pathname + url.search)
      return route.fulfill({
        json: trajectoryFor(url.searchParams.get('start') ?? '', url.searchParams.get('end') ?? ''),
      })
    })
    await openOrrery(page)

    const search = page.getByRole('combobox', { name: /find/i })
    await search.fill('mars')
    await expect(page.getByRole('option', { name: /search jpl/i })).toHaveCount(0)
    await search.fill('apophis')
    await page.getByRole('option', { name: 'Search JPL for “apophis”' }).click()

    const card = page.getByRole('region', { name: 'JPL lookup' })
    await expect(card.getByRole('heading', { name: apophis.name })).toBeVisible()
    await expect(card).toContainText('Potentially hazardous')
    await expect(card).toContainText(/au from the Sun/)
    await expect(card.getByRole('button', { name: 'Show in orrery' })).toBeVisible()
    expect(asked[0]).toContain('/api/lookup?q=apophis')
    expect(asked.some((u) => u.startsWith('/api/trajectory?id=sb%3A20099942'))).toBe(true)

    await card.getByRole('button', { name: 'Close' }).click()
    await expect(card).toHaveCount(0)
  })

  test('a busy JPL queue says so, and how long it asked to wait (#145)', async ({ page }) => {
    await stubJpl(page, { busy: true })
    await openOrrery(page)
    await page.getByRole('combobox', { name: /find/i }).fill('apophis')
    await page.getByRole('option', { name: 'Search JPL for “apophis”' }).click()
    await page
      .getByRole('region', { name: 'JPL lookup' })
      .getByRole('button', { name: 'Show in orrery' })
      .click()
    await expect(page.getByRole('complementary', { name: apophis.name })).toContainText(
      'JPL is busy right now. Trying again in 20 s.',
    )
  })

  test('says so when lookup is not set up', async ({ page }) => {
    await page.route('**/api/lookup?*', (route) =>
      route.fulfill({
        status: 503,
        headers: { 'X-Not-Configured': 'jpl-queue', 'X-Error-Kind': 'upstream' },
        json: { error: 'On-demand JPL lookup is not set up yet' },
      }),
    )
    await openOrrery(page)
    await page.getByRole('combobox', { name: /find/i }).fill('2026 VP*')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('region', { name: 'JPL lookup' })).toContainText(
      'isn’t available yet',
    )
  })
})
