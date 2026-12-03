#!/usr/bin/env node
/* global window, document, requestAnimationFrame, HTMLCanvasElement */
/**
 * Measurement harness for the Earth-renderer spike (#282, docs/design-history/orrery-home-2026-11/
 * spike-earth-renderer.md). **Historical since the flip (#292):** `?next=1` is ignored now and the
 * prototypes it needs live on a branch that was never landed. It drove a real-GPU Chromium (Metal) at the preview, flew
 * from the settled home to Earth (`#place=earth`) and measures the arrival and 10 s settled.
 *
 * It needs the two throwaway prototypes (`?spike=A|B`, on the spike-282-prototype branch); with
 * `--mode none` it runs against any `?next=1` build, as the baseline.
 *
 * Run under the shared test lock, with a preview server up (`pnpm build && pnpm preview`):
 *   node scripts/test-lock.mjs node scripts/spike-earth-renderer.mjs --base http://localhost:4391 \
 *     --mode A --vp 1440 --snapshot api.json --out run.json
 *
 * Options:
 *   --mode none|A|B     which prototype (default none)
 *   --vp 1440|390       1440x900 at DPR 2 unthrottled, or 390x844 at DPR 3, touch, CPU 4x
 *   --tier low|high     force the globe's tier (default: what the browser's GPU gives)
 *   --idle              after the arrival, hold the drift (Shift) so the orrery stops drawing
 *   --record            record /api/* from --prod into --snapshot (once), instead of replaying
 *   --prod URL          where --record reads from (default https://observatory.geektechlive.com)
 *   --frames DIR        also screencast the arrival into DIR (do this in a run apart from timing)
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from '@playwright/test'

const argv = process.argv.slice(2)
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`)
  if (i < 0) return fallback
  const next = argv[i + 1]
  return next === undefined || next.startsWith('--') ? true : next
}
const base = opt('base', 'http://localhost:4391')
const mode = opt('mode', 'none')
const vp = String(opt('vp', '1440'))
const tier = opt('tier', null)
const idle = opt('idle', false) === true
const record = opt('record', false) === true
const prod = opt('prod', 'https://observatory.geektechlive.com')
const snapshotPath = opt('snapshot', null)
const outPath = opt('out', null)
const framesDir = opt('frames', null)
const lockedSettleMs = 10_000
const cpuRate = Number(opt('cpu', 4))

const PHONE = vp === '390'
const context = PHONE
  ? {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    }
  : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }

/** Runs in the page before anything else: records contexts and frame times. */
function installCollectors() {
  window.__ctxs = []
  const original = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = original.call(this, type, ...rest)
    if (ctx && /webgl/.test(String(type))) window.__ctxs.push({ canvas: this, gl: ctx, type })
    return ctx
  }
  window.__frames = []
  window.__collect = false
  const loop = (t) => {
    if (window.__collect) window.__frames.push(t)
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}

/** What a window of frames looked like, from requestAnimationFrame timestamps. */
function frameStats(times, seconds) {
  const deltas = []
  for (let i = 1; i < times.length; i += 1) deltas.push(times[i] - times[i - 1])
  if (deltas.length === 0) return { frames: 0 }
  const sorted = [...deltas].sort((a, b) => a - b)
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
  return {
    frames: times.length,
    fps: Number((times.length / seconds).toFixed(1)),
    medianMs: Number(at(0.5).toFixed(1)),
    p95Ms: Number(at(0.95).toFixed(1)),
    p99Ms: Number(at(0.99).toFixed(1)),
    maxMs: Number(sorted.at(-1).toFixed(1)),
    over33ms: deltas.filter((d) => d > 33.4).length,
    over50ms: deltas.filter((d) => d > 50).length,
  }
}

async function processTimes(browserCdp) {
  const { processInfo } = await browserCdp.send('SystemInfo.getProcessInfo')
  return processInfo
}

function cpuShare(before, after, seconds) {
  const byId = new Map(before.map((p) => [p.id, p]))
  const out = {}
  for (const p of after) {
    const b = byId.get(p.id)
    if (!b) continue
    out[p.type] = (out[p.type] ?? 0) + (p.cpuTime - b.cpuTime) / seconds
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Number((v * 100).toFixed(0))]))
}

const snapNow = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('canvas[data-orrery-webgl]')
    return {
      orreryDraws: Number(c?.dataset.orreryDraws ?? 0),
      globeFrame: window.__globeDraws ?? null,
      heap: performance.memory?.usedJSHeapSize ?? null,
    }
  })

