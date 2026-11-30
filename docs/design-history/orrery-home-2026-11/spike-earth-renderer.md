# Spike: which renderer draws Earth at arrival (#282)

Measured 2026-11-28 for the owner's review before the Earth stop (#283) is built. Part of the redesign ([ADR 0040](../../decisions/0040-the-orrery-is-home-and-data-lives-at-destinations.md), [build spec](README.md)).

Claims are tagged **[V]** (verified: a command and its output, or a file and line I read) or **[U]** (unverified or an inference; the reason is given). A decision comes from [V] claims only.

## The question

When the visitor arrives at the Earth stop, who draws Earth and its quake, fire and satellite markers?

- **A. Hand-over.** The existing `GlobeRenderer` takes over in its own canvas (a second WebGL context), cross-faded with the orrery. It keeps all its layers.
- **B. Markers on the orrery's Earth.** The markers are drawn on the orrery's own Earth mesh, in the one context.

## Recommendation (proposed, for the owner to decide)

**Decided 2026-11-28 by the owner: B,** on the condition that the night map returns before the flip (#296). See the ADR 0040 addenda. **Update 2026-11-30: the night map returned in #296** (behind `?next=1`; the cost lines below, "no night-side city lights", are the state at the spike, not now).

**Take B: draw the markers on the orrery's own Earth, and do not hand over to the globe.** The measured reasons, in order of weight:

1. **A adds GPU memory and a hitch; B adds almost none.** On the settled Earth, the GPU process holds 28 MB more with A at 390 (low tier), 29 MB more with A forced to the low tier at 1440, and 87 MB more with A on the high tier at 1440. B holds 1 to 2 MB more ([V], table 3). At arrival, A's worst single frame was 167 ms against 17 ms with nothing and 50 ms for B (desktop, high tier; forced to the low tier that phones get, A's was 67 ms, so the gap there is small), and 300 ms against 117 ms and 150 ms at a harsh 8x slowdown ([V], table 1).
2. **Frame rate does not separate them on this machine.** Both hold 60 fps settled, at 1440 and at 390 with a 4x and an 8x CPU slowdown ([V], tables 1 and 2). The case against A rests on memory, the arrival hitch, contexts and code, not on a steady fps loss. This is a desktop Metal GPU; a phone GPU could change that ([U], not measured).
3. **The hand-over is geometrically clean but visually a second picture.** Position, size and facing match, with no flash or scale jump ([V], frames). But it needed a new orientation API on the globe, the globe's copper look replaces the orrery's blue Earth over 600 ms, and the orrery's thousands of satellite points disappear over the disc ([V], frames).
4. **B keeps one canvas, one camera, one picking pipeline and the orrery's own satellite layer,** and lets the flip delete the classic globe (3,702 lines of `.ts` and `.tsx`, without the CSS modules, in `src/components/globe/`, used outside tests only by `App.tsx`) ([V], `wc -l`, grep). A keeps all of it for good.
5. **B reuses the globe's own marker builder unchanged.** The prototype is 94 lines around `GlobeLayerObjects` ([V]).

