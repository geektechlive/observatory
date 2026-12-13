# Bundle and loading

How the first load is kept small and short, how lazy chunks are placed, what `check-bundle`
enforces, and what was measured. Decision on how far to go:
[ADR 0017](../decisions/0017-load-performance-floor.md).

> **Since the flip (2026-12-03, #292) the sections between here and "Baseline after the flip" are measured history of the classic site and the preview.** The code they name is deleted: `useHashView`, `useGlobeData`, `useLensSize`, `GlobeHost`, `src/lib/texturePreload.ts`, the `*ConsoleRest` files, `GlobeRenderer`, the Orrery dial tab's hover and idle prefetch, `orrery-preload.json` and its build plugin, and the `/?next=0` classic home. Read the numbers as what was true then.

## First-load budget (#75)

The `entry-gzip` budget is first-load JavaScript: the entry plus every chunk `index.html`
modulepreloads. Lazy-loading part of the app makes Vite split the code it shares with the entry
into a chunk the entry imports statically, so measuring the entry file alone under-reported by
about 40 kB. Since the flip (#292) the entry is small (see "Baseline after the flip" below) and the stops'
panels load lazily, in groups: `src/next/chunks/{earth,sun,sky,orbit}Panels.ts` re-export each group so
it stays one chunk. Import a stop panel from its group's module, never from its own file.

Budgets for lazy chunks are tripwires for accidental growth: a deliberate upgrade that pushes
one over raises it in the same commit, with the measured delta in the message. Only a rise in
`entry-gzip` is flagged to the owner, because it sets how fast the page appears
([ADR 0007](../decisions/0007-upgrade-dont-pin.md)).

## Chunking (#162)

Rolldown puts a module in the chunk named by the exact set of entries (the page plus every lazy
chunk) that import it (rolldown.rs/in-depth/automatic-code-splitting: "whether a module could be
put into the same common chunk is determined by if it is imported by the same entries"). A new
lazy chunk that reaches only part of what the page shares (JSX but no hook, `useState` alone)
gives that part its own set, so it leaves the shared chunk: `jsx-runtime-*` and `useQuery-*`
files appeared (#158, #159). (`JplLookup` did not split it; why was not checked.) Checked
2026-11-08 by adding a JSX-only stub chunk: 4 files became 5.

- **The fix is in `vite.config.ts`: two `codeSplitting` groups tagged `$initial`** (a module the
  entry imports statically, directly or not). `vendor` (priority 10, `node_modules`) takes the
  libraries, `app` takes our own code, whatever the lazy chunks use. The first load is
  `index`, `vendor` and a 599 B `rolldown-runtime` file (3 files; 150.6 kB gzip against 151.0 kB in
  4 files when the split landed, 151.9 kB on 2026-11-12), so a new lazy chunk can't split it. `tests/unit/vite-chunking.test.ts` pins the
  config. Library code now sits in `vendor`: an app-only edit (a dial label) left the `vendor`
  and `rolldown-runtime` file names unchanged, checked 2026-11-08.
- **Chains, not file counts, cost time (#155, #168).** The site is HTTP/2 (`nextHopProtocol`
  h2), which has no six-connection limit, so several first-load files download in parallel at
  little cost. What costs a round trip is a file found only after its parent runs. `check-bundle`
  fails `first-load-no-chain` when a file in the entry's static import graph is not in
  index.html's modulepreload list, and `first-load-files` above 8 files (printed every build).

## The orrery's code is requested together (#168)

`src/lib/orreryPrefetch.ts` has two paths.

- **Boot on `/orrery/`** (`main.tsx`, before React renders) really imports OrreryPage and
  OrreryRenderer in parallel (Vite's preload list for the renderer brings three.js along);
  App.tsx's lazy page uses the same loader.
- **(Deleted at the flip.) Pointer or focus on the Orrery dial tab, and 3 s after load once the browser is idle** (not
  for save-data or 2g) only inject `<link rel="modulepreload">` for the orrery's chunks, which
  downloads and compiles them without running them, so a phone does no main-thread work for a
  visitor who never opens the orrery.
- The vite.config.ts plugin `orreryPreloadManifest` writes the hashed file names to
  `orrery-preload.json` (deleted at the flip), which the helper fetched first. **It sits outside `/assets/` on purpose:
  `_headers` caches `/assets/*` as immutable, and an unhashed file there would go stale after a
  deploy.** The plugin fails the build if the OrreryPage/OrreryRenderer chunks are missing.
- `e2e/orrery-prefetch.spec.ts` checks that hovering the tab adds the links and mounts nothing.
- Keep orrery code out of `orreryPrefetch.ts`: it is in the first load.

### Measurements (2026-11-08)

- **One host** (Cloudflare previews of `92f840b`, of the #162 commit and of #168; cold, cache
  off, medians of 3, `perf3.mjs`). Production is a different host (first byte ~160 ms against
  ~135 ms), so it is not a baseline for a preview. First 3D frame: desktop 962 ms, 961 ms with
  #162 alone, 814 ms with #168 (runs 710-895 against 831-1149 before: noisy). Throttled phone
  (150 ms RTT, 1.6 Mbps, 4x CPU): 5912, 5809, 5640 ms. Earth FCP/LCP did not regress (phone 1732,
  1716, 1744 ms).
- **Waterfall:** on production the page started at 316 ms and the renderer and three.js at
  615 ms; on the #168 preview all three start together at 150 ms (desktop).
- **Why the phone gained little:** its waterfall (`waterfall3.mjs`) showed the orrery chunks
  starting at 1.54 s and three.js ending at 4.89 s, sharing the 1.6 Mbps link with
  `/api/orrery-bodies` (158 kB) and `/api/orrery-neo` (138 kB) and with Earth-view files a
  `#orrery` load never needed: `land-110m`, `EarthConsoleRest`, `/api/quakes`, `/api/eonet`, two
  more fonts. The cause was that the store started on `earth`; #167 fixed it (below).
- **Idle prefetch cost (phone profile, 12 s after load, long tasks, 3 runs each).** With
  `import()` on the idle path: 7073, 5819 and 3697 ms (median 5819). With modulepreload links:
  5718, 3960 and 3163 ms (median 3960, lower in each pairing). Run-to-run noise is large (the same
  build ranged 3.7-7.1 s), so treat it as a direction, not a size. Phone first 3D frame on a
  `#orrery` boot is 5422 ms (median of 3; boot is unchanged), desktop 715 ms.
- **Production after 151e622** (cold, cache off, medians of 3): desktop orrery first 3D frame
  0.81 s (1.40 s that morning), throttled phone 4.75 s (5.86 s), Earth page about 0.4 s desktop
  and 1.8 s phone. First load: 3 files, about 151 kB gzip.

## The first view comes from the address before the first render (#167)

Since ADR 0036 the view is the path (`/orrery/`, `/sun/`, `/sky/`, `/orbit/`; `/` is Earth) and
the hash holds only a view's own state (`/orrery/#focus=Mars`, `/#layers=iss,quakes`); old
`#orrery?…` links are rewritten in place. `src/lib/viewRoute.ts` is the one reader and writer; it
has no imports beyond `viewMeta.ts` and is in the first load. Static shells
(`scripts/view-shells.mjs`, run by `pnpm build` after `vite build`) serve `dist/<view>/index.html`
from `dist/index.html`: the same bundle and preloads, so the first load is the same 3 files; only
the head and the `<noscript>` differ. Entry gzip went from 153.1 to 153.8 kB for the router, the
titles and the subtitles (descriptions and noscript text live in the script, not the bundle).

`useUiStore`'s initial `view` is `readLocation().view`. It used to start on `'earth'` and
fix itself in `useHashView`'s mount effect, so every direct `/orrery/`, `/sun/`, `/sky/` or `/orbit/`
load mounted the Earth columns for a render: EarthConsoleRest, propagate, and nine Earth feeds
were fetched for a page never shown. The globe's data hooks (`useGlobeData`) live in
`EarthColumns` (App.tsx), not in `App`, and the coastline chunk (`landRings`) loads on its first
call, not at module import, because that import sits in the entry.
The initial `layers` come from `layersFromHash` the same way (#176), and persist's `merge` lets a
`#layers=` link beat saved preferences: applied in the mount effect, the default layers mounted
for one render, and `/orbit/#layers=fires` fetched `/api/aurora` for a layer the link turns off
(`tests/e2e/hash-layers.spec.ts`). No painted frame showed the defaults, so CLS was not affected.
`tests/e2e/orrery-lean-load.spec.ts` counts what a cold `/orrery/` asks for. The orrery keeps
solar-wind, cme, dsn, spacetrack and discos (it shows them), and no Earth texture (#173,
below).

`/sun/` and `/sky/` draw no globe, so `useGlobeData` passes `enabled = false` to the globe's
feeds there (#172): the hooks still run, so the stage never remounts, but they fetch nothing
and `useIss` loads no SGP4 and runs no loop. Measured 2026-11-12 on a cold local build
(`tests/e2e/sun-sky-lean-load.spec.ts`): `#sun` dropped from 17 to 13 API paths (no ISS TLE,
launches, quakes or aurora; about 13.7 kB on production's wire) and from 17 to 15 scripts
(propagate and satellite.js, 11 kB gzip). `#sky` dropped from 16 to 14 API paths (launches and
quakes) and from 17 to 16 scripts (propagate); its Tonight panel still reads the ISS TLE, aurora
and satellite.js for passes. The ticker's feeds (eonet, fireball) are on every view.

## Earth textures (#85, #87)

They start with the page, small pair first. On screens 900px and wider only
(`EARLY_TEXTURES_MEDIA`), `main.tsx` calls `preloadTexturesAtBoot` before React renders, which
adds preload links for `day-2048.webp` and `night-2048.webp` when the view draws the globe
(Earth, Orbit). On a 4G phone the early 310 kB delayed the app's first paint by ~160 ms.

- **Why not static links in `index.html` (#173).** They were there until 2026-11-12, but the HTML
  can't see the hash, so a desktop `/orrery/`, `/sun/` or `/sky/` downloaded 310 kB of Earth it
  never drew. A hash-checking inline script would need a CSP change (`script-src` allows no
  inline script). Measured locally (`vite preview`, 20 Mbps, 40 ms RTT, cache off, median of 5,
  tight runs): desktop `#orrery` to `data-orrery-mode="webgl"` 604 to 538 ms; desktop Earth to
  `data-globe-textures` 609 to 617 ms, since the textures now start after the entry runs. No
  API data locally, so production's contention with the orrery's ~300 kB of data is not in
  these numbers.

For the same reason there is no `Link` header for them,
which can't be limited by screen size, so they get no Early Hint. Narrower screens get the same
links from `preloadTextures` (`src/lib/texturePreload.ts`, deleted at the flip) when GlobeHost starts the renderer
import (#87): that is after first paint, and without it the pictures waited ~430 ms for the chunk
to finish. An SVG-only visitor never downloads them. Every tier draws 2048 first; only the high
tier then loads 4096 and swaps it in (`globeTextures` in `src/lib/globe3d.ts`, `upgradeTextures`
in `GlobeRenderer`). Never preload 4096: the tier is picked at runtime. The preloads carry
`crossorigin` because three's `TextureLoader` requests in CORS mode; drop either side and every
visitor downloads the file twice. `texture-preload.test.ts` and `texture-preload-dynamic.test.ts` pin all of this;
`orrery-lean-load.spec.ts` and `sun-sky-lean-load.spec.ts` check that no texture is fetched. The canvas's
`data-globe-textures` says which pair is drawn.

## Layout shift (#169)

A panel that fills in must already have its final room. Cold-load CLS measured 2026-11-08 on
1440x900 against production: Earth 0.07, `#sun` 0.41, `#sky` 0.15, `#orbit` 0.089 (real-visitor
desktop p75 0.244). Sources:

- `useLensSize` measured in a passive effect (after paint), so the globe grew and pushed the
  plates and footer down 200 px or more (now a layout effect);
- the voice line going from one line to two (`.voice` has a two-line `min-height`);
- each lead panel growing from its "Loading" box to its data (every lead panel passes
  `styles.reserve`, a `min-height` taken from a loaded panel at 380 px wide);
- the ISS plate widening with its first position;
- the ticker track shrinking from the empty state to its items.

**Fonts were not a source on desktop**: Special Elite, Fraunces and Plex 500 swap late, but
nothing reflows there when they do, so they are deliberately not preloaded. **On a phone, one font
was a source (#174):** under 430 px the orrery's voice sentence is three lines in the Georgia
fallback (and in Fraunces too for the longer sentences), so Fraunces landing at about 3.8 s on
throttled Slow 4G took it to two and pulled the stage up 31 px (CLS 0.0258; 0.0334 for the whole
production load). `orrery.module.css` reserves three lines under 430 px. The same throttled
load against a local build went from 0.0260 to 0.0002 (measured 2026-11-12). The cost: where
Fraunces fits in two lines (most sentences at 390 to 429 px, for visitors whose font is already
cached), the voice line has a blank third line, and at 390x844 the stage's last 6 px start
under the fixed dial bar until the page scrolls (it had 25 px clear; the open controls sheet
still ends above the bar). Taking the 30 px out of `--stage-h` instead shrank Look closer's
phone model band under its 280 px floor and put the inspector over the credit (#205). A new lead panel
needs a `reserve` class too. `tests/e2e/layout-shift.spec.ts` replays `/` with staggered feed
answers (`feedFixtures.ts`, trimmed production data) and holds the sum under 0.01 (the shipped
code scored 0.044 and 0.019 there); it also loads `#orrery` at 390 px with Fraunces held back
2 s and holds the voice strip and stage at zero shift. Real-visitor CLS is re-checked under
#177.

The ticker's first fill waits for Space-Track (up to 3 s; with reduced motion, whose still
strip shows 8 items, until it answers or fails) so its re-entries lead the strip
(#101); after that it keeps items in arrival order, and it places its loop copy by a transform
(#175): a late feed joins the end of the strip instead of pushing the items already scrolling,
and the copy moves without a layout shift. The test holds the ticker's share at zero; it was
0.0095 at 1920 px with Space-Track answering after EONET.

## The home page as the orrery (#290, measured 2026-11-30)

The redesign's home (`/?next=1`, ADR 0040) against the classic home (`/?next=0`), on production. (Before the flip; neither query string decides anything now, and `scripts/perf-home.mjs` measures `/`.)
Production's `index.html` named the same hashed first-load files as a local build of 0479822.
Decision this feeds:
[ADR 0017](../decisions/0017-load-performance-floor.md)'s 2026-11-30 addendum.

**Conditions.** `scripts/perf-home.mjs`: Playwright chromium headless on an Apple Silicon
GPU through Metal (`--use-angle=metal --enable-gpu --ignore-gpu-blocklist`; WebGL reported an
ANGLE Metal renderer), Playwright's `iPhone 13` descriptor (390x664, DPR 3,
touch), a new browser per run with the cache off, the two pages interleaved 12 s apart, 5 runs
each. "Slow 4G" is Chrome DevTools' preset of that name (devtools-frontend `NetworkManager.ts`):
562.5 ms added latency, 180,000 B/s down (1.44 Mbps), 84,375 B/s up, set with
`Network.emulateNetworkConditions`, plus `Emulation.setCPUThrottlingRate` 4. The CPU slowdown
does not slow the GPU. **These numbers are not comparable with the 2026-11-08 ones above**,
which used 150 ms RTT and 1.6 Mbps; only classic against preview under the same conditions is.
Every run was checked: the preview runs stored `observatory.next=1` and drew `[data-orrery-page]`
with a sweep; the classic runs had no flag and drew `[data-globe-mode]`. No run got a 429 or hit
the 60 s cap.

**What is timed.** FCP and LCP from `PerformanceObserver`. The poster is `[data-next-poster]`
(painted = the frame after it is inserted; lifting = `data-state="lifting"`; removed = gone).
The renderer is up at `data-orrery-mode="webgl"`, and its first draw is `data-orrery-draws`
reaching 1, **which happens under the poster**. What a visitor first sees of the 3D scene is the
poster lifting, which is when the sweep starts (`useOpening.ts`), and the sweep waits for
`/api/orrery-bodies` (at most 8 s). The classic home has no orrery, so it is compared by FCP and
LCP, as on 2026-11-08; its WebGL globe is built after first paint on a phone (#87). LCP ignores
canvas: on the preview it is the poster's wordmark, on the classic home the `h1`.

Medians, ranges in brackets, 5 runs per cell:

| Metric                                 | Classic, fast      | Preview, fast      | Classic, Slow 4G + 4x | Preview, Slow 4G + 4x |
| -------------------------------------- | ------------------ | ------------------ | --------------------- | --------------------- |
| FCP (= LCP)                            | 0.28 s (0.25-0.79) | 0.52 s (0.49-0.67) | 2.90 s (2.86-2.97)    | 4.09 s (4.04-4.10)    |
| Poster painted                         |                    | 0.49 s (0.47-0.63) |                       | 4.05 s (4.01-4.06)    |
| Renderer up                            |                    | 0.54 s (0.51-0.68) |                       | 6.48 s (6.46-6.50)    |
| First draw (under the poster)          |                    | 0.57 s (0.54-0.71) |                       | 6.54 s (6.52-6.57)    |
| `/api/orrery-bodies` finished          |                    | 0.67 s (0.51-0.77) |                       | 8.83 s (8.03-8.85)    |
| Poster lifts: first visible 3D frame   |                    | 0.69 s (0.56-0.78) |                       | 8.89 s (8.11-8.93)    |
| Poster removed                         |                    | 1.10 s (0.97-1.19) |                       | 9.32 s (8.54-9.34)    |
| Sweep ends (all `done`, 14.0 s long)   |                    | 14.71 s            |                       | 22.89 s               |
| WebGL globe built                      | 0.39 s (0.37-0.95) |                    | 9.54 s (9.48-9.59)    |                       |
| Long tasks, total                      | 0.11 s             | 0.05 s             | 0.31 s                | 0.17 s                |
| Requests                               | 54                 | 55 (53-59)         | 54                    | 54 (53-59)            |
| Bytes, whole run                       | 1.32 MB            | 1.91 MB (to 2.28)  | 1.32 MB               | 1.91 MB (to 2.29)     |
| Bytes before LCP (classic) or the lift | 450 kB             | 1.05 MB            | 253 kB                | 1.10 MB               |

Bytes are on the wire with headers (CDP `encodedDataLength`), to 3 s after the sweep ends or the
classic globe is built. By type, Slow 4G medians, classic then preview: script 520 and 490 kB,
font 168 and 152 kB, image 569 and 816 kB, API 45 and 408 kB, CSS 16 and 26 kB. "2 s without a
long task after FCP" came out equal to FCP or the globe in every cell: a desktop CPU slowed 4x
is not a phone CPU, so it says nothing about a phone.

**Where the preview's time goes on Slow 4G** (the median run, times after the document request):

1. The document arrives at 0.68 s; the first load (entry, `vendor`, runtime, CSS, two preloaded
   fonts) runs to 2.64 s, the same three files as the classic home.
2. At 2.68 s every orrery chunk and `NextHome` start together (the boot prefetch, #168).
   `NextHome` and its CSS are in at 4.04 s and the poster paints at 4.05 s. The poster is drawn
   by that lazy chunk during the preview (design README, "The opening as built"), so it cannot
   come earlier; its move into the shell is the flip's job (#292).
3. The orrery's feeds start at 4.48 s, when `OrreryPage` runs. three.js (151.5 kB) ends at
   6.41 s and the renderer is up at 6.48 s.
4. `/api/orrery-bodies` (210 kB) shares the link from 4.49 s with three.js, `/api/orrery-neo`
   (160 kB, in at 7.99 s), the preview's four fonts (96 kB), the planet maps from 6.54 s (Jupiter
   124 kB, Saturn 35 kB, rings 3 kB) and the live Sun from 7.20 s (SUVI frame, 653 kB from NOAA,
   in at 12.36 s). It ends at 8.83 s, and the sweep starts and the poster lifts at 8.89 s: 2.4 s
   after the renderer was up. No Earth texture is fetched.

**What a preview visitor downloads beyond the first load before the first draw** (Slow 4G median
run, wire bytes): 13 scripts, 307 kB (three.js 151.5, OrreryRenderer 48.2, OrreryPage 41.6,
`imagery` 19.6, NextHome 19.0, `track` 9.1, `gltfLoad` 8.6 and six under 3 kB); 2 stylesheets,
14 kB (OrreryPage, NextHome); 4 fonts, 96 kB (Fraunces italic, Archivo, Big Shoulders 800,
Plex Mono 500); 4 small feeds and NASA's DSN XML, 15 kB. Before the lift add `/api/orrery-bodies` 210 kB,
`/api/orrery-neo` 160 kB, Saturn and its rings 39 kB and SUVI's frame list 3 kB. The first load
itself (`pnpm build` + `check-bundle`, 2026-11-30) is 156.1 kB gzip for both homes: the preview
adds nothing to it beyond the switch (363 bytes, design README).

**Re-run.** `node scripts/perf-home.mjs slow4g 5 out.jsonl` (and `fast`), then
`node scripts/perf-home-report.mjs out.jsonl --urls slow4g` for the medians and the median
preview run's requests. It loads production (or a base URL given as the fourth argument) 10
times per condition, each cold; never run it from `pnpm verify`.

### The first visible frame, earlier (#334 and #333, measured locally 2026-12-02)

The flip makes the orrery every visitor's first page, so the owner approved both as exceptions
to [ADR 0017](../decisions/0017-load-performance-floor.md)'s freeze (its 2026-12-02 addendum).

**What changed.** (1) #334: `main.tsx` starts `/api/orrery-bodies` beside the chunk prefetch on
the preview home, through the query cache (`src/hooks/orreryBodiesQuery.ts`, the one query
definition `useOrreryBodies` also uses), so `OrreryPage` joins the request in flight and there
is one request in all. It is the only feed the lift waits for. (2) #333: while the poster is up,
`NextHome` passes `deferExtras` to `OrreryPage`, which holds the close approaches
(`useOrreryNeo(enabled)`, 160 kB) and the live Sun image (`OrreryRenderer.holdSunImage`, NOAA's
frame list and a 650 kB picture); both start when the poster lifts. The gate is the poster
(`opening.poster`), never the sweep, so the reduced-motion, deep-link and failure paths release
it too. The default `/orrery/` passes nothing and loads as before.

**Conditions.** Same profile as the #290 table (`scripts/perf-home.mjs slow4g 5`: iPhone 13,
Slow 4G, 4x CPU, cold, headless chromium on the Metal GPU), but against **local builds** served
by a small static server with gzip and `/api/*` answered by production (HTTP/1.1, the machine
shared with other work), so **compare only the three columns below, not the #290 production
numbers**. The three builds ran in turn, 5 runs each, medians (ranges in brackets):

| Preview home, Slow 4G + 4x               | Before (main)           | #334                   | #334 + #333            |
| ---------------------------------------- | ----------------------- | ---------------------- | ---------------------- |
| `/api/orrery-bodies` request starts      | 5.2 s                   | 2.5 s                  | 2.5 s                  |
| `/api/orrery-bodies` finished            | 9.42 s (9.39-10.22)     | 7.01 s (6.98-7.06)     | 6.87 s (6.86-6.92)     |
| Renderer up, under the poster            | 5.28 s (5.26-5.47)      | 6.26 s (6.23-6.37)     | 6.23 s (6.21-6.32)     |
| **Poster lifts: first visible 3D frame** | **9.48 s (9.48-10.31)** | **7.08 s (7.05-7.19)** | **6.94 s (6.92-7.02)** |
| Close approaches and Sun image start     | 5.2 s and 5.4 s         | 5.3 s and 6.4 s        | 7.0 s and 7.0 s        |
| First load (`entry-gzip`, check-bundle)  | 156.9 kB                | 157.3 kB               | 157.3 kB               |
| `index-*.js` (gzip -9)                   | 52,575 B                | 53,051 B (+476 B)      | 53,051 B               |

- **The lift is 2.5 s earlier, almost all of it from #334.** The renderer is up later (6.2 s
  against 5.3 s) because three.js now shares the link with the craft data from the start; that
  frame is under the poster, so the visitor sees nothing of it.
- **#333 alone buys about 0.14 s here.** The craft data is now limited by the bytes that must
  arrive before the lift (about 850 kB, 4.7 s of the emulated link): the first load's chunks,
  three.js, the orrery's own chunks, fonts and small feeds. Neo and the Sun image only
  overlapped its last 1.7 s. It matters more where the craft data is slower than here.
- **Left as they were, on purpose.** The planet maps (Jupiter 123 kB, Saturn 34 kB, rings 2 kB)
  start at 6.4 s: they are the planets in view at the first frame, which the issue's "maps
  beyond the visible ones" leaves alone; holding them would make Jupiter and Saturn pop in after
  the lift (an owner design call, not made). The preview's fonts: Archivo and Big Shoulders are
  the poster's own, and Fraunces italic (46 kB) is the orrery page's one sentence, which the
  classic `/orrery/` shares (`orrery.module.css`) and whose layout reserve is written around its
  arrival, so it cannot be deferred for the preview alone. Space-Track, DISCOS, DSN, solar wind
  and CME (about 15 kB together) are shared hooks and stay.
- **The entry grew by 476 B gzip:** the early request imports the fetcher and its zod schema,
  no orrery code (`entry-has-no-orrery` passes). `OrreryRenderer` grew by 83 B (the hold), so
  `orreryGzip` rose from 48.0 to 48.5 kB. The view inset's ease (#394) took `OrreryRenderer` from
  48,211 to 48,598 B (+387) and `orreryGzip` to 49.0 kB; the entry grew by 2 B (a hashed name).
- **Pinned by** `tests/e2e/preview-load-order.spec.ts`: the `OrreryPage` chunk is held until the
  craft data has been requested, and exactly one request is made; with the craft data held, no
  close-approach or NOAA Sun request leaves, and both do once the poster lifts, also when the
  craft data fails. `opening-sweep.spec.ts` (no WebGL, context loss, a throwing page) still
  holds the poster's contract: it lifts when the renderer is ready or fails.

### The poster in the `/` shell (#332, measured locally 2026-11-30)

**What it is and why it waits for the flip.** From the flip, `scripts/view-shells.mjs` writes the
opening poster (static HTML and self-contained inline CSS, `src/next/opening/shellPoster.ts`) into
`dist/index.html`, first in `<body>`, so it paints with the document. Before the flip it writes
nothing, because the shell is served to every visitor and the preview flag is read by script
after parse; a poster there would paint over the classic home. Options weighed: a tiny inline
script that reads the flag and reveals a hidden poster needs `script-src` to allow it (a hash
entry in `public/_headers`, today `script-src 'self' https://static.cloudflareinsights.com`), which
is the owner's call, and a blocking external script adds a request to every visitor's first paint;
neither was built. Building the poster in at the flip needs no CSP change (`style-src` already
allows inline style).

**What was measured, and what it can tell.** `perf-home.mjs slow4g 3` (same profile as above:
iPhone 13 emulation, Slow 4G, 4x CPU, cold) against two local `vite preview` servers on this
machine, with no `/api` behind them and possibly sharing the CPU with another agent's work. A:
the build as it is (shell without poster). B: the same build with the flip's poster written into
`index.html` by the build's own function (`renderHome(html, true)`), JS unchanged. Only first
paint is meaningful: the page's own lift and sweep times are not (no feeds), and the probe's
"poster painted" mark for a node that exists at parse time is the DOMContentLoaded frame (2.47 s
in B), not the paint, so **first contentful paint is the number**. Local runs are compared with
local runs only: A's classic home paints at 2.68 s here against 2.90 s on production.

| Medians of 3, Slow 4G + 4x CPU, local | Classic home (A)   | Preview, poster from the lazy chunk (A) | Preview, poster in the shell (B) |
| ------------------------------------- | ------------------ | --------------------------------------- | -------------------------------- |
| First contentful paint                | 2.68 s (2.68-2.68) | 4.63 s (4.63-4.64)                      | 1.55 s (1.55-1.55)               |
| Head stylesheet finished              | 1.48 s             | 1.47 s                                  | 1.47 s                           |
| Document finished                     | 0.58 s             | 0.58 s                                  | 0.58 s                           |

- **The shell poster paints about 80 ms (73 to 84 ms) after the head stylesheet finishes** (1.47 to 1.55 s), and
  1.1 s before the classic home's first paint. Production's stylesheet finished at 1.71 s and its
  document at 0.68 s, so the production figure should be about 1.8 s (UNVERIFIED: an inference
  from this offset; re-measure on production after the flip, see the flip checklist).
- **Inline CSS on the poster does not beat the head stylesheet.** A render-blocking
  `<link rel="stylesheet">` in `<head>` holds the first paint of the whole document, inline
  `<style>` in `<body>` included, and the only ways to stop it blocking need script (an `onload`
  swap, which the CSP forbids). The inline CSS earns its place by making the poster independent of
  that sheet's and `NextHome`'s tokens and fonts: drawn from the shell it is styled the moment
  anything paints. Cost: 1,980 bytes more `index.html` (5,627 to 7,607 raw, 1,995 to 2,712 gzip,
  +717 B), for every `/` visit after the flip; none before it.
- **So the achievable target on this profile is the head stylesheet's end, not 0.75 s.** The
  prototype's 0.75 s was measured without that stylesheet and without production's 0.68 s
  document. Going lower means shrinking or splitting the 11.5 kB gzip entry stylesheet, which is
  a different issue.
- **Bundle:** against a build of the parent commit (`git archive`), `check-bundle`'s `entry-gzip`
  prints 156.4 kB for both (the 156.1 kB quoted above was a measurement from earlier that day,
  before other work landed; not traced), and the first-load files are the same size: `index.js` 52,141 B gzip both, `vendor.js` 103,877, the stylesheet 11,457; 96 files
  in `dist/assets` both ways, same names bar their hashes (a changed `NextHome` renames the
  entry, which renames everything that imports it). `NextHome` gained 92 B gzip (17,664 to 17,756),
  the adoption hook and the shared constants. The first attempt kept the poster's HTML string
  in the lazy chunk (+714 B), so `shellPosterHtml` is a function, which the bundler drops when
  unused.

## Real-visitor numbers

Cloudflare Web Analytics (RUM) through GraphQL: `rumWebVitalsEventsAdaptiveGroups` and
`rumPerformanceEventsAdaptiveGroups`, filtered on `requestHost:
"observatory.geektechlive.com"`, values in microseconds. The owner prefers Cloudflare's free tools
over Lighthouse.

**Reading it at our traffic.** Ask one day at a time and look at `avg { sampleInterval }`: a row
with an interval of 10 is one recorded event shown as 10. `navigationType: routing-apis` rows are
moves inside the page, not page loads. `scripts/perf-home.mjs` runs may appear as iPhone visits.

**After the flip (2026-12-03 to 2026-12-13): too few visits to judge.** Four page-load events:

| Day (UTC) | From              | Load    | First paint  |
| --------- | ----------------- | ------- | ------------ |
| Dec 3     | US iPhone         | 3.6 s   | 1.5 s        |
| Dec 7     | Canada, Edge      | 1.7 s   | not reported |
| Dec 11    | Hong Kong, iPhone | 100.9 s | 14.8 s       |
| Dec 13    | China, desktop    | 10.4 s  | 0.9 s        |

The first is probably our own Slow 4G run (its first paint was 1.51 to 1.55 s). The two slow ones
are far from the US; the cause is unknown. ADR 0017 stands.

## Baseline after the flip (#292, 2026-12-03)

Local builds of the flip's parent and of the flip, gzip -9 of each file (`node scripts/check-bundle.mjs` rounds to 0.1 kB; these are bytes).

| First load                      | Before the flip | After the flip |
| ------------------------------- | --------------- | -------------- |
| `index-*.js`                    | 53,020 B        | 8,080 B        |
| `vendor-*.js`                   | 103,845 B       | 103,844 B      |
| `rolldown-runtime-*.js`         | 450 B           | 450 B          |
| JavaScript total (`entry-gzip`) | 157,315 B       | 112,374 B      |
| `index-*.css`                   | 11,467 B        | 2,619 B        |
| Files in `dist/assets`          | 99              | 142            |

- **Why the entry shrank.** `main.tsx` renders only the lazy home. The dial, header plate, ticker, footer, the feeds' hooks and the shared UI the classic page imported statically now sit in lazy chunks, which the home loads behind the poster. The extra files are those shared chunks (`useIss`, `useAurora`, `Readout`, `panelView`, `severity` and so on) plus the four `*Panels` groups.
- **Gone:** `EarthConsoleRest`, `OrbitConsoleRest`, `SkyConsoleRest`, `SunConsoleRest`, `GlobeRenderer`, `land-110m` and `src`. No `check-bundle` budget was changed; `first-load-no-chain` passes.
- **Not measured here:** first paint and the first 3D frame (`node scripts/perf-home.mjs slow4g 5` on production, #290). The earlier "Preview home" tables above are history: the preview's own cost went when the switch did. They are measured in the next section.

## The home on production after the flip (#290, measured 2026-12-03)

`node scripts/perf-home.mjs fast 5` and `slow4g 5` against production at 372e186e, the same
conditions as the 2026-11-30 tables above (iPhone 13 descriptor, Metal GPU, cold browser per run,
Slow 4G plus 4x CPU), so the "Preview" columns there compare with these. Medians, ranges in
brackets, 5 runs per cell, no 429s, every run reached the home and finished the sweep. The Mac's
load average was 5.5 when the runs started.

| Metric                                | Fast               | Slow 4G + 4x       | Slow 4G before (preview, 2026-11-30) |
| ------------------------------------- | ------------------ | ------------------ | ------------------------------------ |
| FCP (= LCP)                           | 0.27 s (0.26-0.30) | 1.55 s (1.51-1.55) | 4.09 s                               |
| Poster painted (`[data-next-poster]`) | 0.26 s (0.26-0.29) | 2.41 s (2.41-2.47) | 4.05 s                               |
| Renderer up                           | 0.60 s (0.59-0.63) | 6.62 s (6.61-6.69) | 6.48 s                               |
| `/api/orrery-bodies` finished         | 0.37 s (0.35-0.40) | 6.88 s (6.87-6.95) | 8.83 s                               |
| Poster lifts: first visible 3D frame  | 0.66 s (0.65-0.69) | 6.98 s (6.96-7.04) | 8.89 s                               |
| Sweep ends                            | 14.66 s            | 20.94 s            | 22.89 s                              |
| Long tasks, total                     | 0.00 s             | 0.25 s             | 0.17 s                               |
| Requests                              | 66                 | 66 (66-67)         | 54 (53-59)                           |
| Bytes, whole run                      | 1.92 MB            | 1.92 MB            | 1.91 MB                              |
| Bytes before the lift                 | 870 kB             | 880 kB             | 1.10 MB                              |

- **First paint is the shell's poster.** On Slow 4G the page paints at 1.55 s, 2.5 s sooner than
  the preview and 1.35 s sooner than the classic Earth home's 2.90 s, because the build writes the
  poster into `/`'s HTML (#332). The "poster painted" row times the moment the app marks the poster
  as its own (`[data-next-poster]`), which is after first paint now that the shell draws it first.
- **First 3D frame 1.9 s sooner on Slow 4G** (8.89 to 6.98 s), from #334 and #333. The renderer is
  up at about the same time; what moved is the craft data, which now arrives just after it.
- **Fast connection:** first paint 0.27 s, first 3D frame 0.66 s.
- **More requests (66 against 54)** for the same bytes: the flip split the old first load into
  smaller lazy chunks (see "Baseline after the flip").
- Not measured: a real phone. The owner dropped that check on 2026-12-02 (mobile is about 14% of
  page loads in Cloudflare Web Analytics, 30 days); revisit only if the real-visitor numbers below
  show a problem (ADR 0017).
