/**
 * The poster in the `/` shell (#332). Until the flip (#292) the build does not write it, so the
 * default `/` is untouched; these tests (1) pin that on the built files (and at the flip they
 * demand the poster in `/` and in no other shell), and (2) serve the real
 * built `/` with the flip's poster written in (`renderHome`, the function the build calls when
 * the constant is set), to check what a flipped build does: the poster is in the HTML before any
 * script runs, the page adopts it rather than drawing a second one, and it goes when the
 * renderer is ready or fails.
 */
import { expect, type Page, test } from '@playwright/test'

// @ts-expect-error plain ESM script, no type declarations
import { renderHome } from '../../scripts/view-shells.mjs'
import { ALL_VIEWS_ARE_HOME } from '../../src/lib/routeMap'
import { orreryCanvas, serveOpeningCraft } from './openingPayload'
import { offlineSun } from './swpc'

test.use({ viewport: { width: 1440, height: 900 } })
test.setTimeout(120_000)

const posterNodes = (page: Page) => page.locator('[data-next-poster]')

/** Serves `/` as a flipped build would: the real dist/index.html with the poster written in. */
async function serveFlippedHome(page: Page) {
  await page.route(
    (url) => url.pathname === '/',
    async (route) => {
      if (route.request().resourceType() !== 'document') return route.continue()
      const response = await route.fetch()
      const body = (renderHome as (html: string, flipped: boolean) => string)(
        await response.text(),
        true,
      )
      return route.fulfill({ response, body })
    },
  )
}

// The built files follow the flip's constant: without it `/` is served as it always was; with it
// the build has written the poster into `/` (and only `/`, which the loop below checks).
test.describe('the built files and the flip constant', () => {
  test('/ carries the poster exactly when the flip is set', async ({ request }) => {
    const html = await (await request.get('/')).text()

    expect(html.includes('data-next-poster')).toBe(ALL_VIEWS_ARE_HOME)
    expect(html.includes('poster:start')).toBe(ALL_VIEWS_ARE_HOME)
  })

  for (const path of ['/orrery/', '/sun/', '/sky/', '/orbit/']) {
    test(`${path} never carries the home's poster`, async ({ request }) => {
      const html = await (await request.get(path)).text()

      expect(html).not.toContain('data-next-poster')
    })
  }
})

test.describe('a flipped build (the flip written into the real home)', () => {
  test('the poster is in the document and painted before any script has run', async ({ page }) => {
    await serveFlippedHome(page)
    // No script, stylesheet-independent: the entry and every chunk are held back for good.
    await page.route('**/assets/*.js', (route) => route.abort())

    await page.goto('/')

    await expect(posterNodes(page)).toHaveCount(1)
    await expect(posterNodes(page)).toBeVisible()
    await expect(posterNodes(page)).toHaveAttribute('data-shell', '')
    await expect(posterNodes(page)).toContainText('Observatory')
    await expect(page.locator('#root')).toBeEmpty()
  })

  test('one poster all through the load, then none once the renderer is ready', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveOpeningCraft(page)
    await serveFlippedHome(page)
    await page.route('**/assets/OrreryPage-*.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2500))
      await route.continue()
    })

    await page.goto('/?next=1')
    await expect(posterNodes(page)).toBeVisible()
    // The page has mounted (its chunk is held), and still only the shell's poster is there.
    await page.waitForTimeout(1500)
    await expect(posterNodes(page)).toHaveCount(1)
    await expect(posterNodes(page)).toHaveAttribute('data-shell', '')

    await expect(orreryCanvas(page)).toHaveAttribute('data-orrery-sweep', 'running', {
      timeout: 60_000,
    })
    await expect(posterNodes(page)).toHaveCount(0, { timeout: 5000 })
  })

  test('no WebGL: the shell poster goes and the message can be read', async ({ page }) => {
    await page.addInitScript(() => {
      // eslint-disable-next-line @typescript-eslint/unbound-method -- called back with the canvas as `this`
      const original = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null
        return (original as (...a: unknown[]) => unknown).call(this, type, ...rest)
      } as typeof original
    })
    await offlineSun(page)
    await serveOpeningCraft(page)
    await serveFlippedHome(page)

    await page.goto('/?next=1')

    await expect(page.locator('[data-orrery-mode]')).toHaveAttribute(
      'data-orrery-mode',
      'unavailable',
      { timeout: 60_000 },
    )
    await expect(page.getByText(/needs WebGL/)).toBeVisible()
    await expect(posterNodes(page)).toHaveCount(0, { timeout: 5000 })
  })

  test('the orrery page throwing while it renders: the shell poster goes at once', async ({
    page,
  }) => {
    await offlineSun(page)
    await serveOpeningCraft(page)
    await serveFlippedHome(page)
    await page.route('**/assets/OrreryPage-*.js', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/javascript',
        body: 'export function OrreryPage() { throw new Error("test: render error") }',
      }),
    )

    await page.goto('/?next=1')

    await expect(page.getByText('Data unavailable')).toBeVisible({ timeout: 30_000 })
    await expect(posterNodes(page)).toHaveCount(0, { timeout: 4000 })
  })
})
