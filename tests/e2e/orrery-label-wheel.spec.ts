/**
 * A wheel over a label on the stage zooms the orrery as it would over the canvas (#272). The
 * labels are buttons that take the pointer, so before the fix a wheel over one never reached
 * OrbitControls and the camera stayed where it was. The label must still open its object on a
 * click. The forwarding itself (what the copy carries, when the page may scroll) is pinned by
 * `orrery-forward-wheel.test.ts`.
 */
import { expect, type Page, test } from '@playwright/test'

import { settled } from './cameraWatch'
import { serveNeo } from './neoPayload'
import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)
test.use({ viewport: { width: 1440, height: 900 } })

/** The Sun's and the planets' labels: buttons with no `data-kind` (craft, moons and the rest carry one). */
const PLANET_LABELS = '[data-orrery-labels] button:not([data-kind])'

/** Records whether each wheel event the page sees was aimed at a label. */
async function recordWheelTargets(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __wheelOnLabel: boolean[] }
    w.__wheelOnLabel = []
    window.addEventListener(
      'wheel',
      (e) => {
        if (!e.isTrusted) return
        const t = e.target
        w.__wheelOnLabel.push(t instanceof Element && t.closest('[data-orrery-labels]') !== null)
      },
      { capture: true, passive: true },
    )
  })
}

/** The name of a shown Sun or planet label whose middle is not covered by anything else. */
async function uncoveredPlanetLabel(page: Page): Promise<string> {
  await expect
    .poll(
      () =>
        page.evaluate(
          (sel) =>
            [...document.querySelectorAll<HTMLButtonElement>(sel)].filter((b) => !b.hidden).length,
          PLANET_LABELS,
        ),
      { timeout: 30_000 },
    )
    .toBeGreaterThan(0)
  const name = await page.evaluate((sel) => {
    for (const b of document.querySelectorAll<HTMLButtonElement>(sel)) {
      if (b.hidden) continue
      const r = b.getBoundingClientRect()
      if (r.width === 0) continue
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (hit === b || (hit !== null && b.contains(hit))) return b.textContent
    }
    return null
  }, PLANET_LABELS)
  if (!name) throw new Error('no uncovered planet label')
  return name
}

test('a wheel over a body label zooms the camera, and the label still opens its body (#272)', async ({
  page,
}) => {
  await offlineSun(page)
  await serveNeo(page)
  await gotoPreview(page, { url: '/' })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
  const before = await settled(page)
  const name = await uncoveredPlanetLabel(page)
  const label = page.locator(PLANET_LABELS, { hasText: name }).first()
  await recordWheelTargets(page)

  // Three pushes in, each aimed at the label where it is now (the label moves as the camera does).
  for (let i = 0; i < 3; i += 1) {
    const box = await label.boundingBox()
    if (!box) throw new Error(`${name}'s label is gone`)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, -300)
    await page.waitForTimeout(150)
  }
  const onLabel = await page.evaluate(
    () => (window as unknown as { __wheelOnLabel: boolean[] }).__wheelOnLabel,
  )
  expect(onLabel.length, 'wheel events seen').toBeGreaterThan(0)
  expect(onLabel.every(Boolean), 'every wheel was aimed at the label').toBe(true)

  const after = await settled(page)
  expect(after.offset, `camera distance after wheeling over ${name}`).toBeLessThan(
    before.offset * 0.9,
  )

  // Still a button: a click opens its body.
  await label.click()
  await expect(label).toHaveAttribute('aria-pressed', 'true')
})
