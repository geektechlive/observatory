/* global window, document, requestAnimationFrame, MutationObserver */
/**
 * Cold-load measurement of the home page on a phone (#290): the classic home (`/?next=0`)
 * against the redesign's home (`/?next=1`), on a real deployment, never in `pnpm verify`.
 * Kept so the flip (#292) can be re-measured under the same conditions; the numbers and how
 * to read them are in docs/reference/bundle-and-loading.md ("The home page as the orrery").
 *
 *   node scripts/perf-home.mjs <fast|slow4g> [runsPerPage=5] [out.jsonl] [baseUrl]
 *   node scripts/perf-home-report.mjs out.jsonl [--urls slow4g]
 *
 * Playwright chromium on the Mac's GPU (Metal), the 'iPhone 13' descriptor, a fresh browser
 * per run (cold cache, no reused connections), classic and preview interleaved, 12 s apart
 * (the zone's /api/ rule allows 50 requests per 10 s). `slow4g` is Chrome DevTools' Slow 4G
 * preset plus a 4x CPU slowdown. One JSON line per run.
 */
import { appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { chromium, devices } from '@playwright/test'

const [condition = 'fast', runsArg = '5', out = join(tmpdir(), 'perf-home.jsonl'), baseArg] =
  process.argv.slice(2)
const BASE = (baseArg ?? 'https://observatory.geektechlive.com').replace(/\/$/, '')
const RUNS = Number(runsArg)
const CAP_MS = 60_000
const GAP_MS = 12_000

// Chrome DevTools' "Slow 4G" (devtools-frontend front_end/core/sdk/NetworkManager.ts): latency
// 150 ms x 3.75, 1.6 Mbps x 0.9 down, 750 kbps x 0.9 up. Throughput is bytes per second.
const SLOW_4G = {
  offline: false,
  latency: 150 * 3.75,
  downloadThroughput: ((1.6 * 1000 * 1000) / 8) * 0.9,
  uploadThroughput: ((750 * 1000) / 8) * 0.9,
}

const iphone = { ...devices['iPhone 13'] }
delete iphone.defaultBrowserType

/** Runs in the page before its scripts. Times are performance.now(): ms since timeOrigin. */
function pageProbe() {
  const p = { paints: {}, lcp: null, lcpEl: null, longTasks: [], marks: {}, sweepStates: [] }
  window.__perf = p
  const mark = (k) => {
    if (p.marks[k] === undefined) p.marks[k] = performance.now()
  }
  // The next frame after an insertion stands for when it was painted.
  const markPainted = (k) => {
    if (p.marks[k] !== undefined) return
    p.marks[k] = -1
    requestAnimationFrame(() => {
      p.marks[k] = performance.now()
    })
  }
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) p.paints[e.name] = e.startTime
  }).observe({ type: 'paint', buffered: true })
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      p.lcp = e.startTime
      const el = e.element
      p.lcpEl = el
        ? `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 40)}"`
        : e.url
    }
  }).observe({ type: 'largest-contentful-paint', buffered: true })
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) p.longTasks.push([e.startTime, e.duration])
  }).observe({ type: 'longtask', buffered: true })
  const check = () => {
    const poster = document.querySelector('[data-next-poster]')
    if (poster) markPainted('posterShown')
    if (poster?.getAttribute('data-state') === 'lifting') mark('posterLifting')
    if (!poster && p.marks.posterShown !== undefined) mark('posterGone')
    const mode = document.querySelector('[data-orrery-mode]')?.getAttribute('data-orrery-mode')
    if (mode === 'webgl') mark('orreryWebgl')
    if (mode === 'unavailable') mark('orreryUnavailable')
    const draws = document.querySelector('canvas[data-orrery-draws]')
    if (Number(draws?.getAttribute('data-orrery-draws') ?? 0) >= 1) mark('orreryFirstDraw')
    const sweep = document.querySelector('[data-orrery-sweep]')?.getAttribute('data-orrery-sweep')
    const last = p.sweepStates.at(-1)
    if (sweep && last?.[0] !== sweep) p.sweepStates.push([sweep, performance.now()])
    if (document.querySelector('canvas[data-globe-textures]')) mark('globeRenderer')
    if (document.querySelector('[data-globe-mode]')) mark('globeHost')
  }
  const start = () => {
    check()
    new MutationObserver(check).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [
        'data-state',
        'data-orrery-mode',
        'data-orrery-draws',
        'data-orrery-sweep',
        'data-globe-textures',
        'data-globe-mode',
      ],
    })
  }
  if (document.documentElement) start()
  else document.addEventListener('DOMContentLoaded', start)
}

function kindOf(type, url) {
  if (/\.(webp|png|jpe?g|avif|gif|svg)(\?|$)/.test(url)) return 'image'
  if (/\.glb(\?|$)/.test(url)) return 'model'
  if (url.includes('/api/')) return 'api'
  const byType = {
    Document: 'document',
    Script: 'script',
    Stylesheet: 'css',
    Font: 'font',
    Image: 'image',
    Fetch: 'fetch',
    XHR: 'fetch',
  }
  return byType[type] ?? 'other'
}

