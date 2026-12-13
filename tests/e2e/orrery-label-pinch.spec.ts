/**
 * A two-finger pinch that starts on a label zooms the orrery as it would on the canvas (#393).
 * A touch belongs to the element it lands on, so before the fix the canvas never saw it and the
 * camera stayed where it was. A one-finger tap must still open the label's object. Touches go
 * through CDP, so the browser does its own hit testing, capture and gesture handling.
 */
import { type CDPSession, expect, type Page, test } from '@playwright/test'

import { settled } from './cameraWatch'
import { serveNeo } from './neoPayload'
import { gotoPreview } from './openingPayload'
import { offlineSun } from './swpc'

test.setTimeout(120_000)
test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true })

const PLANET_LABELS = '[data-orrery-labels] button:not([data-kind])'

interface Point {
  x: number
  y: number
}

async function open(page: Page): Promise<CDPSession> {
  await offlineSun(page)
  await serveNeo(page)
  await gotoPreview(page, { url: '/' })
  await expect(page.locator('[data-orrery-mode]')).toHaveAttribute('data-orrery-mode', 'webgl', {
    timeout: 30_000,
  })
  return page.context().newCDPSession(page)
}

/** The middle of a shown planet label with bare canvas `gap` px to one side of it. */
async function labelBesideCanvas(
  page: Page,
  gap: number,
): Promise<{ on: Point; beside: Point; dir: number }> {
  const find = () =>
    page.evaluate(
      ({ sel, gap }) => {
        for (const b of document.querySelectorAll<HTMLButtonElement>(sel)) {
          const r = b.getBoundingClientRect()
          if (b.hidden || r.width === 0) continue
          const on = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
          if (document.elementFromPoint(on.x, on.y)?.closest('button') !== b) continue
          for (const dir of [1, -1]) {
            const beside = { x: on.x + dir * gap, y: on.y }
            if (document.elementFromPoint(beside.x, beside.y)?.tagName === 'CANVAS')
              return { on, beside, dir }
          }
        }
        return null
      },
      { sel: PLANET_LABELS, gap },
    )
  await expect.poll(find, { timeout: 30_000 }).not.toBeNull()
  const found = await find()
  if (!found) throw new Error('no label with bare canvas beside it')
  return found
}

/** Spreads two fingers apart by 160 px: `a` stays put, `b` moves away in `dir`. */
async function pinchOut(cdp: CDPSession, page: Page, a: Point, b: Point, dir: number) {
  const points = (p: Point, q: Point) => [
    { ...p, id: 1 },
    { ...q, id: 2 },
  ]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(a, b) })
  for (let i = 1; i <= 8; i += 1) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: points(a, { x: b.x + dir * i * 20, y: b.y }),
    })
    await page.waitForTimeout(30)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

for (const first of ['label', 'canvas'] as const) {
  test(`a pinch with its first finger on the ${first} and the other on the ${first === 'label' ? 'canvas' : 'label'} zooms the camera (#393)`, async ({
    page,
  }) => {
    const cdp = await open(page)
    const before = await settled(page)
    const { on, beside, dir } = await labelBesideCanvas(page, 90)
    if (first === 'label') await pinchOut(cdp, page, on, beside, dir)
    else await pinchOut(cdp, page, beside, on, -dir)

    const after = await settled(page)
    expect(after.offset, 'camera distance after the pinch').toBeLessThan(before.offset * 0.9)
    // The browser did not take it as a page zoom, and neither finger counted as a tap.
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1)
    await expect(page.locator(`${PLANET_LABELS}[aria-pressed="true"]`)).toHaveCount(0)
  })
}

test('a one-finger tap on a label still opens its body, after a pinch too (#393)', async ({
  page,
}) => {
  const cdp = await open(page)
  await settled(page)
  const start = await labelBesideCanvas(page, 90)
  await pinchOut(cdp, page, start.on, start.beside, start.dir)
  await settled(page)

  // The view glides on for seconds after `settled` (it watches the distance only), so a tap can
  // miss the label it was aimed at. Aim again until the finger lands on one; then it must open.
  await page.evaluate(() => {
    window.addEventListener(
      'pointerdown',
      (e) => {
        const label = (e.target as Element).closest('[data-orrery-labels] button')
        document.documentElement.dataset['tapped'] = label?.textContent ?? ''
      },
      { capture: true },
    )
  })
  let tapped = ''
  await expect(async () => {
    const { on } = await labelBesideCanvas(page, 60)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...on, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    tapped = (await page.locator('html').getAttribute('data-tapped')) ?? ''
    expect(tapped, 'the finger landed on a label').not.toBe('')
  }).toPass({ timeout: 20_000 })
  await expect(page.locator(PLANET_LABELS, { hasText: tapped }).first()).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})
