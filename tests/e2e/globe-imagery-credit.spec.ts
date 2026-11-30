import { expect, test } from '@playwright/test'

// The classic globe draws NASA's Blue Marble and Black Marble maps; the credit is a
// licence term (#179, #312). It must be on screen and clear of the globe's controls.

const CREDIT = 'NASA Blue Marble, Black Marble (VIIRS)'

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`the classic globe credits its Earth imagery at ${viewport.width}px (#312)`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.goto('/')
    // The credit belongs to the three.js globe, so wait for it, not the SVG first paint.
    await expect(page.locator('[data-globe-mode]')).toHaveAttribute('data-globe-mode', 'webgl', {
      timeout: 15_000,
    })
    const credit = page.getByRole('link', { name: CREDIT })
    await expect(credit).toBeVisible()
    await credit.evaluate((el) => {
      el.scrollIntoView({ block: 'center' })
    })
    await expect(credit).toBeInViewport({ ratio: 1 })

    const overlaps = await credit.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return [...document.querySelectorAll('[data-globe-mode] ~ div button')]
        .map((other) => other.getBoundingClientRect())
        .filter((p) => p.width > 0 && p.left < r.right && r.left < p.right)
        .filter((p) => p.top < r.bottom && r.top < p.bottom).length
    })
    expect(overlaps).toBe(0)
  })
}

const LAUNCHES = {
  valid_auth: true,
  count: 1,
  result: [
    {
      id: 1,
      name: 'Test launch',
      sort_date: '1893456000',
      t0: '2030-01-01T00:00:00Z',
      slug: 'test-launch',
      vehicle: { id: 1, name: 'Falcon 9' },
      pad: { id: 1, name: 'LC-39A', latitude: '28.6', longitude: '-80.6' },
    },
  ],
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`the imagery credit does not move when the launch credit arrives at ${viewport.width}px (#169, #312)`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.route('**/api/launches*', (route) => route.fulfill({ json: LAUNCHES }))
    await page.goto('/')
    const credit = page.getByRole('link', { name: CREDIT })
    await expect(credit).toBeVisible()
    const before = await credit.boundingBox()

    await page.getByRole('button', { name: /Layers/ }).click()
    await page.getByRole('switch', { name: 'Launch pads' }).click()
    await page.getByRole('button', { name: /Layers/ }).click()
    await expect(page.getByRole('link', { name: 'Data by RocketLaunch.Live' })).toBeVisible()

    expect(await credit.boundingBox()).toEqual(before)
  })
}
