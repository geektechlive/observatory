/**
 * A mocked /api/orrery-bodies for the opening sweep (#280): Voyager 1, Voyager 2 and New Horizons
 * on straight lines through today, each with a whole-mission span back to its launch (the
 * sweep's trails draw from it), and `gotoPreview`, which opens the preview and skips the opening
 * so the older preview specs keep testing what they are about.
 */
import { expect, type Page } from '@playwright/test'

const DAY_MS = 86_400_000
const JD_UNIX = 2440587.5
export const jdNow = () => Math.floor(Date.now() / DAY_MS) + JD_UNIX
/** 1977-08-20 in Julian days: before both Voyager launches. */
export const JD_1977 = 2443375.5

export function craft(
  naifId: string,
  name: string,
  pos: readonly number[],
  vel: readonly number[],
  coarseStart: number,
) {
  const at = (t: number) => pos.map((p, i) => p + (vel[i] ?? 0) * t)
  const fine: number[] = []
  for (let t = -30; t <= 30; t += 1) fine.push(...at(t), ...vel)
  const step = 100
  const coarse: number[] = []
  for (let jd = coarseStart; jd <= jdNow() + 1800; jd += step) coarse.push(...at(jd - jdNow()))
  return {
    id: `naif:${naifId}`,
    naifId,
    name,
    mission: `${name} (test)`,
    category: 'spacecraft',
    group: 'deep-space',
    target: `${name} (spacecraft) (${naifId})`,
    observedUntil: null,
    availableFrom: null,
    availableTo: null,
    fine: { start: jdNow() - 30, step: 1, samples: fine },
    coarse: { start: coarseStart, step, samples: coarse },
  }
}

/**
 * Answer /api/orrery-bodies with the three deep-space craft the sweep trails. `delayMs` holds the
 * answer back (a slow feed); `onAnswer` is called as it goes out.
 */
export async function serveOpeningCraft(
  page: Page,
  { delayMs = 0, onAnswer }: { delayMs?: number; onAnswer?: () => void } = {},
): Promise<void> {
  const now = new Date().toISOString()
  await page.route('**/api/orrery-bodies', async (route) => {
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
    onAnswer?.()
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'X-Data-Age': '3600' },
      body: JSON.stringify({
        generatedAt: now,
        coarseFetchedAt: now,
        frame: 'ecliptic-J2000',
        center: 'Sun',
        timeScale: 'TDB',
        units: { position: 'au', velocity: 'au/day' },
        sourceType: 'ephemeris',
        provider: 'jpl-horizons',
        bodies: [
          craft('-31', 'Voyager 1', [-32.2, -137.1, 99.2], [-0.0012, -0.00786, 0.00568], JD_1977),
          craft('-32', 'Voyager 2', [28.6, -118.4, -90.3], [0.0021, -0.0069, -0.0053], JD_1977),
          craft('-98', 'New Horizons', [31.5, 49.7, 4.1], [0.0011, 0.0035, 0.0002], jdNow() - 7600),
        ],
        missing: [],
      }),
    })
  })
}

/** The canvas the renderer draws. */
export const orreryCanvas = (page: Page) => page.locator('canvas[data-orrery-webgl]')

/**
 * Open the preview and cut the opening (its visible Skip button), so a spec about something else
 * starts on the settled home. Resolves once the sweep reads `skipped`. A spec that mocks
 * /api/orrery-bodies itself passes `craft: false`; one under reduced motion finds it skipped
 * already.
 */
export async function gotoPreview(
  page: Page,
  { craft = true, url = '/?next=1' }: { craft?: boolean; url?: string } = {},
): Promise<void> {
  if (craft) await serveOpeningCraft(page)
  await page.goto(url)
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', /^(running|skipped)$/, {
    timeout: 60_000,
  })
  if ((await orreryCanvas(page).getAttribute('data-orrery-sweep')) === 'running') {
    await page.getByRole('button', { name: 'Skip opening' }).click()
  }
  await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'skipped')
}
