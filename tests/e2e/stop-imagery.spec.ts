/**
 * Imagery credits stay on screen (#288). A credit a source's terms ask for is a licence term, and the
 * redesign moved every body's facts into a destination panel. The Inspector's card carries them
 * (`ImageryFacts`: the colour kind, the mission and the credit, linked where the credit has a page),
 * and a stop's Now tab shows that card. So for every body the imagery table credits, opening its Now
 * tab must show its credit.
 */
import { expect, type Page, test } from '@playwright/test'

import { BODY_IMAGERY } from '../../src/lib/orrery/imagery'
import { gotoPreview } from './openingPayload'
import { serveSunFeeds } from './sunPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)
test.use({ viewport: { width: 1440, height: 900 } })

const panel = (page: Page) => page.locator('aside[data-destination]')

for (const [body, imagery] of Object.entries(BODY_IMAGERY)) {
  test(`${body}: its Now tab shows the imagery credit`, async ({ page }) => {
    await offlineSun(page)
    await serveSunFeeds(page)
    await gotoPreview(page, { url: `/?next=1#place=${body.toLowerCase()}&tab=now` })
    await expect(panel(page)).toBeVisible({ timeout: 60_000 })
    await expect(panel(page)).toHaveAttribute('data-tab', 'now')
    if (body === 'Sun') {
      // The Sun's own Now tab draws the Inspector's card, with the credit in it.
      const credit = panel(page).getByRole('tabpanel').getByText(imagery.credit, { exact: true })
      await expect(credit).toBeVisible({ timeout: 30_000 })
      if (imagery.creditUrl) await expect(credit).toHaveAttribute('href', imagery.creditUrl)
      return
    }
    // The minor-object card's credit line (#345) is outside its closed "Details and sources", so it
    // is on screen; the Inspector's own copy of the credit sits behind that disclosure.
    const foot = panel(page).getByRole('tabpanel').locator('[data-credit]')
    await expect(foot).toBeVisible({ timeout: 30_000 })
    await expect(foot).toContainText(imagery.credit)
    if (imagery.creditUrl) {
      await expect(foot.getByRole('link', { name: imagery.credit })).toHaveAttribute(
        'href',
        imagery.creditUrl,
      )
    }
  })
}
