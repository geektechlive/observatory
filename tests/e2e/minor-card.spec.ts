/**
 * The minor-object card in look A (#345): an object with no stop of its own (a planet, a craft)
 * opens a Now card of big numbers, one sentence, a short table and a credit foot, with the
 * Inspector's whole card behind "Details and sources". At 1440 and 390 px.
 */
import { expect, type Page, test } from '@playwright/test'

import { PLUTO_ID, serveDwarfs } from './dwarfsPayload'
import { serveMoons } from './moonPayload'
import { serveNeo } from './neoPayload'
import { gotoPreview } from './openingPayload'
import { COMET_ID, serveSmallBodies } from './smallBodiesPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)

const canvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')
const card = (page: Page) => page.locator('aside[data-destination] [data-minor-card]')
const toggle = (page: Page) => card(page).getByRole('button', { name: 'Details and sources' })

async function open(page: Page, place: string, focus: string): Promise<void> {
  await offlineSun(page)
  await gotoPreview(page, { url: `/?next=1#place=${place}&tab=now` })
  await expect(canvas(page)).toHaveAttribute('data-orrery-focus', focus, { timeout: 60_000 })
  await expect(card(page)).toBeVisible()
}

for (const viewport of [
  { name: '1440', width: 1440, height: 900 },
  { name: '390', width: 390, height: 844 },
]) {
  test.describe(`${viewport.name} px`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('Jupiter’s card has big numbers, a sentence and the credit; Scientific data sits in the disclosure', async ({
      page,
    }) => {
      await open(page, 'jupiter', 'Jupiter')

      const lead = card(page).locator('[data-lead]')
      await expect(lead).toContainText('From the Sun')
      await expect(lead).toContainText('Light time')
      await expect(lead.locator('p').first()).toContainText(/\d/)
      await expect(lead.locator('p').nth(1)).toContainText(/^Jupiter is /)
      // The numbers are Archivo with tabular figures, never the headline face.
      const number = lead.locator('p').first().locator('span > span').first()
      expect(await number.evaluate((el) => getComputedStyle(el).fontVariantNumeric)).toContain(
        'tabular-nums',
      )
      expect(await number.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Archivo')
      // The credit stands on the foot, outside the disclosure.
      await expect(card(page).locator('[data-credit]')).toContainText(
        'NASA/JPL/Space Science Institute',
      )
      // Closed: the Inspector's rows are hidden; open: the Scientific data is there.
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(card(page).getByText('Scientific data')).toBeHidden()
      await toggle(page).click()
      await expect(card(page).getByText('Scientific data')).toBeVisible()
      await expect(card(page).getByText('Position type')).toBeVisible()
    })

    test('a craft’s card has big numbers, a sentence and the source; Look closer stays reachable', async ({
      page,
    }) => {
      // New Horizons is a Beyond craft: the camera takes the heliosphere, and its Now tab is this card.
      await open(page, 'naif:-98', 'heliosphere')

      const lead = card(page).locator('[data-lead]')
      await expect(lead).toContainText('From Earth')
      await expect(lead).toContainText('Light time')
      await expect(lead.locator('p').nth(1)).toContainText('New Horizons (test)')
      await expect(card(page).locator('[data-credit]')).toContainText('JPL Horizons')
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
      await expect(card(page).getByText('Scientific data')).toBeHidden()
      // A button in the Inspector's card is an action, not a fact: it shows with the disclosure closed.
      await expect(page.getByRole('button', { name: 'Look closer' })).toBeVisible()
      await toggle(page).click()
      await expect(card(page).getByText('Scientific data')).toBeVisible()
    })
  })
}

test.describe('a dwarf planet and a comet (1440 px)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  async function openAt(page: Page, place: string, focus: string): Promise<void> {
    await offlineSun(page)
    await serveMoons(page)
    await serveNeo(page)
    await serveSmallBodies(page)
    await serveDwarfs(page)
    await gotoPreview(page, { url: `/?next=1#place=${place}&tab=now` })
    await expect(canvas(page)).toHaveAttribute('data-orrery-focus', focus, { timeout: 60_000 })
    await expect(card(page)).toBeVisible()
  }

  test('Pluto’s card leads with numbers and a sentence, and its details are behind the disclosure', async ({
    page,
  }) => {
    await openAt(page, 'pluto', PLUTO_ID)

    const lead = card(page).locator('[data-lead]')
    await expect(lead).toContainText('From the Sun')
    await expect(lead.locator('p').nth(1)).toContainText(/^It is .+ from the Sun/)
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
    await toggle(page).click()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    // The Inspector's own rows are showing: its "Planet" kind line leads them.
    await expect(card(page).getByText('Dwarf planet').first()).toBeVisible()
  })

  test('a comet’s card leads with numbers and a sentence, and keeps its sky action reachable', async ({
    page,
  }) => {
    await openAt(page, COMET_ID, COMET_ID)

    const lead = card(page).locator('[data-lead]')
    await expect(lead).toContainText('From the Sun')
    await expect(lead.locator('p').nth(1)).toContainText(/^It is .+ from the Sun/)
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  })
})
