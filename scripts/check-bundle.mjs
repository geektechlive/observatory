#!/usr/bin/env node
/**
 * Bundle budget (ROCI v2, #46). Runs in `pnpm verify` after the build.
 *
 * The globe is the default view, so anything in the entry chunk is on every
 * visitor's critical path. The Sep 2026 spike imported three.js statically and
 * grew the entry from 181 to 315 kB gzip; three.js must live in a lazy chunk,
 * behind the SVG globe's first paint. Textures are budgeted by bytes here and by
 * VRAM in the renderer (w x h x 4 x 1.33 per texture).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

/**
 * Measured 2026-10-11 after Phase 1: WorldMap 279.7 kB gzip (it gets +5%). Since the flip (#292,
 * 2026-12-03) the entry is 112,374 bytes gzip (index 8,080 + vendor 103,844 + runtime 450), down
 * from 157,315, so `entryGzip` is 125 kB: 12.6 kB of headroom, a tripwire again. The lazy
 * three.js chunk measured 131.2 kB gzip with the classic Earth shader (#46) and 148.1 kB now, in
 * the 160 kB budget.
 */
export const BUDGETS = {
  entryGzip: 125_000,
  // Files in the first load (entry plus modulepreloads), a tripwire against runaway
  // splitting (#101 once went from 4 to 9). Not a target: HTTP/2 has no 6-connection limit.
  firstLoadFiles: 8,
  lazyThreeGzip: 160_000,
  // #376: maplibre-gl 6.16.0 to 6.20.0 took WorldMap to 296.4 kB gzip; 299 kB leaves ~2.6 kB.
  worldMapGzip: 299_000,
  // #91 measured OrreryPage 11.4 kB and OrreryRenderer 7.0 kB gzip with the planets
  // only; #92/#93/#98 add asteroids, craft and satellites, so each gets room to 30 kB.
  // With the satellites (#98) OrreryPage measured 29.7 kB and OrreryRenderer 23.3 kB, so
  // 34 kB leaves room for #99's comets.
  // The satellite browser (#158, 4.4 kB gzip) briefly lived inside OrreryPage because as a
  // chunk of its own it split the first load (#162). vite.config.ts now pins everything the
  // entry imports statically into two chunks, so it is its own chunk again. With it out,
  // OrreryPage measured 34.7 kB and OrreryRenderer 24.4 kB (2026-11-08); 38 kB leaves room.
  // #268 moved the spacecraft fly-in into the orrery: OrreryPage 37.7 to 38.7 kB, and
  // OrreryRenderer 26.4 to 36.3 kB, mostly the stars and the close-up's framing maths moved
  // in from the DetailView chunk (now 3.2 kB). 42 kB leaves room.
  // #279 (the ship camera and drift, with its review fixes) took OrreryRenderer from 41,202 to
  // 43,508 bytes gzip (+2,306); 44 kB leaves room.
  // #283 (the seam the Earth stop's markers draw through: a per-frame hook, Earth's skin and an
  // arrival size) took OrreryRenderer from 43,883 to 44,085 bytes gzip (+202); 44.5 kB leaves room.
  // #287 (the scene layer seam the news pulse and the DSN lines draw through) took it from 44,301
  // to 44,551 (+250); 45 kB leaves room.
  // #296 (the night side on Earth's skin: the Lambert shader splice, the Sun direction in the skin's
  // space and the night map's load and release) took OrreryRenderer from 44,550 to 45,452 (+902,
  // gzip -9); 46 kB leaves room. The entry rose 6 bytes (index.js 51,841 to 51,847).
  // #347 and #355 (a body in front of the stop fades: the cover test, the fade and the opacity
  // write; moon orbits fade behind the moon: the head vertex) took OrreryRenderer from 45,717 to
  // 46,359 (+642, gzip -9); 46.5 kB leaves room. The entry went from 156,539 to 156,535 (-4).
  // #349, #348, #343 and #360 (the landed mark; the stop's elevation; moons and craft fade, a
  // CoverSet and a per-mesh material swap; allocation-free walks) took OrreryRenderer from 46,359
  // to 47,002 (+643, gzip -9); 47.5 kB leaves room. The first load is unchanged by these (the
  // entry gzip is below, the same shape as before).
  // #294 and #301 (the visitor's motion pause: a DriftState flag and the scene layer's gate; the
  // stop's fit to the free stage after Expand: stopFitPx and refitStop) took OrreryRenderer from
  // 47.2 kB to 47,532 bytes (gzip -9, as printed by this check before and after); 48 kB leaves
  // room. The entry gzip is 156.6 kB before and after (+0.0 as printed).
  // #333 (the live Sun image's start can be held until the preview's poster lifts: StartGate)
  // took OrreryRenderer from 47,945 to 48,028 (+83, gzip -9); 48.5 kB leaves room. The entry is
  // unchanged by it (its +0.4 kB is #334's early craft request).
  // #394 (the view inset eases: InsetEase, the frame's step, the resize cut) took OrreryRenderer
  // from 48,211 to 48,598 (+387, gzip -9, builds of the parent commit and of this one); 49 kB
  // leaves room. The entry is 8,058 to 8,060 (+2, the renamed chunk's hash), vendor and the
  // runtime are byte for byte the same size.
  orreryGzip: 49_000,
  satBrowserGzip: 6_000,
  textureBytes: 1_500_000,
  // #105 measured the orrery's planet maps and ring strip at 486 kB together (Earth reuses
  // the globe's day-2048). They load with the orrery tab, never with the page. The preview's Earth
  // adds the globe's night-2048 (64.7 kB, #296) on top, only while the night side is on.
  planetTextureTotal: 700_000,
  // #98 measured the satellite worker at 69.3 kB gzip: satellite.js with its embedded
  // single-thread WASM (the #97 bulk worker alone was ~44 kB) plus zod for the body check.
  // #137 dropped the WASM path, which the CSP blocks (ADR 0011): 69.6 -> 35.7 kB gzip.
  satWorkerGzip: 40_000,
  // #115 measured the ten spacecraft models at 110-426 kB each, 2.16 MB together. Only the
  // focused craft's model loads, so the total is disk, not a visitor's download. The total
  // is sized for all of tier A (#194, docs/reference/satellite-models.md, "Budget plan"):
  // 7.27 MB with the third batch, Fermi and ICESat-2. Per model 850 kB, raised from 500 kB for
  // ICESat-2, whose solar arrays are kept unsimplified.
  craftModelBytes: 850_000,
  craftModelTotal: 8_500_000,
  // three's GLTFLoader, fetched with the first craft model (#115).
  gltfLoaderGzip: 30_000,
  // The orrery's guide drawer (#159): lessons, reference copy and the glossary, fetched
  // on the first open. Measured 8.7 kB gzip, plus a small glossary chunk it shares with
  // the inspector's term buttons. 12.6 kB once the folding rail's detail moved into its
  // "The controls" section (#273).
  orreryGuideGzip: 14_000,
  // The "Look closer" view (#203): its own canvas, scene and chrome, fetched on the first
  // open. It shares three.js and GLTFLoader with the orrery, so the chunk is small. The
  // fly-in (#261) adds its sky, flight and 287 bright stars: 4.4 kB to about 10.6 kB.
  detailViewGzip: 12_000,
}