/** Run `stimulus` while collecting frame times, draws and process CPU. */
async function measure(page, browserCdp, label, stimulus) {
  await page.evaluate(() => {
    window.__frames = []
    window.__collect = true
  })
  const s0 = await snapNow(page)
  const p0 = await processTimes(browserCdp)
  const t0 = Date.now()
  const extra = await stimulus()
  const seconds = (Date.now() - t0) / 1000
  const p1 = await processTimes(browserCdp)
  const s1 = await snapNow(page)
  const frames = await page.evaluate(() => {
    window.__collect = false
    return window.__frames
  })
  return {
    label,
    seconds: Number(seconds.toFixed(2)),
    ...frameStats(frames, seconds),
    orreryDrawsPerSec: Number(((s1.orreryDraws - s0.orreryDraws) / seconds).toFixed(1)),
    globeDrawsPerSec:
      s0.globeFrame !== null && s1.globeFrame !== null
        ? Number(((s1.globeFrame - s0.globeFrame) / seconds).toFixed(1))
        : null,
    cpuPercentByProcess: cpuShare(p0, p1, seconds),
    ...extra,
  }
}

/** Memory and context facts at one moment. */
async function memoryNow(page, browserCdp) {
  const inPage = await page.evaluate(() => {
    const c = document.querySelector('canvas[data-orrery-webgl]')
    const g = window.__spikeGlobe
    const contexts = window.__ctxs
      .filter((x) => x.canvas.isConnected && !x.gl.isContextLost())
      .map((x) => ({
        type: x.type,
        cssW: x.canvas.clientWidth,
        cssH: x.canvas.clientHeight,
        bufferW: x.gl.drawingBufferWidth,
        bufferH: x.gl.drawingBufferHeight,
        samples: x.gl.getParameter(x.gl.SAMPLES),
        attrs: x.gl.getContextAttributes(),
        name: x.canvas.dataset.orreryWebgl !== undefined ? 'orrery' : 'globe',
      }))
    return {
      heapMB: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1)) : null,
      orrery: c
        ? {
            geometries: Number(c.dataset.orreryGeometries),
            textures: Number(c.dataset.orreryTextures),
            programs: Number(c.dataset.orreryPrograms),
            calls: Number(c.dataset.orreryCalls),
          }
        : null,
      globe: g?.renderer?.info
        ? {
            geometries: g.renderer.info.memory.geometries,
            textures: g.renderer.info.memory.textures,
            programs: g.renderer.info.programs?.length ?? 0,
            calls: g.renderer.info.render.calls,
            textureWidth: g.canvas?.dataset?.globeTextures ?? null,
            bloom: g.canvas?.dataset?.globeBloom ?? null,
          }
        : null,
      contexts,
      timing: window.__spikeT ?? null,
      shownAt: window.__spikeShownAt ?? null,
      timeOrigin: performance.timeOrigin,
    }
  })
  const procs = await processTimes(browserCdp)
  const rssMB = {}
  for (const p of procs) {
    try {
      const kb = Number(execFileSync('ps', ['-o', 'rss=', '-p', String(p.id)]).toString().trim())
      rssMB[p.type] = (rssMB[p.type] ?? 0) + Math.round(kb / 1024)
    } catch {
      // the process went away
    }
  }
  return { ...inPage, rssMB }
}

