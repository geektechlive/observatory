/**
 * Mars weather is retired (#267): the Sky console has no Mars Weather panel and asks for no
 * `/api/mars-weather`. The panel drew its label even when the feed was down, so it was visible
 * before this change whatever the feed did.
 */
import { expect, test } from '@playwright/test'

import { offlineSun } from './swpc'

test('the Sky console has no Mars Weather panel and never asks for the feed', async ({ page }) => {
  await offlineSun(page)
  const asked: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/mars-weather')) asked.push(req.url())
  })

  await page.goto('/sky/')
  // The console's lazy panels load after first paint: wait for a sibling of the retired one.
  await expect(page.getByText('Fireballs', { exact: true }).first()).toBeVisible({
    timeout: 30_000,
  })
  await expect(page.getByText('Mars Weather')).toHaveCount(0)
  expect(asked).toEqual([])
})