const THREE_MARKER = 'WebGLRenderer'
// satellite.js's SatRecError names survive minification. It loads with the first
// orbit to propagate, not with the page (#97): in the first load it cost ~5 kB gzip
// and split the first-load code into 18 chunks.
const SGP4_MARKER = 'SemiLatusRectumBelowZero'
// WebAssembly.instantiate/compile(Streaming), new WebAssembly.Module or .Instance: compiling WASM,
// as opposed to feature-detecting it (#137).
const WASM_MARKER = /\bWebAssembly\s*\.\s*(?:instantiate|compile|Module|Instance)/
// The orrery (#91) is a whole page behind its tab: its page and renderer name these in
// markup and on the canvas, and neither may reach the first load.
const ORRERY_MARKERS = ['data-orrery-page', 'orreryWebgl']
// The satellite worker (#98) and its catalogue load with the orrery's satellite layer:
// the client names the worker file, the catalogue names its debris groups.
const SAT_MARKERS = ['sats.worker', 'fengyun-1c-debris']
// The guide drawer (#159) names this on its root element; it lives in its own chunk,
// loaded on first open, and may reach neither the first load nor the orrery page's chunk.
const GUIDE_MARKER = 'data-guide-drawer'
// The detail view (#203) names this on its root element; same rules as the guide.
const DETAIL_MARKER = 'data-detail-view'