/** The bytes a drawing buffer holds: colour and depth, times its samples (an estimate). */
function bufferMB(ctx) {
  const px = ctx.bufferW * ctx.bufferH
  const samples = Math.max(1, ctx.samples ?? 1)
  const colour = px * 4 * samples
  const resolve = samples > 1 ? px * 4 : 0
  const depth = ctx.attrs?.depth || ctx.attrs?.stencil ? px * 4 * samples : 0
  return Number(((colour + resolve + depth) / 1048576).toFixed(1))
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-angle=metal',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--enable-precise-memory-info',
    ],
  })
  const browserCdp = await browser.newBrowserCDPSession()
  const ctx = await browser.newContext(context)
  const page = await ctx.newPage()
  await page.addInitScript(installCollectors)
  page.on('console', (m) => {
    if (/spike|globe|webgl/i.test(m.text())) console.error('[page]', m.text())
  })
  page.on('pageerror', (e) => console.error('[pageerror]', e.message))

  // Offline Sun (the spec helpers do the same) so nothing waits on NOAA.
  await page.route('https://services.swpc.noaa.gov/**', (route) =>
    route.fulfill({ status: 503, contentType: 'text/plain', body: 'spike' }),
  )
  const snapshot = {}
  if (record) {
    await page.route('**/api/**', async (route) => {
      if (route.request().method() !== 'GET') return route.abort()
      const url = new URL(route.request().url())
      const key = `${route.request().method()} ${url.pathname}${url.search}`
      const res = await fetch(`${prod}${url.pathname}${url.search}`, {
        method: route.request().method(),
        headers: { 'user-agent': 'observatory-spike-282 (recording one snapshot)' },
      })
      const body = await res.text()
      const headers = {}
      for (const [k, v] of res.headers) {
        if (k === 'content-type' || k.startsWith('x-')) headers[k] = v
      }
      snapshot[key] = { status: res.status, headers, body }
      await route.fulfill({ status: res.status, headers, body })
    })
  } else {
    const saved = JSON.parse(readFileSync(String(snapshotPath), 'utf8'))
    await page.route('**/api/**', async (route) => {
      const url = new URL(route.request().url())
      const hit = saved[`${route.request().method()} ${url.pathname}${url.search}`]
      if (hit) await route.fulfill({ status: hit.status, headers: hit.headers, body: hit.body })
      else await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' })
    })
  }

  const query = new URLSearchParams({ next: '1' })
  if (mode !== 'none') query.set('spike', mode)
  if (tier) query.set('tier', String(tier))
  await page.goto(`${base}/?${query.toString()}`)
  const canvas = page.locator('canvas[data-orrery-webgl]')
  await canvas.waitFor({ state: 'attached', timeout: 90_000 })
  await page.waitForFunction(
    () => /^(running|skipped)$/.test(document.querySelector('canvas[data-orrery-webgl]')?.dataset.orrerySweep ?? ''),
    null,
    { timeout: 90_000 },
  )
  if ((await canvas.getAttribute('data-orrery-sweep')) === 'running') {
    await page.getByRole('button', { name: 'Skip opening' }).click()
  }
  await page.waitForFunction(
    () => document.querySelector('canvas[data-orrery-webgl]')?.dataset.orreryDrifting === 'true',
    null,
    { timeout: 90_000 },
  )
  await page.waitForTimeout(6_000) // data lands, the home settles

  const result = { args: { mode, vp, tier, idle, base }, at: new Date().toISOString() }
  result.homeMemory = await memoryNow(page, browserCdp)
  result.homeWindow = await measure(page, browserCdp, 'home, drifting, 5 s', async () => {
    await page.waitForTimeout(5_000)
  })

  if (PHONE) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpuRate })

  // Frames, in a run apart from the timing: the screencast perturbs it.
  let stopFrames = async () => 0
  if (framesDir) {
    mkdirSync(String(framesDir), { recursive: true })
    const cdp = await ctx.newCDPSession(page)
    let n = 0
    cdp.on('Page.screencastFrame', (f) => {
      const file = join(String(framesDir), `f${String(n).padStart(4, '0')}-${f.metadata.timestamp.toFixed(3)}.jpg`)
      n += 1
      writeFileSync(file, Buffer.from(f.data, 'base64'))
      void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId })
    })
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, everyNthFrame: 1 })
    stopFrames = async () => {
      await cdp.send('Page.stopScreencast')
      return n
    }
  }

  let arrivedAtMs = null
  result.arrival = await measure(page, browserCdp, 'arrival: flight to Earth + 3 s', async () => {
    const t0 = Date.now()
    await page.evaluate(() => {
      window.__flightStart = performance.now()
      window.location.hash = '#place=earth'
    })
    await page.waitForFunction(
      () => {
        const c = document.querySelector('canvas[data-orrery-webgl]')
        const p = window.__spikeProbe?.()
        const target = window.innerWidth >= 900 ? 200 : 67
        // Arrived: Earth at its arrival size (the prototype's framing) and the drift running.
        return (
          c?.dataset.orreryFocus === 'Earth' &&
          c?.dataset.orreryDrifting === 'true' &&
          p !== null &&
          p !== undefined &&
          Math.abs(p.radiusPx - target) < 2
        )
      },
      null,
      { timeout: 60_000 },
    )
    arrivedAtMs = Date.now() - t0
    await page.waitForTimeout(3_000)
    return { arrivedAfterMs: arrivedAtMs }
  })
  if (framesDir) {
    // A little more, so the fade and the settle are in the frames.
    await page.waitForTimeout(1_500)
    result.screencastFrames = await stopFrames()
  }
  result.afterArrivalMemory = await memoryNow(page, browserCdp)

  if (idle) {
    await page.keyboard.press('Shift')
    await page.waitForFunction(
      () => document.querySelector('canvas[data-orrery-webgl]')?.dataset.orreryDrifting === 'false',
      null,
      { timeout: 10_000 },
    )
  }
  result.settled = await measure(
    page,
    browserCdp,
    idle ? 'settled 10 s, drift held (orrery idle)' : 'settled 10 s, drift on',
    async () => {
      await page.waitForTimeout(lockedSettleMs)
    },
  )
  result.settledMemory = await memoryNow(page, browserCdp)
  result.bufferMBEstimate = result.settledMemory.contexts.map((c) => ({ name: c.name, mb: bufferMB(c) }))
  result.probe = await page.evaluate(() => {
    const p = window.__spikeProbe?.()
    const rect = document.querySelector('canvas[data-orrery-webgl]')?.getBoundingClientRect()
    return p && rect ? { ...p, left: rect.left, top: rect.top } : null
  })

  if (record && snapshotPath) {
    writeFileSync(String(snapshotPath), JSON.stringify(snapshot))
    console.error(`recorded ${Object.keys(snapshot).length} responses at ${new Date().toISOString()}`)
  }
  await browser.close()
  const text = JSON.stringify(result, null, 2)
  if (outPath) writeFileSync(String(outPath), text)
  else console.log(text)
}

if (!record && !existsSync(String(snapshotPath ?? ''))) {
  console.error('Pass --snapshot FILE (recorded once with --record).')
  process.exit(2)
}
await main()