async function waitForSettled(page, pageKind) {
  const settled =
    pageKind === 'preview'
      ? () => {
          const s = document.querySelector('[data-orrery-sweep]')?.getAttribute('data-orrery-sweep')
          return (s === 'done' || s === 'skipped') && !document.querySelector('[data-next-poster]')
        }
      : () => window.__perf.lcp !== null && !!document.querySelector('canvas[data-globe-textures]')
  try {
    await page.waitForFunction(settled, null, { timeout: CAP_MS, polling: 500 })
    return false
  } catch {
    return true
  }
}

function watchNetwork(cdp) {
  const reqs = new Map()
  const state = { docTs: null }
  cdp.on('Network.requestWillBeSent', (e) => {
    if (state.docTs === null && e.type === 'Document') state.docTs = e.timestamp
    reqs.set(e.requestId, { url: e.request.url, start: e.timestamp, type: e.type })
  })
  cdp.on('Network.responseReceived', (e) => {
    const r = reqs.get(e.requestId)
    if (!r) return
    const h = e.response.headers ?? {}
    Object.assign(r, {
      status: e.response.status,
      type: e.type,
      cf: h['cf-cache-status'] ?? '',
      xcache: h['x-cache'] ?? '',
    })
  })
  cdp.on('Network.loadingFinished', (e) => {
    const r = reqs.get(e.requestId)
    if (r) Object.assign(r, { end: e.timestamp, bytes: e.encodedDataLength })
  })
  cdp.on('Network.loadingFailed', (e) => {
    const r = reqs.get(e.requestId)
    if (r) Object.assign(r, { end: e.timestamp, bytes: 0, failed: e.errorText })
  })
  // Times are ms after the document request (the CDP clock), close to the page's timeOrigin.
  const ms = (t) =>
    t === undefined || state.docTs === null ? null : Math.round((t - state.docTs) * 1000)
  return () =>
    [...reqs.values()]
      .filter((r) => !r.url.startsWith('data:'))
      .map((r) => ({
        path: r.url.startsWith(BASE) ? r.url.slice(BASE.length) : r.url,
        kind: kindOf(r.type, r.url),
        status: r.status ?? null,
        cf: r.cf ?? '',
        xcache: r.xcache ?? '',
        startMs: ms(r.start),
        endMs: ms(r.end),
        bytes: r.bytes ?? 0,
        failed: r.failed ?? null,
      }))
}

async function oneRun(pageKind, run) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  })
  const context = await browser.newContext(iphone)
  const page = await context.newPage()
  await page.addInitScript(pageProbe)
  const cdp = await context.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  if (condition === 'slow4g') {
    await cdp.send('Network.emulateNetworkConditions', SLOW_4G)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  }
  const requests = watchNetwork(cdp)
  const at = new Date().toISOString()
  await page.goto(`${BASE}/?next=${pageKind === 'preview' ? '1' : '0'}`, {
    waitUntil: 'load',
    timeout: 90_000,
  })
  const capped = await waitForSettled(page, pageKind)
  await page.waitForTimeout(3000) // the long-task and network tail
  const perf = await page.evaluate(() => {
    let flag
    try {
      flag = localStorage.getItem('observatory.next')
    } catch {
      flag = 'unreadable'
    }
    return {
      ...window.__perf,
      endAt: performance.now(),
      flag,
      dom: {
        orreryPage: !!document.querySelector('[data-orrery-page]'),
        sweep:
          document.querySelector('[data-orrery-sweep]')?.getAttribute('data-orrery-sweep') ?? null,
        globe: !!document.querySelector('[data-globe-mode]'),
      },
    }
  })
  await browser.close()
  const rec = { condition, pageKind, run, at, capped, perf, requests: requests() }
  appendFileSync(out, `${JSON.stringify(rec)}\n`)
  const m = perf.marks
  const r = (v) => Math.round(v ?? -1)
  console.log(
    `${condition} ${pageKind} #${String(run)}: fcp=${r(perf.paints['first-contentful-paint'])} poster=${r(m.posterShown)} draw=${r(m.orreryFirstDraw)} lift=${r(m.posterLifting)} flag=${String(perf.flag)} 429s=${String(rec.requests.filter((q) => q.status === 429).length)} capped=${String(capped)}`,
  )
}

for (let i = 1; i <= RUNS; i++) {
  // Interleaved, so the edge cache's warmth favours neither page.
  for (const kind of i % 2 === 1 ? ['classic', 'preview'] : ['preview', 'classic']) {
    try {
      await oneRun(kind, i)
    } catch (err) {
      console.log(`${condition} ${kind} #${String(i)}: ERROR ${String(err).slice(0, 300)}`)
    }
    await new Promise((resolve) => setTimeout(resolve, GAP_MS))
  }
}
