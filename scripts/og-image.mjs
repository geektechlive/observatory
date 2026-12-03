#!/usr/bin/env node
/**
 * Builds the 1200x630 link preview, `public/og-next.png`: the home in look A (#289), the card
 * `index.html` names for og and twitter since the flip (#292).
 *
 *   node scripts/og-image.mjs [baseURL]
 *     (default https://observatory.geektechlive.com; a local `pnpm build` then `pnpm pages:dev`
 *     works too)
 *
 * 1. Opens `<base>/` in Chromium on the real GPU (Metal on macOS) in reduced motion (the
 *    opening sweep is skipped, nothing drifts or pulses), waits for the live Sun and a settled
 *    camera, hides every overlay but the canvas, and captures the middle of the stage.
 * 2. Renders scripts/og/template-next.html at 1200x630 (deviceScaleFactor 1) with that capture,
 *    the look A tokens and the self-hosted fonts.
 * 3. Writes public/og-next.png through sharp's palette PNG, under 300 KB
 *    (tests/unit/share-meta.test.ts).
 *
 * Run it after a visual change to the home. It needs a machine with a GPU Chromium can use.
 * Docs: docs/operations/share-card.md.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { chromium } from '@playwright/test'
import sharp from 'sharp'

const ROOT = join(import.meta.dirname, '..')
const BASE = (process.argv[2] ?? 'https://observatory.geektechlive.com').replace(/\/$/, '')
const MAX_BYTES = 300 * 1024
const WIDTH = 1200
const HEIGHT = 630

const GPU_ARGS = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']

/** The share of the stage's short side the redesign's card keeps. */
const NEXT_CROP = 0.6

/**
 * Everything on the home but the canvas and what holds it (the chrome, the Today hub,
 * the time bar): the card is the orrery's own drawing.
 */
const HIDE_NEXT_OVERLAYS = `
  [data-preview-home] :not(canvas[data-orrery-webgl]):not(:has(canvas[data-orrery-webgl])) {
    visibility: hidden !important;
  }
`

/**
 * The redesign's card (#289): the home, `/`, in reduced motion (the opening sweep is
 * skipped, nothing drifts or pulses), once the live Sun is on and the camera has settled. The
 * capture is the largest square of the stage around its centre.
 */
async function captureNext(browser, dir) {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1100 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  })
  await page.goto(`${BASE}/`)
  const canvas = page.locator('canvas[data-orrery-webgl]')
  await canvas.waitFor({ timeout: 30_000 })
  // Polled from Node: the site's CSP forbids the eval a string waitForFunction needs.
  const by = Date.now() + 60_000
  const ready = async () =>
    (await canvas.getAttribute('data-orrery-sun')) === 'live' &&
    (await canvas.getAttribute('data-orrery-sweep')) === 'skipped' &&
    (await canvas.getAttribute('data-orrery-animating')) === 'false'
  while (!(await ready())) {
    if (Date.now() > by) throw new Error('the home never settled with the live Sun')
    await page.waitForTimeout(250)
  }
  await page.addStyleTag({ content: HIDE_NEXT_OVERLAYS })
  await page.waitForTimeout(500)
  const box = await canvas.boundingBox()
  if (!box) throw new Error('the orrery canvas has no box')
  // Tighter than the orrery card's: the stage here is a narrower panel, and the Sun and the inner
  // orbits are what read at thumbnail size.
  const side = Math.min(box.width, box.height) * NEXT_CROP
  const path = join(dir, 'next.png')
  await page.screenshot({
    path,
    clip: {
      x: box.x + (box.width - side) / 2,
      y: box.y + (box.height - side) / 2,
      width: side,
      height: side,
    },
  })
  await page.close()
  return path
}

const CARD = {
  out: join(ROOT, 'public', 'og-next.png'),
  capture: captureNext,
  voice: 'Fly from Earth to the heliopause. Live space data at every stop.',
}

async function compose(browser, card, captures) {
  const template = readFileSync(
    join(import.meta.dirname, 'og', 'template-next.html'),
    'utf8',
  )
  const html = template
    .replaceAll('{{ROOT}}', pathToFileURL(ROOT).href)
    .replaceAll('{{LENS}}', pathToFileURL(captures.lens).href)
    .replaceAll('{{VOICE}}', card.voice)
  const file = join(captures.dir, `${captures.name}.html`)
  writeFileSync(file, html)
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
  })
  await page.goto(pathToFileURL(file).href)
  // A string, so this Node-linted script doesn't name the page's `document` global.
  await page.evaluate('document.fonts.ready.then(() => true)')
  const raw = await page.screenshot({ type: 'png' })
  await page.close()
  return raw
}

const browser = await chromium.launch({ args: GPU_ARGS })
try {
  const dir = mkdtempSync(join(tmpdir(), 'og-'))
  const lens = await CARD.capture(browser, dir)
  const raw = await compose(browser, CARD, { dir, lens, name: 'next' })
  const png = await sharp(raw).png({ palette: true, quality: 90, effort: 10 }).toBuffer()
  if (png.length >= MAX_BYTES) {
    throw new Error(`the card is ${String(png.length)} bytes, over ${String(MAX_BYTES)}`)
  }
  writeFileSync(CARD.out, png)
  // Published share URLs must keep answering (#292): the old card paths serve the same bytes.
  for (const name of ['og-image.png', 'og-orrery.png']) {
    writeFileSync(join(ROOT, 'public', name), png)
  }
  console.log(`wrote ${CARD.out} and its two old-path copies (${String(png.length)} bytes); captures in ${dir}`)
} finally {
  await browser.close()
}