// `import{a as b}from"./x.js"`, `import"./x.js"`, `export{a}from"./x.js"` and their spaced
// forms. A dynamic `import("./x.js")` has no clause or quote right after `import`.
const STATIC_IMPORT =
  /\b(?:import|export)\s*(?:[\w$*\s,{}]*?\bfrom\s*)?["'`]\.\/([^"'`/]+\.js)["'`]/g

/** The `assets/` files reachable from `entryPath` through static imports (entry excluded). */
function staticGraph(distDir, entryPath) {
  const seen = new Set()
  const queue = [entryPath]
  while (queue.length > 0) {
    const path = queue.pop()
    const file = join(distDir, path)
    if (!existsSync(file)) continue
    for (const m of readFileSync(file, 'utf8').matchAll(STATIC_IMPORT)) {
      const dep = `assets/${m[1]}`
      if (dep === entryPath || seen.has(dep)) continue
      seen.add(dep)
      queue.push(dep)
    }
  }
  return seen
}
const gz = (buf) => gzipSync(buf, { level: 9 }).length
const kb = (n) => `${(n / 1000).toFixed(1)} kB`

/** @returns {{ ok: boolean, rule: string, detail: string }[]} */
export function checkBundle(distDir, budgets = BUDGETS) {
  const findings = []
  const add = (rule, ok, detail) => findings.push({ rule, ok, detail })

  const html = readFileSync(join(distDir, 'index.html'), 'utf8')
  const entryMatch = /<script[^>]+type="module"[^>]+src="\/(assets\/[^"]+\.js)"/.exec(html)
  add(
    'entry-found',
    Boolean(entryMatch),
    entryMatch ? entryMatch[1] : 'index.html names no module script',
  )
  if (!entryMatch) return findings

  // First-load JavaScript is the entry plus every chunk it imports statically, which Vite
  // lists as modulepreload links. Since #75 split the console Rest panels out, the code
  // they share with the entry sits in its own chunk; measuring the entry file alone
  // read 140.8 kB while first paint still loaded about 180 kB.
  const entryPath = entryMatch[1]
  const preloads = [
    ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/(assets\/[^"]+\.js)"/g),
  ].map((m) => m[1])
  const initial = [entryPath, ...preloads]
  const bodies = initial.map((path) => readFileSync(join(distDir, path)))
  const initialGzip = bodies.reduce((sum, body) => sum + gz(body), 0)
  const parts = preloads.length > 0 ? ` + ${preloads.join(', ')}` : ''
  add(
    'entry-gzip',
    initialGzip <= budgets.entryGzip,
    `${entryPath}${parts} ${kb(initialGzip)} gzip (budget ${kb(budgets.entryGzip)})`,
  )

  // #155: no chain. A file the entry reaches through static imports but index.html does
  // not preload is requested only after its parent has arrived and run; on a phone that
  // is a round trip each (#168 measured the orrery's two hops at ~530 ms on desktop).
  const reached = staticGraph(distDir, entryPath)
  const unlisted = [...reached].filter((p) => !initial.includes(p))
  add(
    'first-load-no-chain',
    unlisted.length === 0,
    unlisted.length === 0
      ? `all ${reached.size} files of the entry's static import graph are modulepreloaded`
      : `${unlisted.join(', ')} imported statically but not in index.html's modulepreload list: the browser finds it only after its parent runs`,
  )
  // A tripwire against accidental fragmentation, not a target: over HTTP/2 the count costs
  // a request each and slightly worse compression, never a connection limit.
  const maxFiles = budgets.firstLoadFiles ?? BUDGETS.firstLoadFiles
  add(
    'first-load-files',
    initial.length <= maxFiles,
    `${initial.length} files (ceiling ${maxFiles})`,
  )

  const withThree = initial.filter((_, i) => bodies[i].includes(THREE_MARKER))
  add(
    'entry-has-no-three',
    withThree.length === 0,
    withThree.length > 0
      ? `${withThree.join(', ')} contains ${THREE_MARKER}: three.js must be a lazy chunk`
      : 'three.js not in first-load chunks',
  )
  const withSgp4 = initial.filter((_, i) => bodies[i].includes(SGP4_MARKER))
  add(
    'entry-has-no-sgp4',
    withSgp4.length === 0,
    withSgp4.length > 0
      ? `${withSgp4.join(', ')} contains ${SGP4_MARKER}: satellite.js must load on first use (src/lib/orbit/loadPropagate.ts)`
      : 'satellite.js not in first-load chunks',
  )

  const withOrrery = initial.filter((_, i) => ORRERY_MARKERS.some((m) => bodies[i].includes(m)))
  add(
    'entry-has-no-orrery',
    withOrrery.length === 0,
    withOrrery.length > 0
      ? `${withOrrery.join(', ')} contains orrery code: it must load with its tab (App.tsx lazy OrreryPage)`
      : 'orrery not in first-load chunks',
  )

  const withSats = initial.filter((_, i) => SAT_MARKERS.some((m) => bodies[i].includes(m)))
  add(
    'entry-has-no-sat-worker',
    withSats.length === 0,
    withSats.length > 0
      ? `${withSats.join(', ')} contains satellite worker or catalogue code: it must load on first use (loadSatWorker.ts)`
      : 'satellite worker and catalogue not in first-load chunks',
  )

  const withGuide = initial.filter((_, i) => bodies[i].includes(GUIDE_MARKER))
  add(
    'entry-has-no-guide',
    withGuide.length === 0,
    withGuide.length > 0
      ? `${withGuide.join(', ')} contains the guide drawer: it must load on first open (OrreryPage.tsx lazy OrreryGuide)`
      : 'guide drawer not in first-load chunks',
  )

  const withDetail = initial.filter((_, i) => bodies[i].includes(DETAIL_MARKER))
  add(
    'entry-has-no-detail',
    withDetail.length === 0,
    withDetail.length > 0
      ? `${withDetail.join(', ')} contains the detail view: it must load on first open (OrreryPage.tsx lazy DetailView)`
      : 'detail view not in first-load chunks',
  )

  // #137: the CSP has no 'wasm-unsafe-eval' (ADR 0011), so production can never compile
  // WebAssembly. Code that tries is dead weight (the satellite worker's BulkPropagator
  // was ~34 kB gzip of it), so no chunk may carry it.
  const withWasm = readdirSync(join(distDir, 'assets')).filter(
    (name) =>
      name.endsWith('.js') && WASM_MARKER.test(readFileSync(join(distDir, 'assets', name), 'utf8')),
  )
  add(
    'no-wasm',
    withWasm.length === 0,
    withWasm.length > 0
      ? `${withWasm.join(', ')} instantiates WebAssembly, which the CSP blocks (ADR 0011)`
      : 'no chunk instantiates WebAssembly',
  )

  let sawOrreryPage = false
  let sawGuideChunk = false
  let sawDetailChunk = false
  for (const name of readdirSync(join(distDir, 'assets'))) {
    if (!name.endsWith('.js') || initial.includes(`assets/${name}`)) continue
    const body = readFileSync(join(distDir, 'assets', name))
    if (name.startsWith('OrreryGuide-')) {
      sawGuideChunk = true
      const size = gz(body)
      add(
        'orrery-guide-gzip',
        size <= budgets.orreryGuideGzip,
        `${name} ${kb(size)} gzip (budget ${kb(budgets.orreryGuideGzip)})`,
      )
    } else if (name.startsWith('DetailView-')) {
      sawDetailChunk = true
      const size = gz(body)
      add(
        'orrery-detail-gzip',
        size <= budgets.detailViewGzip,
        `${name} ${kb(size)} gzip (budget ${kb(budgets.detailViewGzip)})`,
      )
    } else if (name.startsWith('SatBrowser-')) {
      const size = gz(body)
      add(
        'sat-browser-gzip',
        size <= budgets.satBrowserGzip,
        `${name} ${kb(size)} gzip (budget ${kb(budgets.satBrowserGzip)})`,
      )
    } else if (name.startsWith('sats.worker-')) {
      const size = gz(body)
      add(
        'sat-worker-gzip',
        size <= budgets.satWorkerGzip,
        `${name} ${kb(size)} gzip (budget ${kb(budgets.satWorkerGzip)})`,
      )
    } else if (name.startsWith('GLTFLoader-')) {
      const size = gz(body)
      add(
        'gltf-loader-gzip',
        size <= budgets.gltfLoaderGzip,
        `${name} ${kb(size)} gzip (budget ${kb(budgets.gltfLoaderGzip)})`,
      )
    } else if (name.startsWith('OrreryPage-') || name.startsWith('OrreryRenderer-')) {
      if (name.startsWith('OrreryPage-')) {
        sawOrreryPage = true
        add(
          'orrery-page-has-no-guide',
          !body.includes(GUIDE_MARKER),
          body.includes(GUIDE_MARKER)
            ? `${name} contains the guide drawer: it must stay a separate lazy chunk`
            : `${name} does not contain the guide drawer`,
        )
        add(
          'orrery-page-has-no-detail',
          !body.includes(DETAIL_MARKER),
          body.includes(DETAIL_MARKER)
            ? `${name} contains the detail view: it must stay a separate lazy chunk`
            : `${name} does not contain the detail view`,
        )
      }
      const size = gz(body)
      add(
        'orrery-gzip',
        size <= budgets.orreryGzip,
        `${name} ${kb(size)} gzip (budget ${kb(budgets.orreryGzip)})`,
      )
    } else if (body.includes(THREE_MARKER)) {
      const size = gz(body)
      add(
        'lazy-three-gzip',
        size <= budgets.lazyThreeGzip,
        `${name} ${kb(size)} gzip (budget ${kb(budgets.lazyThreeGzip)})`,
      )
    } else if (name.startsWith('WorldMap-')) {
      const size = gz(body)
      add(
        'worldmap-gzip',
        size <= budgets.worldMapGzip,
        `${name} ${kb(size)} gzip (budget ${kb(budgets.worldMapGzip)})`,
      )
    }
  }

  // A rename of the guide's chunk must not quietly switch its budget off.
  if (sawOrreryPage) {
    add(
      'orrery-guide-found',
      sawGuideChunk,
      sawGuideChunk
        ? 'OrreryGuide chunk found'
        : 'no OrreryGuide-*.js chunk next to OrreryPage: its budget rule would not run',
    )
  }

  if (sawOrreryPage) {
    add(
      'orrery-detail-found',
      sawDetailChunk,
      sawDetailChunk
        ? 'DetailView chunk found'
        : 'no DetailView-*.js chunk next to OrreryPage: its budget rule would not run',
    )
  }

  const textureDir = join(distDir, 'textures')
  if (existsSync(textureDir)) {
    for (const name of readdirSync(textureDir)) {
      const stat = statSync(join(textureDir, name))
      if (!stat.isFile()) continue
      add(
        'texture-bytes',
        stat.size <= budgets.textureBytes,
        `textures/${name} ${kb(stat.size)} (budget ${kb(budgets.textureBytes)})`,
      )
    }
  }

  const planetDir = join(distDir, 'textures', 'planets')
  if (existsSync(planetDir)) {
    let total = 0
    for (const name of readdirSync(planetDir)) {
      const bytes = statSync(join(planetDir, name)).size
      total += bytes
      add(
        'planet-texture-bytes',
        bytes <= budgets.textureBytes,
        `textures/planets/${name} ${kb(bytes)} (budget ${kb(budgets.textureBytes)})`,
      )
    }
    add(
      'planet-texture-total',
      total <= budgets.planetTextureTotal,
      `textures/planets ${kb(total)} (budget ${kb(budgets.planetTextureTotal)})`,
    )
  }
  const modelDir = join(distDir, 'models', 'craft')
  if (existsSync(modelDir)) {
    let total = 0
    for (const name of readdirSync(modelDir)) {
      const bytes = statSync(join(modelDir, name)).size
      total += bytes
      add(
        'craft-model-bytes',
        bytes <= budgets.craftModelBytes,
        `models/craft/${name} ${kb(bytes)} (budget ${kb(budgets.craftModelBytes)})`,
      )
    }
    add(
      'craft-model-total',
      total <= budgets.craftModelTotal,
      `models/craft ${kb(total)} (budget ${kb(budgets.craftModelTotal)})`,
    )
  }
  add(
    'entry-has-no-craft-models',
    !html.includes('/models/craft/'),
    html.includes('/models/craft/')
      ? 'index.html names a craft model: they load with a focused craft (#115)'
      : 'no craft model in index.html',
  )
  add(
    'entry-has-no-planet-textures',
    !html.includes('/textures/planets/'),
    html.includes('/textures/planets/')
      ? 'index.html names a planet map: they load with the orrery tab (#105)'
      : 'no planet map in index.html',
  )
  return findings
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const findings = checkBundle(join(fileURLToPath(new URL('..', import.meta.url)), 'dist'))
  for (const f of findings) console.log(`${f.ok ? 'PASS' : 'FAIL'} ${f.rule}: ${f.detail}`)
  if (findings.some((f) => !f.ok)) process.exit(1)
}
