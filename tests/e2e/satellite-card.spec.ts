/**
 * The satellite card on the Earth orbit stop (#359): every satellite, the ISS included, gets the
 * minor-object card in look A (#345) in its Now tab: big numbers, one sentence, a short table and
 * the credit line, with the Inspector's whole card behind "Details and sources". The ISS keeps its
 * plate, the crew and the agencies above it.
 */
import { expect, type Page, test } from '@playwright/test'

import { gotoPreview } from './openingPayload'
import { serveOrbitFeeds } from './orbitPayload'
import { serveSpaceTrack } from './spaceTrackPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const panel = (page: Page) => page.locator('aside[data-destination]')
const card = (page: Page) => panel(page).locator('[data-minor-card]')

async function open(page: Page, place: string): Promise<void> {
  await offlineSun(page)
  await serveOrbitFeeds(page)
  await serveSpaceTrack(page)
  await gotoPreview(page, { craft: false, url: `/?next=1#place=${place}&tab=now` })
  await expect(panel(page)).toHaveAttribute('data-stop', 'earth-orbit', { timeout: 60_000 })
  await expect(card(page)).toBeVisible({ timeout: 60_000 })
}

for (const viewport of [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
]) {
  test.describe(`${viewport.name} px`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('the ISS: plate and crew above a card of numbers, a sentence and the Space-Track.org credit', async ({
      page,
    }) => {
      await open(page, 'earth-orbit')

      await expect(panel(page)).toContainText('ISS-1')
      await expect(panel(page)).toContainText('Humans in Orbit')
      const lead = card(page).locator('[data-lead]')
      // The plate above shows the height and speed, so the card does not repeat them (#363).
      await expect(lead).toContainText('Orbit data')
      await expect(lead).not.toContainText('Height')
      await expect(lead.locator('p').nth(1)).toContainText(/^A satellite, tracked from CelesTrak/)
      await expect(card(page).locator('[data-credit]')).toContainText('Space-Track.org')
      await expect(card(page).getByRole('button', { name: 'Details and sources' })).toHaveAttribute(
        'aria-expanded',
        'false',
      )
    })

    test('another satellite: numbers, a sentence, and its re-entry notice naming Space-Track.org', async ({
      page,
    }) => {
      await open(page, 'sat:48274')

      const lead = card(page).locator('[data-lead]')
      await expect(lead).toContainText('Height')
      await expect(lead.locator('p').nth(1)).toContainText(/^A satellite about .+ km up/)
      await expect(card(page).locator('[data-credit]')).toContainText('CelesTrak')
      // Space-Track's re-entry prediction is a status line, which the closed disclosure keeps.
      await expect(card(page).getByText(/Space-Track\.org TIP message/)).toBeVisible()
    })
  })
}
