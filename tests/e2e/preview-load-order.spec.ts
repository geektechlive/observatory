/**
 * The order the preview home loads in (#334, ADR 0017's 2026-12-02 addendum). The flip makes the
 * orrery every visitor's first page, so on a slow link the craft data (`/api/orrery-bodies`, the
 * one feed the first frame waits for) is asked for alongside the orrery's chunks, not after the
 * page has run, and the page then uses that same request instead of making a second.
 */
import { expect, test } from '@playwright/test'

import { orreryCanvas, serveOpeningCraft } from './openingPayload'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(120_000)

const BODIES = '/api/orrery-bodies'

test('the craft data is requested once, before the orrery page has run', async ({ page }) => {
  await offlineSun(page)
  await serveOpeningCraft(page)
  let bodiesRequests = 0
  let askedBeforePage = false
  let release!: () => void
  const asked = new Promise<void>((resolve) => {
    release = resolve
  })
  page.on('request', (req) => {
    if (new URL(req.url()).pathname !== BODIES) return
    bodiesRequests += 1
    release()
  })
  // The page's chunk is held until the craft data has been asked for. With the old order (the
  // feed starts when the page runs) it would never be, and the hold would end at the cap below.
  await page.route('**/assets/OrreryPage-*.js', async (route) => {
    const cap = new Promise<boolean>((resolve) =>
      setTimeout(() => {
        resolve(false)
      }, 20_000),
    )
    askedBeforePage = await Promise.race([asked.then(() => true), cap])
    await route.continue()
  })
  await page.goto('/?next=1')
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'running', {
    timeout: 60_000,
  })
  expect(askedBeforePage).toBe(true)
  expect(bodiesRequests).toBe(1)
})