**What B costs, honestly:** no bloom glow (the orrery has no bloom pass), no night-side city lights and terminator look (the orrery's Earth is the day map lit by the Sun), and the focusable-marker overlay (`GlobeA11yOverlay`, 111 lines) has to be rebuilt on the orrery's projection. See "What each option keeps or loses".

**The counter-case for A,** if the owner wants it: the Earth stop looks exactly like today's globe, with bloom and night lights, and nothing in `GlobeRenderer` has to be re-implemented. The price is the memory, the arrival hitch, a permanent second renderer, and an orientation API.

**What would flip this:** a real iPhone showing B's orrery frame cost at Earth is too high, or the owner deciding the bloom and night lights are part of the Earth stop's identity.

## Method

All numbers are from `scripts/spike-earth-renderer.mjs` (committed), driving Playwright Chromium with `--use-angle=metal --enable-gpu --ignore-gpu-blocklist` on one Apple-silicon Mac, against `pnpm build` and `pnpm preview` ([V], the script and the logs).

- **Build measured:** the worktree at `caac7e3` plus the throwaway prototype. The prototype is on the local branch `spike-282-prototype` (commit `2c007c6`, not pushed, never to land; also kept under the local ref `refs/spike/282-prototype` so it survives branch clean-up). The measured build was the same tree before the lint header and formatting the pre-commit hook added; no behaviour differs ([U], not diffed byte for byte).
- **One test at a time.** Every run went through `node scripts/test-lock.mjs`. One old headless Chromium from another session (7 days old, with its GPU process) was alive at 0.0% CPU ([V], `ps -o %cpu,etime` before the first run). It shares the GPU but was idle; I did not touch it.
- **Same data for both options.** `pnpm preview` serves no Pages Functions, so `/api/*` was recorded once from the live site at 2026-11-28T20:39Z (15 responses, one request each) and replayed to every run through `page.route`. The same snapshot served A, B and the baseline ([V]). **One feed is synthetic:** the live `/api/fires` answered `total: 0` that day, so the snapshot holds 500 synthetic fire detections (the feed's cap, `scripts/refresh-data.mjs:10`) at pseudo-random positions. Quakes (61), the ISS, the tracked satellites and the orrery's 5,745 satellites are real ([V]).
- **The same view for all three runs.** `?next=1` (the preview), opening skipped, then the hash set to `#place=earth`: a real ship flight from home to Earth (3.8 s), then 3 s more, then 10 s settled with the drift on. The prototype frames Earth at the build spec's arrival size: 200 px radius at 1440 (`#place=earth` alone arrives at the Earth-Moon framing, about 35 px) and 67 px at 390, from the spec's stills ([V], `OrreryRenderer.spikeEarthDistance`). The preview's phone layout is cramped (the stage is about 170 px tall above the sheet), so the phone view is a stress case, not a design check.
- **Viewports.** 1440x900, device pixel ratio 2, unthrottled; and 390x844, DPR 3, touch, CDP CPU throttle 4x (the issue's setting), plus a harsher 8x set. The throttle starts after the home settles and covers the arrival and the settled window. The globe took the tier the browser chose: **high** at 1440 (4096 textures and bloom, DPR cap 2) and **low** at 390 (2048 textures, sprites, DPR cap 1.5). I also forced low at 1440. `data-globe-textures` and `data-globe-bloom` were logged for every run ([V]).
- **Reps.** Three reps for each of none, A and B at both sizes; two for the idle, forced-low and 8x sets. Tables give medians; "worst frame" is the maximum across reps.
- **Frame time** is from `requestAnimationFrame` deltas. The brief asked for the "p5 frame time"; I read that as the p95 frame time, which is the 5th-percentile frame rate, and report it beside the median. The two renderers do not draw every frame (the orrery draws about 30 a second, `OrreryRenderer.ts:277`; the globe about 30 while turning, `GlobeRenderer.ts:150`), so draws a second are counted separately: the orrery from its own `data-orrery-draws`, the globe by wrapping its `draw()` ([V]). `renderer.info.render.frame` was not used for the globe, because the high tier's bloom counts every pass.
- **CPU** is each process's CPU time over the window, from `SystemInfo.getProcessInfo`. **Memory** is `ps` resident size of the GPU and renderer processes, `performance.memory` JS heap, `renderer.info.memory` per context, and sizes computed from the drawing buffers and texture dimensions. `performance.measureUserAgentSpecificMemory` is not available here: `crossOriginIsolated` is false and the function is undefined in this Chromium ([V], `dbg` run; `public/_headers` sets no COOP/COEP). GPU process resident size on Apple-silicon unified memory is a proxy for GPU memory, not a measurement of it ([U]).
- **Frames** were recorded in separate runs from the timing (a screencast perturbs it): `Page.startScreencast`, JPEG, one frame in one, about 60 frames a second ([V], 354 to 376 frames a run). Analysis crops round Earth and compares consecutive frames.
- **Bundle:** four builds (base, the preview hooks alone, A only, B only), each sized with `scripts/spike-chunk-sizes.mjs` (committed): gzip of every built file, level 9.

## 1 and 2. Frame rate, CPU, hitches

Table 1, 1440x900, DPR 2, unthrottled, three reps. Arrival is the 3.8 s flight plus 3 s.

| Option                 | Window            | fps  | Frame ms, median / p95 | Worst frame, ms | Frames over 33 ms (3 reps) | Orrery draws/s | Globe draws/s | Renderer CPU % | GPU CPU % |
| ---------------------- | ----------------- | ---- | ---------------------- | --------------- | -------------------------- | -------------- | ------------- | -------------- | --------- |
| none (baseline)        | arrival           | 60.0 | 16.7 / 16.7            | 17              | 0                          | 47             |               | 28             | 18        |
| none                   | settled, drift on | 60.0 | 16.7 / 16.7            | 17              | 0                          | 31             |               | 23             | 14        |
| B                      | arrival           | 59.8 | 16.7 / 16.7            | 50              | 1                          | 49             |               | 28             | 17        |
| B                      | settled           | 60.0 | 16.7 / 16.8            | 17              | 0                          | 34             |               | 25             | 14        |
| A, high tier           | arrival           | 58.1 | 16.7 / 16.8            | **167**         | 6                          | 46             |               | 30             | 20        |
| A, high tier           | settled           | 60.0 | 16.7 / 16.8            | 17              | 0                          | 31             | 35            | 23             | 17        |
| A, forced low (2 reps) | arrival           | 59.7 | 16.7 / 16.8            | 67              | 2                          | 47             |               | 30             | 19        |
| A, forced low          | settled           | 60.0 | 16.7 / 16.7            | 17              | 0                          | 31             | 35            | 25             | 15        |

Table 2, 390x844, DPR 3, CPU slowed 4x (three reps), then 8x (two reps). The globe is low tier.

| Option           | Window  | fps                | Worst frame, ms | Frames over 33 ms | Renderer CPU % | GPU CPU % |
| ---------------- | ------- | ------------------ | --------------- | ----------------- | -------------- | --------- |
| none, 4x         | arrival | 59.1               | 50              | 8                 | 88             | 6         |
| none, 4x         | settled | 60.0               | 17              | 0                 | 87             | 5         |
| B, 4x            | arrival | 58.8               | 83              | 7                 | 89             | 6         |
| B, 4x            | settled | 60.0               | 17              | 0                 | 87             | 5         |
| A, 4x            | arrival | 57.9               | **150**         | 13                | 92             | 7         |
| A, 4x            | settled | 60.1               | 17              | 0                 | 88             | 6         |
| none, 8x         | arrival | 57.8               | 117             | 6                 | 100            | 6         |
| B, 8x            | arrival | 57.6               | 150             | 6                 | 101            | 6         |
| A, 8x            | arrival | 54.9               | **300**         | 9                 | 103            | 7         |
| none / B / A, 8x | settled | 60.1 / 59.9 / 60.2 | 17 / 33 / 33    | 0 / 1 / 0         | 98 / 99 / 99   | 5 / 5 / 6 |

All [V]: `runs2/*.json`, aggregated by `scripts/spike-aggregate.mjs`.

- **The 4x and 8x settled runs hold 60 fps for all three,** so the CPU slowdown does not separate the options on this GPU. Median and p95 frame time sit on the 16.7 ms display tick everywhere. What separates them is the arrival hitch.
- **A's arrival hitch is the globe being built.** From focus to a ready canvas took 42 ms at 1440, 74 to 82 ms at 390 with a 4x slowdown, and 156 ms at 8x, with the textures already cached on localhost ([V], `timing.buildDone - buildStart`). The worst frame is longer than that; I attribute the rest to the first draw compiling the globe's shaders and uploading its textures ([U], not profiled).
- **The build overlaps the flight.** The globe starts building when focus becomes Earth, 3.8 s before arrival, so a slower network is hidden by the flight in the common case. Slow 4G was not measured ([U]).
- **Idle cost (drift held, so the orrery stops).** 1440: none 5% renderer / 2% GPU (2 orrery draws a second); B 10% / 4% (7 a second, from the 5 Hz ISS tick re-drawing the markers); A 7% / 5% (2 orrery plus 5.6 globe draws a second). At 390 all three are within 2 points on the GPU ([V]).
- **While orbiting, A draws twice.** With the drift on, the globe is re-posed and re-drawn at about 35 draws a second beside the orrery's 31 ([V]). The extra GPU load is 3 points at 1440 (17% against 14%). B's draws are inside the orrery's own frame ([V]).

## 2. GPU memory and counts

Table 3, medians, settled on the Earth stop.

| Option              | GPU process resident, home to settled (MB) | Extra over none | Renderer process resident, home to settled (MB) | JS heap (MB) | GPU objects: geometries / textures / programs |
| ------------------- | ------------------------------------------ | --------------- | ----------------------------------------------- | ------------ | --------------------------------------------- |
| none, 1440          | 137 to 154                                 |                 | 213 to 326                                      | 22           | orrery 34 / 16 / 12                           |
| B, 1440             | 139 to 156                                 | **+2**          | 218 to 332                                      | 30           | orrery 38 / 21 / 14                           |
| A, 1440, forced low | 139 to 183                                 | **+29**         | 226 to 344                                      | 28           | orrery 34 / 16 / 12, globe 7 / 7 / 7          |
| A, 1440, high tier  | 138 to 241                                 | **+87**         | 215 to 347                                      | 29           | orrery 34 / 16 / 12, globe 24 / 19 / 18       |
| none, 390           | 136 to 145                                 |                 | 212 to 311                                      | 24           | 34 / 13 / 12                                  |
| B, 390              | 135 to 146                                 | **+1**          | 217 to 320                                      | 27           | 37 / 16 / 14                                  |
| A, 390 (low tier)   | 135 to 173                                 | **+28**         | 213 to 330                                      | 25           | orrery 34 / 13 / 12, globe 6 / 5 / 6          |

All [V] (`runs2/*.json`). The JS heap moves by a few MB between identical runs, so the heap column is noise, not a difference ([V], none runs ranged 17 to 29 MB).

Computed, so the sources of the +28 to +87 MB are visible:

- **Textures (RGBA8 with mipmaps, [V] from the files' sizes: 2048x1024 and 4096x2048):** a 2048 map is 11.2 MB and a 4096 map is 44.7 MB. A's low-tier globe holds a 2048 day and night pair (22.4 MB); its high tier holds a 4096 pair (89.5 MB). **Option A uploads `day-2048` twice,** once as the orrery's Earth skin and once as the globe's day map: the same file, two contexts, 11.2 MB duplicated.
- **Drawing buffers (MSAA 4, from `gl.getParameter(SAMPLES)`, [V]):** the globe's are 14.1 MB at 640x640, 25 MB at 854x854 (1440, high tier) and 1.6 MB at 214x214 (390). They scale with the arrival size of Earth.
- **B's extra:** 4 geometries, 5 textures (the marker glyph canvases), 2 programs, and +24 draw calls (32 to 56) in the one context ([V]).
- **Per-context cost the orrery itself already carries:** its drawing buffer is 99 MB at 1440 (2132x1356, MSAA 4) and 20.6 MB at 390 ([V], computed from `drawingBufferWidth/Height`). A second context does not duplicate that.

## 3. The arrival hand-over (option A)

Frames: `frames282/` in the session scratchpad (outside the repo; the session's final report gives the full path) ([V], 354 to 376 JPEGs per run).

- `A-1440/`, `A-390/`: option A, every screencast frame (named `fNNNN-<epoch seconds>.jpg`).
- `B-1440/`, `B-390/`, `none-1440/`, `none-390/`: the same flight with B and with no markers.
- `montage-A-1440.png`, `montage-A-390.png` (and the B and none ones): eight crops round Earth from 0.3 s before the hand-over to 1.3 s after.

What the frames show ([V], I looked at them):

- **No flash, pop or scale jump.** The globe's canvas fades in over 600 ms (CSS opacity). Its Earth lands on the orrery's Earth: the canvas is sized and placed each frame from the orrery's measured Earth (radius 200.0 px at 1440, centre from the orrery's projection) and the globe's known edge ratio, and the edges line up by eye in the montage (I did not measure the globe's disc edge separately). The facing agrees with the orrery's camera to 1e-5 degrees once the orientation is set (sub-camera point 3.29 N in both runs I probed, longitude equal to within 1e-5 degrees). The biggest change between two consecutive frames after the hand-over was 1.55 of 255 in the crop (3.2 times the settled drift's 0.48) at 1440 and 4.62 (3.1 times 1.5) at 390; the flight into Earth, a few frames earlier, changed 7.16 and 14.65 per frame in the same crop (from an earlier window of the same analysis, `scripts/spike-frames.mjs` with the window starting 0.3 s before the hand-over; the committed script prints only the post-hand-over window) ([V]).
- **A double Earth for 0.6 s,** by design: the orrery's blue Earth shows through the fading globe. Both are in the same place, so it reads as a dissolve, not a doubling.
- **The look changes completely.** The globe is graded copper, with a graticule and a rim glow (the ROCI look); the orrery's Earth is blue. Over the dissolve the colour moves from one to the other. The preview's look A is black and neutral, so the real Earth stop would need the globe re-graded (`warm: false`, no graticule, no rim), which is work the prototype did not do ([V], frames; the re-grade cost is [U]).
- **The orrery's satellite swarm vanishes over the disc.** The orrery draws 5,745 satellite points in the Earth frame; the globe's canvas is opaque over the disc, so every point in front of the disc disappears, and only those past the limb remain ([V], montage). The globe's own satellites are the few tracked ones (the ISS, Tiangong, Hubble) as named plates.
- **Lighting agrees.** The orrery's Sun, taken into the Earth skin's frame, puts the subsolar point at 21.4 S, 142.8 W; the globe's own `sunDirection` puts it at 21.6 S, 139.8 W: 3.0 degrees of longitude apart ([V], in-page probe). The two look different because of the grade, not the geometry.
- **It needed an API the globe lacks.** The prototype turned the globe's group by a quaternion through its private `globe` field and called its private `renderOnce()` (`SpikeA.tsx`). A real build needs `GlobeRenderer.setOrientation()`, and re-posing each orrery frame (the visitor can drag-orbit and the drift runs) costs the 35 draws a second above ([V]).
- **A phone frame at 390** shows the same sequence on the stage above the sheet ([V], `montage-A-390.png`).

## 4. Bundle

Gzip bytes, from four builds (base is `caac7e3`; "hooks" is the preview hooks and neither option) ([V], `sizes-*.json` from `scripts/spike-chunk-sizes.mjs`).

|                                             | base    | hooks only | A only  | B only  |
| ------------------------------------------- | ------- | ---------- | ------- | ------- |
| First load (entry JS, runtime, vendor, CSS) | 165,722 | 165,727    | 165,742 | 165,745 |
| `index.js` (the entry)                      | 50,014  | 50,019     | 50,034  | 50,037  |
| `NextHome.js` (the preview's lazy chunk)    | 7,023   | 7,151      | 8,817   | 7,973   |
| `GlobeRenderer.js`                          | 9,930   | 9,931      | 9,927   | 6,279   |
| `layers.js` (new)                           |         |            |         | 4,304   |
| `OrreryRenderer.js`                         | 43,883  | 44,125     | 44,124  | 44,125  |

- **The entry moves by 5 to 23 bytes,** not zero. No option adds an import to the entry; the entry names lazy chunks by their content hash, and any lazy change shifts a few characters of that map. ADR 0040's own addenda saw the same size of drift (3 to 25 bytes). It is a real, tiny change, flagged because the brief says the entry must not change.
- **A: the preview does not pull the globe chunk early or twice.** `GlobeRenderer.js` (9.9 kB gzip) is the same chunk the classic Earth console loads; the prototype fetches it by a dynamic import when focus becomes Earth, so it loads once, at the flight's start. No second copy of three.js exists (no new chunk in the list). The preview's chunk grows by 1.8 kB gzip (that includes the data hooks the prototype added).
- **B: net +1.6 kB gzip lazy,** split as `NextHome.js` +950, a new shared `layers.js` +4,304 (the marker builder, now shared by two importers), `GlobeRenderer.js` -3,651 (it lost the same code to the shared chunk). **The prototype imports `layers` statically, so `layers.js` loads with the preview home;** a real build would import it dynamically at the Earth flight.
- **The hooks alone add 242 bytes to `OrreryRenderer.js`,** which was at 43.9 of its 44.0 kB budget; with the prototype, `pnpm check:bundle` on the full build FAILs `orrery-gzip` for `OrreryRenderer` at 44.1 of 44.0 kB, and passes `entry-gzip` (154.3 kB), `first-load-files` (3 files) and every `entry-has-no-*` rule ([V], `check:bundle` run 2026-11-28). A real B adds marker code to or beside the renderer, so its budget would be raised in the same change (ADR 0007's rule for lazy chunks). `check:bundle` was run on the full prototype build only, not on the A-only and B-only variants.

## 5. What each option keeps or loses

"Prototype" says what I saw working. Everything not in the prototype is [U] until built.

| Feature                                                                           | A: hand-over to `GlobeRenderer`                                                                                                                                                                                                                                                  | B: markers on the orrery's Earth                                                                                                                                                                           |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quake spikes, fires, ISS and trail, tracked satellites                            | Kept; shown in the prototype ([V])                                                                                                                                                                                                                                               | Kept; shown in the prototype, from the globe's own `GlobeLayerObjects` ([V])                                                                                                                               |
| Events, fireballs, launches, GDACS, DSN, aurora shell, reach lines                | Kept, same class                                                                                                                                                                                                                                                                 | The same class, so likely drawn ([U], not enabled in the prototype). The aurora's shader reads the globe's light and shell; check it                                                                       |
| Nameplate occlusion (#60)                                                         | Kept: `syncOcclusion` runs before the draw (`GlobeRenderer.ts:646-680`)                                                                                                                                                                                                          | Reused: the prototype runs `updateOcclusion` in the Earth skin's local space before each draw (`layers.ts:391-395`). The ISS and Tiangong plates hid and showed in frames; no assertion ([U] on exactness) |
| Bloom (ISS core, hazard cores, aurora)                                            | Kept at the high tier ([V], `data-globe-bloom="bloom"`)                                                                                                                                                                                                                          | **Lost.** The orrery has no bloom pass; markers use the low-tier sprite look ([V], by construction). A bloom pass in the orrery would have to coexist with its two-pass near draw (ADR 0038)               |
| Night side: city lights, terminator, copper grade                                 | Kept (and needs re-grading to look A)                                                                                                                                                                                                                                            | **Lost** as it is: the orrery's Earth is the day map under a point Sun (`bodySkins.ts`, Lambert). The night map and terminator shader would have to be added to the skin ([U] on cost)                     |
| Focusable markers for keyboard and screen readers (`GlobeA11yOverlay`, 111 lines) | Kept in principle; its positions come from the globe's own projection, which the prototype did not wire. It would need the globe's pose each frame                                                                                                                               | Must be rebuilt on the orrery's projection (the orrery already projects labels each frame)                                                                                                                 |
| Picking a quake or fire (click to open it)                                        | The globe has focus tooltips through its overlay; I found no click-to-open ([U], I read the overlay's head only); needs building                                                                                                                                                 | Needs building, but on the orrery's existing picker                                                                                                                                                        |
| The orrery's satellite swarm (5,745 points, #98) over Earth                       | **Hidden over the disc** by the opaque globe ([V])                                                                                                                                                                                                                               | **Kept**, and markers sit under the same depth buffer ([V])                                                                                                                                                |
| NWS alert polygons                                                                | Neither: they are drawn on the flat MapLibre map only (`WorldMap.tsx`; grep finds no NWS in `src/components/globe/`) ([V])                                                                                                                                                       | Same                                                                                                                                                                                                       |
| The MapLibre flat map in Expand                                                   | Unaffected. Expand then has 3 contexts live (orrery, globe, MapLibre), or the globe is disposed while Expand is open                                                                                                                                                             | Unaffected. 2 contexts                                                                                                                                                                                     |
| `GlobeHost`'s SVG fallback when WebGL is missing                                  | Not needed at the Earth stop: the orrery itself needs WebGL, so a visitor without it gets the orrery's own notice and never reaches Earth ([V] for the comment, `OrreryPage.tsx:113-117`: "`lost` is WebGL that never started (no retry)"; the no-WebGL path itself was not run) | Not needed                                                                                                                                                                                                 |
| Visitor drag, zoom, drift at the stop                                             | The orrery owns the pointer; the globe must follow every frame (35 draws a second); a zoom scales the globe's canvas by CSS and blurs it past its built size unless it is resized                                                                                                | Native: one camera                                                                                                                                                                                         |
| Reduced motion                                                                    | The fade must cut                                                                                                                                                                                                                                                                | Native                                                                                                                                                                                                     |
| Code after the flip                                                               | `src/components/globe/` (3,702 lines) stays for good, plus a new pose API and a hand-over controller (SpikeA.tsx is 204 lines as a sketch)                                                                                                                                       | `GlobeHost`, `GlobeRenderer`, the SVG globe and the bezel can go with the classic console; `layers.ts`, `shaders.ts` and `markers` data mapping stay                                                       |
| Prototype size                                                                    | 204 lines + 55 of data hooks                                                                                                                                                                                                                                                     | 94 lines + the same 55                                                                                                                                                                                     |

## 6. Contexts, limits and loss

- **Counts.** Option A: 2 live WebGL contexts at the Earth stop, 3 with Expand's MapLibre map, 4 while the studio close-up of ADR 0021 is open. Option B: 1, 2 and 2. The first figure for each is [V] (from `window.__ctxs` in every run: 2 contexts for A, 1 for B); the Expand and studio counts are [U], counted from the code, not run.
- **Per-page limits, primary sources read 2026-11-28 ([V] as source text; not run on a device).**
  - Chromium: `content/renderer/webgraphicscontext3d_provider_impl.cc` sets `max_active_webgl_contexts` to 16 on desktop and **8 on Android**; `webgl_rendering_context_base.cc` (`ActivateContext`) forcibly loses the oldest context ("WARNING: Too many active WebGL contexts. Oldest context will be lost.") when the limit is reached.
  - WebKit (iOS Safari): `Source/WebCore/html/canvas/WebGLRenderingContextBase.cpp` sets `maxActiveContexts = 16` on the main thread (4 on workers); `addActiveContext` recycles the oldest context when the set is full.
  - So 2 to 4 contexts is far under either limit. The risk is not the count but **memory pressure on iOS,** where the browser can take a context back; the 16 is not a memory budget. How iOS Safari picks a victim under memory pressure is not in these two files ([U]).
- **Loss, tested in Chromium with `WEBGL_lose_context` on a live page ([V], `loss/*.png` in the scratchpad):**
  - _Option A, globe context lost:_ the orrery keeps drawing. The globe's canvas goes blank and the orrery's own Earth shows through, so the visitor sees Earth without the markers and no hole. The real `GlobeHost` already falls back (to the SVG globe) on this event; the Earth stop would have to tear the globe down and show the orrery's Earth.
  - _Option A or B, orrery context lost:_ the page's existing handler (`OrreryPage.tsx:113-160`, #238) disposes the renderer and shows "The 3D view lost its graphics". In the prototype that also removed the globe, because the globe's host is tied to the orrery's focus. With two contexts the orrery's is the older one, which the limit would evict first ([U] for iOS, from the source above).
  - ADR 0021 already named this cost: "a second WebGL context exists while the view is open", with the revisit "if browsers' context limits start to bite on phones". It tested 30 open-and-close cycles for leaks.

## 7. How much the prototypes skew the numbers

- **A's cost is probably understated for a real build.** The prototype builds the globe once at the arrival size with textures already cached, draws without the SVG globe, the bezel, the a11y overlay or the host's singleton, and its phone globe is small (214 px) because Earth is 67 px across. A real Earth stop would hold the globe through Expand and zooms and might build at a larger size.
- **A's cost is also flattered in one way:** it had no look-A re-grade and no hand-over controller beyond a MutationObserver.
- **B's cost is understated.** It draws quakes, fires, the ISS and satellites only, with the globe's low-tier sprites; it has no picking, no focus overlay, no aurora or event layers, and no night map. Its per-frame work is the globe's occlusion loop over a handful of plates (the ISS and the tracked satellites) plus a `Points` size update, so the measured +2 points of renderer CPU is small by construction; more layers and a real picker add to it.
- **The fires are synthetic** (500 random points), so the fire layer's look and positions are not today's. Its cost (500 points) matches the live feed's cap.
- **B's geographic placement** is correct by construction (both Earths use the same `SphereGeometry` layout and the same Greenwich-aligned skin axes, `satView.ts` `earthSkinToScene`) and looked right in frames, but I did not run a pixel test of a known coast ([U]).
- **One machine, one GPU, headless.** A Mac's Metal GPU is far faster than a phone's. Where the 4x and 8x settled runs hold 60 fps, a phone may not.

## 8. Not measured

- **A real iPhone** (Safari/WebKit): frame rate, memory pressure, context eviction order, the hand-over's smoothness. This is the biggest gap; #290 already plans the real-phone check.
- **Slow networks:** the globe's chunk and night map on Slow 4G.
- **True GPU memory.** Resident size of the GPU process is a proxy.
- **B at full parity:** events, fireballs, launches, GDACS, aurora, bloom.
- **The Expand and studio context counts** by running them.
- **Anything in Firefox.**

## Where things are

- **Prototype code:** local branch `spike-282-prototype`, commit `2c007c6`, also at the local ref `refs/spike/282-prototype` (never pushed, never to land). Files: `src/next/spike/` (`SpikeHost.tsx`, `SpikeA.tsx`, `SpikeB.tsx`, `useSpikeInput.ts`), a probe and a hook in `OrreryRenderer.ts` (`spikeProbe`, `spikeAfterUpdate`, `spikeEarthPx`) and `bodySkins.ts` (`earthMesh`), and a mount in `NextHome.tsx`. Open it with `?next=1&spike=A` or `&spike=B`.
- **Measurement scripts (committed):** `scripts/spike-earth-renderer.mjs` (the timed runs and frame capture), `scripts/spike-aggregate.mjs` (the tables), `scripts/spike-frames.mjs` (the hand-over crops and montages) and `scripts/spike-chunk-sizes.mjs` (the bundle). The renderer script needs the prototype build and a recorded API snapshot (`--record`, then `--snapshot`), and runs under `node scripts/test-lock.mjs`.
- **Raw data and frames (scratchpad, not in the repo):** the session scratchpad (a temp directory outside the repo; the final report of this spike gives the full path) holds `runs2/` (the timed runs), `runs3/`, `frames282/`, `loss/`, `api-snapshot.json`, and `sizes-*.json`.
- **Decision record:** the owner decided option B (ADR 0040's 2026-11-28 "later" addendum), with ADR 0021's matching 2026-11-28 addendum. The Earth stop was built on it in #283 (ADR 0040's addendum for #283).
