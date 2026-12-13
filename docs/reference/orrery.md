# The orrery page

The full-page 3D solar system: its shell, renderer, framing, labels, playback, links, guide,
imagery and spacecraft models. Data sources are in [orrery-data.md](orrery-data.md), satellites
in [satellites.md](satellites.md), loading and bundle budgets in
[bundle-and-loading.md](bundle-and-loading.md). Decision:
[ADR 0008](../decisions/0008-the-orrery-is-a-whole-page.md).

> **Since the flip (2026-12-03, #292) read this file with these changes.** The redesign is the site: every section below that says "behind `?next=1`", "preview" or "until the flip" describes the home as it is now, and "the classic page", "the classic `/orrery/`" or "the classic site" means the pre-flip page, which is deleted (its dial, console columns, ticker, inspector drawer and address reader and writer included). Bundle figures against commits before `32a031a5` are history; the current baseline is in [bundle-and-loading.md](bundle-and-loading.md#baseline-after-the-flip-292-2026-12-03). The renderer options `lineStyle: classic` and `flightStyle: classic` remain only as defaults; `NextHome` is the one page and asks for `a1` and `ship`.

## A whole page, not a lens (#91)

Since the flip (#292) `OrreryPage` is the page: `NextHome` mounts it lazily on every path, with the
stop panels over it. (Before the flip `view === 'orrery'` rendered it instead of the lens and console
columns, behind a dial; the dial, the ticker and `ConsoleVoice` are gone. The voice line the page
still writes inside its chunk is hidden at the home, `NextHome.module.css`.)

- **Its renderer** (`src/components/orrery/three/OrreryRenderer.ts`) has its own WebGL context,
  created once for the page's lifetime like the globe's. It draws on demand.
  - **A lost context is recovered (#238).** Phones drop WebGL contexts in the background.
    Before #238 one loss left the orrery dead until a reload, with a notice saying WebGL
    "could not start", and the lost renderer's loop running on. Now the lost renderer is
    disposed (canvas and all). The notice says the browser took the graphics back and offers
    "Restart the 3D view", and the next visit to the tab starts a new one too: at most twice
    for losses within 10 minutes of each other (`MAX_CONTEXT_RESTARTS`, `LOSS_WINDOW_MS`,
    `OrreryPage.tsx`), then "Reload to try again", so a failing GPU can't loop while a long
    session that backgrounds the tab now and then keeps recovering. WebGL that never
    started stays a hard failure.
- **`schedule()` is the only place a frame is requested, and the loop stops when nothing
  moves.** `frame()` once called `requestAnimationFrame` itself while OrbitControls' `change`
  event had already scheduled a frame. Every camera move doubled the loop, and a 1x clock kept
  them all alive.
  - The result: the owner saw the page slow down with use. A soak of 30 preset and drag cycles
    left 12,361 pending callbacks and 3 million draws; after the fix it holds steady at 1–2
    callbacks and about 1,600 draws.
  - A 1x clock now wakes the renderer once a second with a timer.
  - `e2e/orrery-soak.spec.ts` guards it, through the canvas's `data-orrery-animating`,
    `-draws`, `-geometries` and `-programs`, and the page's `data-orrery-renders`. It is not in
    `pnpm verify` (it skips unless `ORRERY_SOAK=1`: `ORRERY_SOAK=1 pnpm test:e2e
tests/e2e/orrery-soak.spec.ts`), so run it after a change to the frame loop, a layer or the
    camera (#383).
- **The controls (`ControlRail.tsx`) put the ways to move first:** Learn (the guide), Find,
  then View (the presets and the scale), and only then the data switches. View was once
  last, under every switch group, 2,431 px down a 720 px rail at 1440×900 and 2,332 px down
  the phone sheet (#263). `orrery-control-rail.test.tsx` pins the order.
- **The layer groups fold (#273, ADR 0039).** `FoldGroup.tsx` is the heading button with a
  readout of what is on; Solar system and Spacecraft start open; Small bodies (dwarf planets,
  comets, bright asteroids, interstellar), Near Earth (close approaches, Scout, the Sun–Earth
  line) and Earth orbit start folded.
  - A visitor's folds live in localStorage (`railFolds.ts`, key `observatory.orrery.rail.v1`,
    every access wrapped, with an in-memory copy). A group that opens by itself isn't stored.
  - Contents stay mounted while folded, so the satellite browser and Scout's list keep their
    state. A switch in a folded group can't be clicked, so one that turns on while folded was
    turned on from outside (Find, a link, Show me, a preset): the group opens, marks the row
    (`data-just-on`, via `JustOnContext`) and announces it in a `role="status"` line for 8 s.
    It scrolls into view only when the rail is visible (`checkVisibility`), since on a phone
    the sheet has closed.
  - Each hint is one line; the detail lives in the guide's "The controls" section
    (`orrery-guide-sections.test.ts` pins it there) and the satellite browser's full hints
    (`SatToggle.hint` vs `.short`).
  - Tests open a folded group first: `tests/e2e/railFolds.ts` (`openRailGroup`) and
    `tests/unit/fixtures/openFolds.ts`. Steps that rely on an outside switch-on don't, so
    they prove the reveal.
- **It reads the clock through an injected `ClockReader`, never the zustand store.** When it
  imported the store (and so React), the first load split from 4 chunks into 7.
- **Planets** come from `src/lib/orrery`: JPL Table 1 inside 1800–2050 and Table 2 (3000 BC –
  3000 AD) outside it. `heliocentric().table` says which.
- **Presets are fitted numerically** (`three/framing.ts`): the camera distance is bisected until
  the preset's edge orbit fills 88% of the view at the stage's aspect. Inner's edge is Mars's
  aphelion, Outer's Neptune's, Heliosphere's 200 au.
  - `place3d` bends at 3 au, not 0.1 au. At 0.1 au Jupiter sat only 1.4x Mars's radius, so the
    Inner view could not hold Mars without Jupiter crossing the stage's corners.
  - `orrery-framing.test.ts` checks what each preset shows. The canvas's `data-orrery-onscreen`
    lets e2e check it in a browser.
  - The Earth presets (Earth–Moon, Earth orbit) never fit farther than 95% of the Earth
    frame's open distance (#243). The fit keeps the ring above the time bar, and on a 375 x 760
    phone the stage is 360 px tall: once the bar covered about 130 px of it, the bisection ran
    away (118 frame units at a 140 px bar, 1,440 at 160 px, against 110 for an open frame), so
    the frame never opened and no satellites loaded. Capped, the ring may dip under a tall bar
    on a short stage instead.
  - The phone time bar's buttons are 40 px tall (Now and Play/Pause at least 44 wide, rates
    at least 40) since #243, on three rows on the classic page (Now shared the readout's row),
    two at the home (`orrery-timebar.spec.ts` measures 2 at 375 px, 2026-12-03).
- **Bodies have a minimum on-screen size** (`MIN_PX`), so the scene radii stay small and inside
  their orbits.
- **Labels** follow `labelOrder`: selected body, then the voice line's subject, then Sun, then
  Earth. A colliding label stacks above or below with a hairline; the voice subject is never
  hidden.
  - Since #92: labels on one line keep a 10 px gap ("Mars Venus" read as one phrase), every
    label keeps off other bodies' dots but never its own ("Sun" sat on Saturn's), and a label
    that would run off the stage's right edge goes to the left of its body (`side: 'left'`, the
    leader moves too).
  - Since #127 the left slots are tried whenever every slot on the right is taken, by the edge
    or by a crowd. In the Jupiter view on a phone, Callisto sits left of Jupiter's disc and lost
    every right-hand slot to the disc and the other moons' labels. A home label also takes the
    left before a farther rung.
  - Since #131 the planets, and the focused planet's moons, try the farther rungs too
    (`farRungs`: right, then left), but never sit over a dot. In the Heliosphere view at
    1280 x 720 on 2026-11-11, four planet labels hid before (Mercury, Mars, Jupiter, Uranus)
    and one after (Saturn, real-GPU). In the Jupiter view on a phone with the sheet open, over
    five days (2026-11-12 to -20), 11 moon labels hid before #127 and #131, and 2 after
    (Callisto on two days): the band between the badge row and the sheet is about 165 px.
    The deep-space craft have them too: at 390 px in Heliosphere, Voyager 2's near slots all
    meet the guide chip, and its one free slot lay over the time bar until the bar became
    furniture (#130; `orrery-craft.spec.ts` caught it).
  - Earth, the Sun and the selected body are home labels (`priority`): they try farther rungs
    (±54, ±72 px), then sit over a dot, rather than hide. The dot rule alone hid Earth's label in
    the default Heliosphere view.
  - Layout uses a shown label's measured width (`widthPx`); the 7 px a character estimate ran
    about 8% short.
- **The label pass runs every drawn frame, so it stays cheap (#132 review).**
  - Every read (sizes, rects, `offsetWidth`) comes before every write. The far-craft suffix
    (#126) is sized from last frame's width plus its change in characters and written in the
    final loop. Before, it was written between reads, which forced a second layout each
    frame: in Parker's view at 1440 x 900 under a 4x CPU throttle, layouts went from 2.2 to 1.2
    a frame and the pass's median from 1.1 to 0.8 ms (real GPU, 2026-11-12).
  - The slot orders are built once at module level, disc boxes once a frame, and
    `layoutStage` grows one list of taken boxes.
  - A label holds last frame's slot while it is still free (`previous`), so it does not flip
    between slots as the camera moves.
  - Opening the Controls sheet or the guide chip changing calls `invalidate()`, so a paused
    scene's labels see the new furniture.
- **A wheel over a label zooms as it would over the canvas (#272).** The labels are buttons that
  take the pointer, so `OrreryPage` listens for `wheel` on the labels layer (not passive) and
  `forwardWheel` (`lib/orrery/forwardWheel.ts`) dispatches a non-bubbling copy on the canvas,
  with the deltas, delta mode, pointer position and modifier keys (a trackpad pinch is a wheel
  with `ctrlKey`). The copy passes the canvas host's capture-phase zoom gates (#261) and reaches
  OrbitControls; when the canvas cancels it, the original is cancelled, so the page scrolls or
  zooms exactly when it would over the canvas. Bubble-phase listeners above the canvas see only
  the original; window capture listeners (the drift's hold) see both, which is harmless. While
  Look closer is open the labels layer is `visibility: hidden`, so nothing is forwarded to the
  orrery behind the model. Before, 24 wheel steps over a re-entry label left the camera where it
  was.
- **A pinch with a finger on a label zooms too (#393).** A touch belongs to the element it lands
  on, so a finger on a label button never reached OrbitControls. One finger stays the label's, so a
  tap opens it. Once two are down, `handPinchToCanvas` (`lib/orrery/labelPinch.ts`) has the canvas
  capture each finger that is on a label and gives it a copy of that finger's `pointerdown`; the
  browser then sends the real moves and the lift to the canvas, so nothing else is forwarded. The
  labels carry `touch-action: none`, as the canvas does, or the browser takes the pinch as a page
  zoom. e2e: `orrery-label-pinch.spec.ts` (Chromium touch through CDP). Not yet tried on a real
  iPad or phone.
- **Close-approach labels are capped on a small stage (#130).** Below `SMALL_STAGE_PX` (600 px)
  only `ASTEROID_LABELS_SMALL_STAGE` (6) of the approaches in view keep a label
  (`asteroidLabelKeys`): the hazardous first, then the smallest nominal miss distance (CAD's,
  so the ranking holds still while the clock runs), and always the selected one. Every dot
  stays. On a 390 px phone the Earth–Moon view had 10 of its 25 labelled on 2026-11-11, piled
  round Earth; after the cap, 3 (real-GPU: the rest of the six had no free slot). The guide's
  amber entry says so. The time bar is furniture too: "2026 VW7", stacked below its dot, ran
  under it.
- **A craft far beyond the focus says how far it is (#126).** In a close-up a craft drawn in
  view may lie much farther away, so it read as nearby (Voyager 2 beside Venus in Parker's
  view). When its camera distance (`ProjectedBody.depth`) is at least `FAR_DEPTH_RATIO` (3)
  times the focus's (`farBeyondFocus`), its label gets the rim marker's ` · 144 au` (distance
  from the Sun), written before the layout so the measured width includes it, and
  `data-far="true"`. Measured 2026-11-11 at 1440 x 900: Parker's view, focus 4.0 scene units,
  Venus 3.05, Voyager 2 20.4; Jupiter's, the moons within 1.1 times the focus. The guide's
  "Marker on the edge" entry says so.
- **Rim markers** (a deep-space craft beyond the view, with its distance) are placed first,
  by `spreadRim`, then the labels.
  - Since #160 they keep off the stage furniture (every `[data-label-obstacle]`: the NOT TO
    SCALE badge, the guide chip) as well as each other: each takes the nearest free spot along
    its rim, either way, inside the rim's span (`RIM_TRIES` steps each way). Before, Voyager 1's
    marker sat under the badge in the Earth–Moon view at 1440 and 390 px.
  - Since #132, `layoutStage` places both in one pass: the rim markers around the furniture,
    then the labels around the furniture and the markers' boxes ("2026 VP1" sat against New
    Horizons' marker on a phone). The furniture now also takes in the Controls and Guide
    buttons (`data-label-obstacle`) and the open inspector. The inspector takes the right of
    the stage, or its bottom on a phone (`panelInset`, the same reading `setViewInset` uses):
    the rim runs inside what it leaves, and a body under it counts as out of view, so a
    Voyager there becomes a rim marker. When a rim is full (a phone's top row is Controls,
    Guide and the badge), a marker steps in from it, up to `RIM_STEPS_IN` rows, but only after
    the labels are placed: a label beside its body wins over a marker that had to leave its
    rim, and a marker with no room left is not shown. In the Jupiter view on a phone, with the
    sheet open, stepped-in markers placed first had pushed every moon label out.
  - `rimBox` is the box the page draws: a left-rim marker is anchored at its left end, a
    right-rim one at its right end, top and bottom ones centred. It uses the marker's measured
    width when that is wider than the estimate.
  - Since #254 markers keep off bodies' discs too: at 390 px in the Sun preset, Voyager 2's
    marker stepped in from a full bottom rim onto the Sun. Only when a disc leaves no spot at
    all (a close-up planet filling the stage) does a marker sit on its rim over the disc.
- **The heliopause note** ("Heliopause ≈ 122 au · approx.") is placed last in `layoutStage`
  (`note`, #254): beside the ring's leftmost point, moved round the labels, markers, discs and
  furniture, and hidden when it finds no room. At 768 px it ran through Jupiter's and Juno's
  labels. Below 600 px (`RING_LABEL_MIN_WIDTH`) it is never shown; the ring stays.
- **The camera follows the focus until the visitor pans (#259).** `followFocus` puts the
  controls' target back on the focus every frame, so before #259 a pan was undone on the next
  frame, and closing the inspector didn't help: only a preset cleared the focus. Now a slide
  of more than 10 px net in one gesture sets `following` false (`PanTracker` in
  `followShift.ts`). It listens to the controls' `change` event, not the frame loop: with
  damping off (reduced motion) the pointer handler applies the whole pan in its own
  `update()` before any frame, and a frame-loop check (the first try) never saw it. Net, so a
  wobble that comes back doesn't count. **A two-finger touch is judged by the fingers'
  midpoint in screen px instead (#264):** OrbitControls handles each finger's move on its own
  and zooms in between, so the two half-pans of a still-midpoint pinch are computed at
  different depths and don't cancel. Measured in Chromium, a symmetric 40→340 px pinch on
  Parker crept the target 10 px and let go of the follow. The renderer tracks touch pointers
  on the canvas in the capture phase, ahead of the controls. Only between the
  controls' `start` and `end`, so leftover damping can't release a focus chosen just after;
  the follow's own moves are excluded. The focus stays chosen and drawn; choosing it again or
  a preset follows again. e2e: `orrery-pan-focus.spec.ts` (damped and reduced motion).
- **A drag's glide lasts the same time at any refresh rate (#275).** OrbitControls (three
  0.187) applies `dampingFactor` once per `update()` call, not per unit of time, so the fixed
  0.08 made a flick glide half as long on a 120 Hz screen as on 60 Hz. The 60 Hz feel is the
  designed one. Both the orrery and the Look closer view now set the factor before their
  frame's `update()` from the time since the last frame (`DampingClock` in
  `three/frameDamping.ts`): `1 - (1 - 0.08)^(dt / (1000/60))`. Each update moves the camera by
  exactly what it takes off the leftover motion, so the leftover and the distance travelled
  both match the 60 Hz curve at any rate. No previous frame, a gap over 50 ms (idle, a hidden
  tab) or a bad dt gets one 60 Hz step, never 0 (a 0 would make `update()` report no change and
  stop the loop mid-glide). Not covered: the `update()` calls inside OrbitControls' pointer
  handlers during a drag reuse the last frame's factor, and the glide's stop is still OrbitControls'
  per-update `EPS` test, so the last faint tail ends a little sooner at 120 Hz. Reduced motion
  still turns damping off. `tests/unit/orrery-frame-damping.test.ts` runs a flick through the
  real OrbitControls at 60, 120 and 144 Hz.
- **The inspector's footprint** is passed to `setViewInset`, which shifts the projection window
  so the focused body sits in the free part of the stage.
  - **The shift eases; it is never a cut (#394, ADR 0040 addendum 2026-12-05).** `setViewInset`
    stores the inset asked for (`this.inset`, which every refit and `data-orrery-inset` read) and
    hands it to an `InsetEase` (`three/insetEase.ts`, pure and unit-tested). `applyInset` draws
    with the eased value: each frame `frame()` steps it, applies it, marks the frame dirty and
    keeps the loop alive (`insetMoving` in `animating`) until the last step lands on the target,
    then the loop stops as before. `INSET_EASE_MS` is 320, the destination panel's own slide-in
    (`panel-in-side`), an ease-out quad (its first frame is 2x the mean speed; a cubic's 3x). A
    change part way continues from what is drawn. Reduced motion, and `setReducedMotion(true)`
    mid-ease, cut; `resize()` cuts too (a window that changed size is not the panel opening).
    Before, Mars at 1440 x 900 moved 228 px in one frame at the landing; now the landing, Expand,
    Collapse and a phone's sheet each take 8 to 30 drawn steps in the headless runs (frames about
    30 ms apart), the worst one 0.29 of the travel; the e2e fails at 0.45, a cut is 1. The ease
    advances by at most `MAX_INSET_STEP_MS` (50) a frame, so a slow frame cannot make a jump. It
    is not "a few px a frame": 228 px in 320 ms is about 24 px a frame at 60 Hz (computed), the
    price of a 320 ms ease; a longer one would be gentler but outlasts the panel's slide-in. The camera's distance refit on an inset change
    (`refitStop`) was already a blend, not a cut, and the target stays on the projection axis,
    so it does not move the body's centre. The framing readers (`freeShare`, `presetReserves`,
    `stopDistance`, `focusRoom`) read the inset asked for, because they plan where the view ends
    up. The Moon (a preset frame, refit by `refitPreset`) slides too in the e2e, at 1440 and on
    a phone, and its drawn radius moves by no more than 3 px in a step (0 in the runs). An inset that arrives in
    the same ResizeObserver pass as a window resize is cut (`resizedSinceFrame`), whichever
    callback runs first. `tests/unit/orrery-inset-ease.test.ts`,
    `tests/e2e/preview-inset-ease-394.spec.ts`.
  - **A close approach, L1 or an L1/L2 craft is framed with Earth (#133, `nearFocusView` in
    `framing.ts`).** L1/L2 had the same fault: at 1440 x 900 from the Earth–Moon view,
    DSCOVR and JWST left Earth under the inspector (e2e, before the review fix). A modelled
    craft's three-quarter view is its starting side. A refit (the inspector opening) keeps
    the side while the focus is over one Earth radius from Earth on screen (two for a first
    focus), and below that turns only for 25% more gap, so the camera does not swing on its
    own. The distance search stops at 1000 times the minimum and says it did not fit. The
    camera used to stand a fixed 40 frame units off in its old direction, and Earth, 15.6
    units from a 0.04 au pass, fell under the inspector or off the stage (2001 KF54 from the
    Earth–Moon view at 1440 x 900, real GPU, 2026-11-12). Now the approach and Earth's whole
    disc both fit the free room (`focusRoom`), no nearer than those 40 units, from the
    camera's own side unless that would take it past 95% of the frame's fully open distance
    from Earth; then the azimuth that sets the two farthest apart. It refits when the
    inspector's inset changes, as a looked-up object does. The fit uses the frame forced
    open at its open radius: `placeEarthFrame(true)` had kept the px floor for the camera as
    it was, so from far off the fit saw the approach about 60 times too far from Earth
    (942 frame units against 15.2, in the phone e2e).
  - `focusRoom` counts the top inset (a phone's guide bar) as well as the bottom.
  - e2e: `orrery-near-focus-framing.spec.ts` reads the canvas's `data-orrery-focus-px` and
    `data-orrery-earth-px` ("x,y,radiusPx").
- **Bundle rules:** `entry-has-no-orrery` (markers `data-orrery-page`, `orreryWebgl`) and
  `orrery-gzip` (each orrery chunk, 34 kB since #98, 40 kB since #158, 38 kB since #162, when
  the satellite browser left OrreryPage: 34.7 and 24.4 kB measured).
- **Five dial tabs** don't fit the 641–899 px bar with their sub-lines, so `.nodeSub` hides
  below 900 px.

## Playback (#114)

It runs to a year a second (`PLAYBACK_RATES`: 1×, min, h, day, week, 30 days and 365 days a
second). The clock clamps to Table 2's window (`SIM_MIN_MS`/`SIM_MAX_MS`) and the time bar
pauses on its edge. The scrubber's ±1-year window moves to the clock once it leaves it
(`scrubCentre`). Craft and moons that leave their data at speed are counted in a stage notice
(`noDataNotice`) instead of vanishing silently. `e2e/orrery-playback.spec.ts` holds the
year-a-second rate and a 10-second soak.

## Shareable links (#108)

`/orrery/#t=<ISO UTC>&focus=<key>&preset=<id>` (ADR 0036: the view is the path, the hash holds
the params; the old `#orrery?t=…` form is rewritten on read). Since the flip (#292, #382) that
address is rewritten to the home's `/#t=<ISO UTC>&place=<key>`: `t` is read and written by
`src/next/destination/useSceneTime.ts`, `focus` becomes `place`, and `preset` and `detail` are
dropped (ADR 0040's addendum). The format lives in `src/components/orrery/orreryLink.ts` (no
three.js); `useOrreryLink.ts` is only the guide's apply path.

- `t` is written to the second and clamped to `SIM_MIN_MS`/`SIM_MAX_MS`; a bare date means
  midnight UTC. A link with `t` opens paused, pausing before setting (the #121 lesson). `t` is
  left out while the clock runs at 1× within a minute of now. The home rewrites it 400 ms after a
  change settles and every 5 s while the clock plays (#246), never per frame. After applying a
  `t` on load or a hand-typed edit it rewrites the address with the value as applied (clamped, to
  the second). Back and Forward move between places only: they never apply an older entry's `t`
  (each pick copies the current `t` into its entry), they keep the clock and rewrite the address
  to match. A hand-deleted `t` is ignored: the clock stays and the next write puts it back.
- `focus` is the catalog key: `Sun` and the planets by name, craft and moons `naif:<id>`, close
  approaches `sb:<number or designation>`, `L1`. The colon stays unencoded. Reading also accepts a
  name, ignoring case, with `-` or `_` for spaces (`focus=voyager-1`). At the home the focus
  becomes `place`, and a `preset` in the same link is dropped (#382), so the camera arrives as the
  stop frames it; the guide's apply path still takes a focus with a preset (it selects first, then
  applies the preset, since choosing a preset keeps the selection). An unknown focus
  is dropped once the bodies have arrived and the close approaches have answered (`settled`). A
  failed bodies fetch is not settled: the link waits for the next fetch rather than losing its
  focus (seen once on the preview: the focus vanished, and a failed fetch reproduces it).
- **A comet or interstellar object is `focus=sbc:<SPK-ID>`** (#99). Their data loads only on
  demand, so an `sb:` focus still unknown once the rest has settled asks for it and waits; when
  it has answered, the object is selected and its switch turned on. Details in
  [orrery-data.md](orrery-data.md#comets-and-interstellar-objects-99-data-half).
- **A dwarf planet is `focus=sbc:<SPK-ID>` or its name, `focus=pluto`** (#99 item 8). Either asks
  for the same lazy payload, waits, switches "Dwarf planets" on and opens it. Details in
  [orrery-data.md](orrery-data.md#dwarf-planets-99-item-8). Charon is `focus=sbc:901` or
  `focus=charon`, from the same payload ([Charon](orrery-data.md#charon-99)).
- **A satellite is `focus=sat:<NORAD id>`** (#158; the scene key, so choosing one already writes
  it; six-digit ids exist). It is found among the loaded groups, not the catalog: the link opens
  the Earth orbit view (groups only load with the frame open), waits for the switched-on groups
  to load, switches every group on once if it is not among them (Starlink and the debris start
  off; about 660 kB gzip together, 522 + 139 kB measured), and when it has found the satellite or
  given up puts the switches back as they were, keeping the found satellite's own group on
  (`satLinkStep` in `satLink.ts`, `restore` in the page). An unknown focus is dropped once those
  have settled too. The Earth orbit view the link opens is not counted as the visitor replacing
  it. While a link waits, the visitor selecting or choosing a preset replaces it, because the
  apply step clears the link before it selects.
- Writes are `replaceState` only: on a selection or preset change, and 400 ms after the clock
  last changed, so a scrub writes once. Nothing is written while a link is still being applied.
- **`buildUrl` keeps the orrery's own params when the address is already on `/orrery/`** (raw, so
  the encoding stays) and drops everything else. Without that, `useHashView`'s mount
  canonicalisation wiped the link before the lazy page could read it. `layers=` never reaches the
  orrery (#109).
- `e2e/orrery-link.spec.ts` checks an old dated craft link (Voyager 1 on 2012-08-25, by name), a
  scrub with history unchanged, and a link kept while the bodies fetch fails. A preset or an Earth
  `layers` link is not an address at the home; the spec's header says where each old case went.

## The guide (#159)

It teaches by doing: a lazy drawer of lessons, a glossary, and "what's this?" terms in the
inspector. A Guide button (in the rail, and on the stage at every width: top left on desktop, #266,
beside Controls on a phone, and out of the way while the phone sheet is open, since the sheet
has its own, #208) and a first-visit "New
here?" chip open `guide/OrreryGuide.tsx`. Decision:
[ADR 0014](../decisions/0014-the-guide-teaches-through-links.md).

- **Show me is a link.** `useOrreryLink` returns `applyLink(link, { fresh: true })`, the path
  the address takes on load and on edit. Nothing sets `location.hash`: an address equal to the
  current one fires no `hashchange`, and the camera is not part of a link, so a second press must
  still move it (`e2e` "Show me works again"). `fresh` returns the clock to now when the link has
  no `t` and clears the selection when it has no focus; an address you paste does neither.
- **A lesson carries a fixed `t` only where its data lasts** (`guide/lessons.ts`). Voyager 1 on
  2012-08-25, Mars at opposition 2025-01-16, 'Oumuamua at perihelion 2017-09-09 12:00 UTC (SBDB
  `tp` JD 2458006.007 TDB; reached only as `lookup:50788063` through the JPL queue). The moons
  (±15 days of data), L1 and the Earth frame (Horizons' Earth, ±30), satellites (±3 days of
  epoch) and the asteroid payload (rolling ±30) exist only near today, so those lessons carry
  none. "The closest asteroid pass" is resolved from `/api/orrery-neo` when the guide renders
  (`closestApproach`, placed objects only) and opens on the moment of the pass, so no `sb:` key
  is hard-coded.
- **Mars is a heliocentric view, so no loop is drawn.** Retrograde ran 7 Dec 2024 to 24 Feb 2025
  (79 days, 19.2 degrees: JPL Horizons observer table, geocentre, queried 2026-11-07);
  `src/lib/orrery/retrograde.ts` finds the same turning points from the orrery's own planet maths
  within 3 days (`orrery-guide-facts.test.ts`). The lesson says what the scene does show: Earth
  overtaking Mars.
- **A lesson's rate is a button, not a link parameter (#163).** A lesson whose tip says "Press
  Play at 1 day/s" carries `rate`, and the bar shows that button; it calls the page's `playAt`,
  which does what a time-bar rate button does (`setRate`, then `play` if paused). Show me still
  stops the clock on the lesson's date, and a shared address never starts playing.
  `orrery-guide-lessons.test.ts` keeps every tip's rate and its `rate` field in step.
- **The drawer collapses to a bar while a lesson shows**, because the inspector opens in the same
  right-hand slot (on a phone, the bottom sheet) and the camera's view inset only knows about the
  inspector. The inspector moves below the bar (`.stage[data-guide='compact']`); on a phone the
  bar is one row and the sheet shorter.
- **On a phone the stage notices stay during a lesson (#164)**, because each says why something
  in the scene is missing (Voyager 1's 2012 date has no moon data). They sit under the bar, full
  width and in full (never clamped: they take no pointer, so a hidden tail could not be read;
  the bar and the notices share `--guide-bar-top`), and `OrreryPage`'s view-inset `measure()` takes the lower of the
  bar's and the notices' bottoms as the top inset, so the focused body is framed below both. The
  notices element is observed too, so one that appears after the lesson applies refits the view.
  e2e: "a lesson keeps the stage notices" at 390x844.
- **`OrreryGuide` calls `useOrreryNeo()` itself and takes no data props.** This was once
  load-bearing: a lazy chunk that reached `react` but not react-dom, react-query or zustand split
  `react`/`jsx-runtime` out of the `client` chunk into a fifth first-load file. Since #162 the
  `vendor`/`app` groups ([bundle-and-loading.md](bundle-and-loading.md#chunking-162)) make that
  impossible, so it is only a design choice now.
- **Bundle rules:** `entry-has-no-guide`, `orrery-page-has-no-guide` (the marker is
  `data-guide-drawer`), `orrery-guide-found` (fails if a rename drops the chunk, so the budget
  can't switch off silently) and `orrery-guide-gzip` (12 kB; 8.7 kB measured). `OrreryPage` rose
  from 33.5 to 34.7 kB (chip, term buttons, wiring), inside the shared `orrery-gzip` budget (38 kB since #162).
- **One glossary, `src/lib/orrery/glossary.ts`, with a source on every entry.** The guide prints
  it; `Term.tsx` (dotted underline, a button) fetches it on the first press, so the inspector
  pays nothing for it. `orrery-guide-facts.test.ts` checks the quoted arithmetic (light time per
  au, the geostationary radius from Kepler's third law, the Moon's distance in Earth radii).
- **First visit:** `guideHint.ts` keeps `observatory.orrery.guide.v1` in localStorage inside
  try/catch (even the `localStorage` getter can throw) with an in-memory fallback. The chip is a
  `role="note"`, never a modal, and opening the guide retires it.
- "Finding things" names the satellite browser (#158). When a control the guide explains
  changes, update its section in `guide/sections.ts` in the same change.

## Imagery (#105)

Real maps on the planets, the live Sun from GOES SUVI.

- **What each body shows, and how honest it is, lives in `src/lib/orrery/imagery.ts`:** the kind
  of colour (true, enhanced, simulated, shaded, observed), a note, the mission and the credit.
  The inspector prints all of it (`ImageryFacts.tsx`). Mercury is MESSENGER enhanced colour, Mars
  a colourised Viking mosaic, Jupiter Cassini PIA07782, Earth the globe's own `day-2048.webp` (and, in the preview only, its `night-2048.webp` city
  lights on the night side: `BODY_IMAGERY.Earth.night`, #296, [below](#the-night-side-296)).
  Saturn, its rings and Neptune are Björn Jónsson's maps, credited by name as his terms ask
  ("please mention their origin") and linked to his maps page (`creditUrl`). His terms also ask
  that copies not be placed on other sites; they are used only as downscaled textures inside the
  scene, never offered as maps ([ADR 0019](../decisions/0019-jonsson-maps-as-in-scene-textures.md),
  #180). Don't add a download or a map page for them. Venus and Uranus get no map: they are
  shaded in their palette colours.
- **Maps load on first need, never with the page.** `BodySkins` gives each planet a lit, mapped
  twin, tilted to its IAU pole and spun at its sidereal period (NASA fact sheet). It takes over
  from the flat dot only once the body is in view and at least `SKIN_MIN_PX` (6 px) in radius,
  and its map downloads then. The Inner view fetches none. The canvas's `data-orrery-skins` lists
  the mapped bodies.
  - The poles are tested against the fact-sheet obliquities. Mars uses the IAU 2009 mean pole,
    because the 2015 constant needs its periodic terms (1.3° off without them).
  - The spin rate is real; the phase is not, since no prime meridian is fitted. Earth is the
    exception: its map turns with Greenwich, so satellites sit over the right place (#138,
    [satellites.md](satellites.md)).
  - **Focusing a planet approaches its lit side (#116, `sunlitFocusDirection` in
    `framing.ts`).** Focus used to keep the camera's old direction, so Jupiter drew from its
    night side at half its map's brightness (disc luminance 73 against the map's 152; now 140).
    The texture was never the problem: it matches PIA07782 to within 0.3 of a level. The camera
    turns to at most `MAX_FOCUS_PHASE_DEG` (35°), or to the smallest phase at which the Sun's
    drawn corona stays off the planet. Mercury's focus distance is longer than its distance from
    the Sun, so it is framed from beside the Sun, about half lit.
- **The live Sun: the newest frame from NOAA's `suvi-primary-171.json`,** taken from its file
  name with the exposure window. It is loaded straight from NOAA, which sends
  `access-control-allow-origin: *`. `services.swpc.noaa.gov` is in both `img-src` and
  `connect-src`, and `orrery-suvi.test.ts` checks them, because dev ignores `_headers`.
  - It refreshes every 10 minutes while the orrery is attached. Any failure before the first
    frame leaves the flat disc, and the inspector says why. The canvas's `data-orrery-sun` is
    `live` or `fallback`.
  - The frame is cropped to a square with the caption dropped, and its corona fades to black in a
    circle (`fadeCorona`). It is drawn on a sprite lifted just in front of a depth-only sphere.
  - That image reaches past the sphere (the corona) and, being lifted, projects larger close up,
    so the projection reports the Sun's drawn radius (`sunDrawnReach`, #253): its label goes past
    the corona, and other labels keep off it. Before, the Sun preset's label sat on the limb.
  - The sprite adds colour and alpha (`SUN_GLOW_BLEND`), and each pixel's alpha is its brightest
    channel (`glowAlpha`), as the globe's bloom does. The frame's black corners carry alpha 0, so
    they paint no square (plain `AdditiveBlending` wrote an opaque black one). The pixels are
    uploaded as a `DataTexture`, since a 2D canvas would premultiply and darken them.
  - Before #256 the sprite left the canvas's alpha at 0. Colour over alpha 0 is not a valid
    premultiplied pixel: headless Chromium showed it, but Safari and desktop Chrome composited it
    as transparent, and the Sun drew as a black disc (the depth-only sphere) with glow only where
    an orbit line had written alpha. `pnpm verify` runs headless Chromium, so check a change to
    this blend in Safari or Playwright's WebKit.
- **Orrery e2e answer NOAA themselves** (`tests/e2e/swpc.ts`), so they never wait on it.
- **The chosen satellite with a model of its own is drawn as that model too (#194, ADR 0030).**
  A second `CraftModelLayer` (`satModels` in `OrreryRenderer`) resolves `modelForKey` for the chosen
  `sat:<norad>` key each frame, through `sceneModel` (`modelDescriptor.ts`): only a model with
  `scope: 'own'` is drawn, so a family stand-in stays a dot here and lives in Look closer. Only that
  model is loaded; it is disposed when the choice moves, its group unloads or the inspector closes.
  The marker mesh stops drawing (`SatLayer.setMarkerDrawn`) but keeps its place and size: the label
  anchors to it and it is the model's floor.
  - **Size is fixed, not true** (`three/satModelFit.ts`, ADR 0030): with the Sun on screen
    `sunShareModelPx(sunPx)`, the craft models' rule until #260 (9 px radius at the Sun's 10 px floor); with it off
    screen 20 px radius (about 40 px across). Either way at most a quarter of Earth's drawn radius
    (so 14 px at the default Earth-orbit view, where Earth is 56 px; the full 20 needs Earth at
    80 px) and never under the marker. "On screen" is `sunOnScreen`: the projected Sun in front of
    the camera with its disc reaching into the view, held on until 48 px clear (hysteresis). The ring
    is 1.25 of the model, under 0.95 of the Sun while the Sun is on screen (`satRingPx`). The probe
    `data-orrery-px` reports `satModel`, `satEarth` and `satSunVisible`.
  - **Labelled:** the stage badge says NOT TO SCALE, and the inspector's Shape row (`SatFacts`) says
    "Its own model once loaded, drawn at a fixed size" and "not to scale".
  - An `earth` attitude is nadir (toward Earth's middle as drawn), `sun` points at the Sun; roll
    about the axis is free. The canvas's `data-orrery-sat-model` reads `loading:`, `model:`,
    `simplified:` or `failed:sat:<norad>`.
- **`check-bundle` rules:** each map is under `textureBytes`, all of them together are under
  `planetTextureTotal` (486 kB of 700 kB), and `index.html` must never name one
  (`entry-has-no-planet-textures`).

## Spacecraft shapes (#115)

A silhouette at a distance, a 3D model when focused.

- **Silhouettes** (`three/craftSilhouettes.ts`) are our own SVG path data, drawn with `Path2D` in
  spacecraft cyan, a fixed `CRAFT_ICON_PX` (18) at any distance. Never an agency logo or
  insignia: NASA's are "not in the public domain".
- **What each craft is drawn as** lives in `src/lib/orrery/craftModels.ts`: a NASA model file
  with its credit (the Source line of its science.nasa.gov page) and page link, or a simplified
  model built in code (`three/craftStandIns.ts`). Psyche and Lucy have no published model.
  BepiColombo and Solar Orbiter are simplified until ESA answers on the Sci-Fleet licence (asked
  2026-11-07, #115). Each entry also names the model-frame `axis` that points along its attitude
  (Voyager's dish to Earth, Parker's and JWST's shields to the Sun), read from renders along +X,
  +Y and +Z.
- **The models are built by `scripts/craft-models.mjs`** from NASA 3D Resources downloads
  (`node scripts/craft-models.mjs <dir>`). Draco is decoded at build time and never shipped:
  Draco and meshopt need a WebAssembly decoder, and the CSP allows no WebAssembly compile.
  Per-face normals are dropped so the meshes weld and simplify (the models draw flat-shaded),
  then quantized, with WebP textures. Ten files, 110-426 kB, 2.16 MB in all. Europa Clipper's
  official 35.7 MB file loses its textures and its sub-pixel components (`simplifyPrune`). New
  Horizons is assembled from NASA's 3D-printing parts, credited as approximate.
- **One descriptor and a gate for every model (#202).** The layer takes a `ModelDescriptor`
  (`src/lib/orrery/modelDescriptor.ts`): spacecraft resolve by NAIF id, satellites by NORAD id and
  then family (that table is still empty: shared stand-ins, such as one TDRS model for its
  generation, are filed by NORAD id with `scope: 'family'`). `loadModel` (`three/craftModelLoad.ts`) loads, centres and
  fits one, with an `AbortSignal` and a `dispose`, for any view. Every shipped file needs a
  complete entry in `scripts/craft-manifest.mjs`; see
  [satellite-models.md](satellite-models.md#the-asset-gate).
- **Only the focused craft has a model** (`three/craftModelLayer.ts`). It is fetched on focus
  (GLTFLoader is its own chunk), disposed when the focus moves, sized by its body, not its booms
  (`craftModelFit.ts`), and seen three-quarter on (`threeQuarterView`). The canvas's
  `data-orrery-model` reads `loading:`, `model:`, `simplified:` or `failed:<naif>`.
- **The model is icon-sized: the craft icon's 9 px radius at any zoom (#260,
  `CRAFT_MODEL_PX` in `three/pxClamp.ts`).** #204 drew it at 0.9 of the Sun's drawn radius (up to
  100 px) so it could never outgrow the Sun, but near the Sun that made it the Sun's twin: the
  owner saw Parker drawn the Sun's size (2026-11-17). Now it reads like the Voyagers' icons in
  Heliosphere, and seeing a craft up close is the close-up's job. The test probe
  `data-orrery-px` reports it as `model` (px, or null when none is drawn). Look closer shows the
  model full size.
- **A selected craft's whole-mission path is drawn; no other craft's is** (`craftLayer.ts`
  `setTrajectory`). The selection lives in the address (`focus=`), so a reload keeps it; the
  inspector's Close clears it, and so do a click or tap on empty space and Esc (#265,
  `canvasClick.ts`). The camera keeps following the body it was on (the renderer's
  `focusBody` is untouched) until a slide releases it, so a running clock doesn't carry the
  body off screen. A drag, a two-finger gesture and a right or middle click are not clicks. Esc is left to the guide, the close-up, a text field or the Find box when they use it
  (the guide marks it used with `preventDefault`). Parker's loops are its 2018 to 2029 orbits shrinking at each
  Venus flyby.
- **The drawn Sun is wider than Parker's perihelion, and the inspector says so (#261).** In Big
  bodies the Sun's 0.22 units reach 0.156 au under `place3d`, and 0.069 au in Log distance;
  Parker's closest pass is 0.046 au (9.86 R☉). The owner chose a note over shrinking the Sun
  (2026-11-17). `lib/orrery/drawnSun.ts` inverts `place3d`; `CraftFacts` shows the note when the
  path's closest pass falls inside, with the real distance.
- **`check-bundle` rules:** `craft-model-bytes` (850 kB each), `craft-model-total` (8.5 MB, sized for all of tier A; see satellite-models.md),
  `entry-has-no-craft-models`, `gltf-loader-gzip` (30 kB; 13.5 kB measured).

## The detail view, "Look closer" (#203)

A button in the inspector, for a spacecraft or satellite with a model, opens the model close up:
a spacecraft with DISCOS sizes flies in within the orrery itself (ADR 0038); a satellite, or a
craft without them, opens the studio with a canvas of its own (ADR 0021).

- **For a spacecraft with ESA DISCOS sizes it is the fly-in, in the orrery itself (#261, #268,
  ADR 0037, ADR 0038).** `flyIn.ts` builds `FlyInOptions` (DISCOS size, the model's axis, the
  surroundings at the clock's date) from the page's tracks, moons, DISCOS and clock. The page
  calls `renderer.enterFlyIn(key, options)` instead of mounting `DetailView`, and the orrery
  stays on the page with the rail, time bar and inspector. Closing calls `leaveFlyIn()`.
  - **Ease, then flight** (`lib/orrery/flyInPath.ts`, pure): 0.7 s easing every body, orbit and
    the craft's path from the visitor's scale to true scale. The renderer's `blend()` lerps
    positions, interpolates radii geometrically, moves the px floors, closes the Earth frame
    and takes moons to their true places. Then a 4 s flight to the model at its real size,
    eased in log distance (`flightDistanceKm`, `smoothstep^0.6`).
    - The ease pulls the camera back so the body nearest the craft keeps about its separation
      on screen (`scaleRatio`).
    - The flight comes straight in along the visitor's line of sight, and the leave goes
      straight back out (`radialClear` on that line; owner, 2026-11-20). Measured on Juno:
      0° of turn either way, where the framing turn had swung 108°.
    - Only when a body sits on that line does it turn to the framing side: opposite the
      biggest-looking body, 12° off (`framingApproach`), moved off any body in the way
      (`flightStart` at `FLIGHT_START_KM`). That turn is tested exactly against each body
      at its own distance (`turnClear`); failing that, it happens in the ease.
    - A preset, a new selection or a scale change in the fly-in ends it at the visitor's
      view first (`endFly(true)`), so the move starts there: from the fly-in's spot, the
      Inner preset swung 162°; from the visitor's view, 60°, the preset's own move.
    - `data-orrery-camera` on the canvas: the camera's offset from its target, then the
      target, for checks that the camera holds still.
  - **Driver** (`three/flyInDriver.ts`): phases waiting → enter → arrived → leave.
    - It waits up to 6 s for the model, then flies without one.
    - The bodies are held at the epoch it began while the camera moves.
    - A drag in the flight stops it where it is.
    - Arrival frames the model by its outline in the part of the stage the inspector and time
      bar leave free.
    - The zoom-out wall is where the model's farthest vertex is 12 px. A fresh push out there
      (`ZoomGate('out')`) leaves, as do Back and Escape.
    - Leaving flies back out, then eases back to the visitor's scale, side and distance.
    - Reduced motion cuts to each end.
    - A preset, a scale change or another focus ends it at once.
  - **Two passes** (`three/nearPass.ts`), in the fly-in only. The orrery draws everything but
    the model with its near plane half way to the nearest body's surface. Then, over a cleared
    depth buffer, it draws the model in a small scene of its own, in units of the model's
    robust radius, with the camera matched in 64-bit numbers and the Sun's light and the faint
    fill.
    - No log depth: it is a renderer-wide constructor option, and it rounds 1 + w to 1 below
      about 1e-7 scene units.
    - The model is sized by `modelMetresPerUnit`, to DISCOS's span where that is at least 1.5
      times the body, else body to body. It is drawn at max(true size, the 9 px icon fading out
      with the ease).
  - **Decoration** (`decorAt`): lines, other markers, the satellites and the labels fade between
    30 and 3 million km from the craft and are hidden below 2%. That is a design choice, and it
    also keeps the lines' float32 rounding (about a km near Parker, thousands near Voyager) out
    of the close-up. Close in, a body's floor is 1.5 px, a point of light. The 287 Yale Bright
    Star Catalogue stars (`three/starField.ts`) come out with the ease, and the badge reads
    TRUE SCALE.
  - **Overlay** (`FlyInOverlay.tsx`):
    - Back to orrery, zoom buttons, arrow keys and +/− (`renderer.nudgeCamera`);
    - the target bracket and range (`flightTarget.ts`, cyan as telemetry), placed on the
      craft's projected position, fading between 12 and 40 px of model radius;
    - the credit: the sources, any moon left out near the craft, and the model's licence.
  - **Cold links.** A cold guide link with `detail` to a craft waits for the tracks and DISCOS before
    choosing the fly-in or the studio, so the studio never mounts first.
  - **Probes** on the orrery canvas: `data-orrery-fly` (phase), `data-orrery-fly-true`,
    `data-orrery-fly-decor`, `data-orrery-fly-km`, `data-orrery-fly-model-m`.
  - **Measured 2026-11-20** (Chromium, real GPU, the API from production):
    - Parker arrives opposite the Sun with the Sun beside it (the first build's framing
      turn; since 2026-11-20 it comes in on the visitor's side, heat shield lit).
    - Juno and DSCOVR (from the open Earth frame) arrive at their models, and Back returns
      each to the view it left.
    - The flight held 60 fps (p95 16.7 ms) at 390 x 844 with a 4x CPU slowdown, the same as
      dragging the orrery.
  - **Zoom to enter** (`lib/orrery/zoomGate.ts`, wired in `OrreryPage`).
    - A wheel gesture (events under 300 ms apart) that starts with the camera at its closest
      zoom on the selected, followed craft (`OrreryRenderer.closestCraft()`, within 2% of
      `minDistance`) and pushes 400 px further opens the fly-in.
    - Deltas are scaled as OrbitControls scales them (lines x16, pages x100, a ctrl-wheel
      trackpad pinch x10). Slow mouse-wheel notches keep their push across pauses up to 1.5 s
      while the camera stays at the limit.
    - A panned camera (no longer following) never enters.
    - The listener is in the capture phase, so it reads the camera before OrbitControls moves
      it.
    - The gesture that reached the limit never crosses (trackpad momentum), and the rest of a
      crossing gesture is swallowed at the window (`swallowWheelUntilQuiet`).
  - **A touch-screen pinch enters too** (`PinchGate`). A touch screen sends no wheel events, so
    the page tracks touch pointers itself. A pinch has a clear start and end, so it needs no
    timing: a pinch whose second finger lands while the camera is already at its closest zoom
    on the selected, followed craft, and that spreads 120 px further (`PINCH_PUSH_PX`), opens
    the fly-in. The pinch that carried the camera there never does. It relies on the pinch
    keeping the follow (#264). A pinch in to leave is not built: Back and Escape do it.
  - e2e: `orrery-fly-in.spec.ts`.
    - It covers one canvas and the rail, the true size, arrival, the bracket, reduced motion,
      Escape back to the same view, the GPU count over cycles, a preset ending it, wheel and
      pinch entry, and the wall exit.
    - The touch tests drive two fingers through CDP `Input.dispatchTouchEvent`, so Chromium
      only. They pinch above the inspector sheet, since a pinch on the sheet zooms the page.
  - **A look in WebKit is needed for depth or pass changes**, because `pnpm verify` draws only
    in headless Chromium.

- **The studio, for satellites and for craft without DISCOS sizes.** It has its own canvas and
  renderer (ADR 0021).

- **Its own canvas and renderer.** `DetailView.tsx` (a lazy chunk, `DetailView-*.js`) mounts only
  while `detail` is set in `store/orreryView.ts`. `three/DetailScene.ts` makes the canvas, a
  `WebGLRenderer`, two lights and an `OrbitControls` (damping timed by elapsed time, #275; no panning). Frames are on demand: a camera change, damping still settling, a resize or
  a new model asks for one; nothing runs otherwise. It creates its own canvas, so a canvas whose
  context was force-lost is never reused.
- **Framing is by the model's real outline (#205), not the body radius.** `fitModel` leaves booms
  and arrays out on purpose, which suits the orrery's small model (`CraftModelLayer`, #204) but
  cropped big models here. `setModel` collects every vertex of every mesh and
  `outlineFraming` (`src/lib/orrery/detailFraming.ts`, pure, unit-tested) fits them as seen from
  the start direction: the look-at point is balanced so the outline sits in the middle of the
  canvas (perspective makes the near side larger, so the middle of the box is not the middle of
  the picture), and the distance makes the outline fill the limiting dimension to 1 over 1.08,
  an 8% margin, perspective included. The model is moved so that point is the origin. A bounding
  sphere (first version) was safe from any side but left a long model filling under half the
  canvas. The zoom limits are 0.36 times that distance in, and out to at least 3.3 times it and
  to where the whole bounding sphere is in view, so the whole model is reachable from any side.
  **The closest approach never enters the bounding sphere:** `minDistance` is at least 1.1 radii
  (and the fitting distance at least 1.2), so at full zoom the whole model is in front of the
  camera and nothing flips behind it; `camera.near` is set per refit to 0.05 radii (the nearest
  vertex is then at least 0.1 radii away) with `far` at the zoom-out limit, a ratio of a few
  hundred. Raising `minDistance` was chosen over shrinking `near` for a camera inside the sphere,
  because a camera inside the model drops parts behind it and flips their projection. A long
  model therefore zooms in less far than 0.36 of the fit. Non-finite vertices are skipped. A
  resize refits: the camera keeps its share of the new fitting distance. `fitModel` is
  unchanged for the orrery.
- **The orrery steps aside.** One effect in `OrreryPage.tsx` owns `attach` and `detach`: it
  detaches while the view is open (loop, tick and Sun image stop, canvas leaves the page, scene
  kept) and resizes and re-attaches on close. Nothing else attaches. `schedule()` is still the
  only place the orrery requests a frame.
- **Closing disposes everything.** Unmount aborts a load in flight, and the scene removes its
  listeners, then disposes the controls, the model (`PreparedModel.dispose`) and the renderer, then
  calls `forceContextLoss()`. A context lost while the view is open closes it.
- **Layout: three bands, nothing under the text (#205).** `.detailView` is a grid: a top bar
  (title, zoom buttons, Back to orrery), the model's canvas (`minmax(160px, 1fr)`), and the credit
  band. The canvas is its own row, so the model never draws under the credit (a licence term, #179),
  the title or the controls. The column is `minmax(0, 1fr)` so a long credit wraps rather than
  widening the stage. Padding by `--inspector-right` and `--inspector-bottom` keeps all three
  clear of the inspector, so the credit also stays above the phone sheet. Under 900px the bar and
  credit are tighter, and the sheet folds (next item).
- **The phone sheet folds to a header row, with a "Facts" toggle (#205).** At 899 px and under,
  while the view is open, the inspector collapses to its header row (the name, a Facts button with
  `aria-expanded`, and Close) and the model gets the rest: 280 px or more at 390 x 844 (the e2e
  asserts it). Facts opens the usual sheet, capped at 40% of the stage and scrolling inside, and
  folding it gives the room back. It opens folded each time the view opens: `OrreryPage` keeps
  `factsOpen` and resets it when `detailOpen` changes, then passes `Inspector` a `facts` prop only
  while the view is open (so the button and `data-facts` exist only then). The folded facts are
  `display: none`, out of the tab order; the sheet's size change reaches `--inspector-bottom`
  through the existing ResizeObserver on the panel, so the bands follow. Everything under the
  header row sits in one `inspectorBody` div, and the Facts button's `aria-controls` points at
  its id. The Facts button shows
  only under 900 px; wide screens are unchanged (the e2e asserts no button there). Closing the
  view (Back or Escape) returns the sheet and focus to Look closer. The guide's Look closer line
  (`guide/sections.ts`) says it.
- **What it shows.** The inspector stays on top of the view as the facts column (right on wide
  screens, a bottom sheet under 900px, folded as above and at most about 40% of the stage when
  expanded); the page passes its size as `--inspector-right` and
  `--inspector-bottom` on the stage. The view adds the model, a credit line from the descriptor, a
  note when the model is a stand-in (`kind: 'standin'` or `scope: 'family'`), the "Back to orrery"
  button, and Escape. The credit reads "Model: credit, licence, Source" for a NASA model. A
  descriptor with `licenceUrl` or `changes` (CC BY, #194) reads "Model: credit (source),
  licence (licence). Changes." with both links, and `changes` is "Simplified for this site."
  Models ship uncompressed, so never write "compressed". Focus goes to Back to orrery on open and
  returns to "Look closer" only after Back to orrery or Escape. A failed load keeps the view open
  with "Model unavailable" (an alert) and Retry, which moves focus to the model.
- **Keyboard and touch.** The model is a focusable group: arrow keys turn it about its centre,
  plus and minus zoom within the controls' limits, and two zoom buttons give a single-pointer
  way to zoom. `DetailScene` exposes `rotate` and `zoom`, each asking for a frame.
- **Escape.** Bubble phase on `window`, skipped when the event was handled (a Term popover stops
  it), came from an input or the Find combobox, or the guide is open: those dismiss first and a
  second press closes the view.
- **The chunk.** `useDetailViewModule` imports `DetailView` on first open. If the fetch fails
  the page closes the view (the orrery re-attaches, never left detached). While it loads,
  `DetailLoading` (a status, marked `data-detail-loading`) stands in and Escape leaves it.
- **Which objects.** `modelForKey` (`modelDescriptor.ts`): `naif:<id>` through
  `spacecraftDescriptor`, `sat:<norad>` through `modelForSatellite`: the object's own entry, else
  its family's stand-in (`satFamily`, by name, group and id; ADR 0028). The home's address no longer carries `detail` (#382, ADR 0040's addendum); only
  the guide's apply path (`useOrreryLink`) still opens the view, and on an object with no model it
  opens the focus alone.
- **Probes for tests.** The page root carries `data-orrery-detail-scenes`, `-models` and
  `-opened` (live scenes, live models, scenes ever made), `-leaked` and `-leaked-textures`
  (what the renderer still held after each model's dispose; must stay 0), the detail canvas
  `data-detail-geometries`, `-textures`, `-camera` (azimuth, polar angle, distance) and `-fit`
  (the projected outline of every vertex, in CSS px from the canvas's top left,
  "minX,minY,maxX,maxY"; a box's corners would overstate it). `-fit` is opt in, and with it `-nearest` (how far in front of the camera the nearest vertex is; the
  e2e asserts it stays positive at full zoom): it walks every
  vertex, so the scene writes it only when the canvas already carries `data-detail-fit` (the e2e
  adds it with an init script that watches for the canvas), as with `data-orrery-px`.
  `tests/e2e/orrery-detail-framing.spec.ts` asserts it lies inside the canvas at the default view
  and the zoom-out limit, fills at least 80% of the limiting dimension at the default view, and
  that the canvas is clear of the credit, title and controls), and the
  orrery canvas `data-orrery-inset` (right, bottom, top). The renderer keeps one texture of its
  own, so a count of 1 with no model is normal.
- **`check-bundle` rules:** `orrery-detail-gzip`, `orrery-detail-found`, `entry-has-no-detail`,
  `orrery-page-has-no-detail`. `gltfLoad.ts` is the one GLB loader both the focused-model layer and
  this view call, so GLTFLoader stays a single chunk.

## Orbit line style, `classic` or `a1` (#278)

`OrreryPage` takes `lineStyle` and the renderer takes the option of the same name
(`OrreryRendererOptions.lineStyle`, `src/components/orrery/three/neonLines.ts`). **`classic` is the
default and draws the 1 px lines exactly as before.** Only `src/next/NextHome.tsx` (the `?next=1`
preview) passes `'a1'`; since the flip (#292) that is the only page. The canvas says which is active in
`data-orrery-lines`.

- **A1 is built into each layer's own line construction**, no twin objects. The planet orbits
  (`OrreryRenderer`), moon loops (`moonLayer`), the Sun-Earth line and the selected close
  approach's path (`earthNeighbourhood`, `asteroidLayer`) and the chosen craft's trajectory
  (`craftLayer`, past and dashed future) take an optional `NeonKit` and build a `NeonPath`
  (a `Line2`) when they have one. Unchanged at 1 px: the asteroid and comet swarms, the heliopause
  ring, the ecliptic stalks, looked-up objects' paths and the satellites' lines.
- **Brightest wins.** The material blends by MAX, so crossings and joints never bead, and a faded
  tail leaves the stars behind it as they are. Its strength scales with the material's own
  `opacity`, so `applyDecor`'s fly-in fade and each layer's fades work as they did (the fade
  matches `LineSegments2` as well as `Line`).
- **The patch is pinned.** `neonShader.ts` rewrites three's `LineMaterial` shader at five anchors;
  `patchLineShaders` throws if any anchor is missing or doubled, and
  `tests/unit/orrery-neon-shader.test.ts` runs it against the real shader, so a `three` bump that
  changes the shader fails there first.
- **Where things live in the vertex data.** A `NeonPath` writes each vertex's place along the path
  (0 to 1) into the colour attribute's red; the line's colour is the `diffuse` uniform. The orbit
  fade, a trajectory's head and the part of the dashed future behind the split are all uniforms
  on that, so nothing is repainted per frame and no buffer is rebuilt. Points are rewritten in
  place (the fly-in's ease resamples orbits every frame).
- **The chosen line brightens once** over 0.6 s (`Brighten`), then holds; under reduced motion it
  is an instant change. `lineEasing` keeps frames coming only while it runs, so `schedule()` stays
  the only place a frame is requested (#91).
- **A planet's own orbit clears round it on screen** while it is the chosen body (the clearance is
  in screen angle from the planet, so an orbit that runs behind it or out past the camera still
  clears).
- **Colour:** planet orbits are blended halfway to a warm neutral from the bone and HUD tokens;
  spacecraft trails stay cyan.
- **Bundle:** the fat-line modules are pinned into three's own lazy chunk (`vite.config.ts`), so
  the entry's dependency map names no new file. A default visitor to `/orrery/` now downloads that
  code too (about 5 kB gzip more in `three.module`, 4 kB more in `OrreryRenderer`).

## Ship camera and drift, `flightStyle` and `drift` (#279)

`OrreryPage` takes `flightStyle` (`'classic' | 'ship'`) and `drift` (boolean), and the renderer takes
the options of the same names (`OrreryRendererOptions`, `three/shipFlight.ts`, `three/shipDrift.ts`).
**The defaults are `classic` and off, which behave exactly as before.** Only `src/next/NextHome.tsx`
(the home, once the `?next=1` preview) passes `ship` and `drift`; since the flip (#292) that is the only page. The canvas reports
`data-orrery-flight-style`, `data-orrery-drift` (`on` or `off`) and `data-orrery-drifting` (the drift is
running this frame).

- **One animator.** `flight` carries an optional `plan` (`planShipFlight`); `frame()` reads the pose
  from `shipPoseAt` when there is one and runs the old 0.9 s cubic blend when there is not. The
  fly-in's own timeline (`flyInDriver.ts`, the 0.7 s ease, ADR 0038's two-pass near draw) is untouched,
  and drift is off while it runs.
- **In: turn, then fly.** The camera does not move while it turns to face the new target (the gaze
  slerps, the range changes geometrically; at most 0.9 s, 0.35 s minimum, none under 0.5 degrees),
  then flies a straight line (3.4 s) with its eyes on the target. `focusOn` puts the arrival on the line
  in from where the camera is (it drops the sunlit-side and three-quarter framings, which swung the
  camera round the target); it keeps `sunlitFocusDirection` only where the Sun's corona would sit on
  the planet. A cut (reduced motion, `instant`) keeps the old framings.
  **A stop is seen from above (#348, ADR 0038 addendum 2026-11-30).** For a body the arrival table
  frames by its size on screen (Earth, the Sun, Mars), the arrival point keeps the line in's compass
  side but is raised to `STOP_ELEVATION_DEG` (40 degrees) above the orbit plane (`raiseToElevation`,
  `three/arrival.ts`), the same for every stop, so the other orbits and labels do not cross the body.
  It is still turn, then one straight leg (the leg ends higher than it began); flying out is the
  mirror; a cut arrives at the same angle. The classic page has no arrival table, so it is unchanged.
  The drift turns about the ecliptic's normal, so it keeps the angle. `tests/e2e/preview-stop-elevation.spec.ts`
  reads the elevation from `data-orrery-camera`.
- **Out: fly, then turn.** The mirror image, in time. It is chosen when the new range is larger than
  the old one (a preset, Back): fly straight out, eyes on where it was (2.8 s), then turn to the new
  view. `tests/unit/orrery-ship-flight.test.ts` pins that it retraces the flight in.
- **Keep-outs.** If the straight line would enter the Sun's corona, or the body being left (half the
  present range round it: a long orbit can put the camera behind it), the path bends into one
  quadratic arc that clears it. It still ends exactly on the pose.
- **A moving target (#295).** The end is fixed at the pick and the follow is off while a flight runs,
  so with the clock fast the body moved on and the follow snapped the camera after it on arrival
  (Mars at 1 day/s: 150 to 180 px; Earth orbit: 509 px). A flight to a followed object now records
  where it was drawn at the pick (`flight.follow`) and adds its motion since then to the camera and
  the target alike, weighted 0 at the start and 1 on arrival (`followWeight`, `followedShift` in
  `shipFlight.ts`; the classic blend uses its own ease). A translation, so it never turns the view;
  it reads where the body was last drawn, never ahead. Measured after: 1 px at arrival. Near Earth
  it also carries the object's move as the Earth frame opens, at any clock (as the follow does,
  #92): the target moves up to about 1.5 degrees over the leg and the object stays within 6 px of
  centre, where before it wandered 22 to 34 px (ADR 0040 addendum 2026-12-03, #295).
  `tests/unit/orrery-flight-follow-295.test.ts`.
- **Labels hide** for the whole ship flight and return on arrival. A label that had focus hands it to
  the stage (`tabindex="-1"` in the ship style only), so a keyboard visitor keeps their place.
  Refits (the inspector opening, a resize) stay the 0.9 s classic blend or a cut, except one that
  lands while a ship plan runs: that re-aims the plan from where the camera is (`usesShipFlight`),
  it does not swap it for a blend. A preset refit during a ship flight (a window resize, a view
  inset change, the heliosphere's refit as craft move: `refitPresetNow`) re-aims the same way
  instead of cutting to the end (#336); a refit whose end is within 1 percent of the one the flight
  is bound for leaves the flight alone, so a refit that comes often does not restart its turn, and
  re-aims come at most every 150 ms (the last one asked for wins: each restarts the ease from rest).
  `applyPreset` and `applyEarthPreset` clear `this.stop`, so a frame picked after a stop (the Moon
  after Earth) is not refit to the stop's distance (#301).
  At rest, under reduced motion and in the classic site's blends a refit is a cut as ever.
  `tests/e2e/preview-flight-reaim-336.spec.ts`.
- **Drift.** About 1.2 degrees a second round the ecliptic's normal through the target. Two contexts:
  arrival (a followed focus, any clock) and home (a pristine Sun-centred preset with the clock playing
  at 1x within 2 s of the wall clock: the clock is never changed, it only gates the drift). The
  predicate is `driftWanted`, and it is also what keeps the loop alive: `animating` includes the
  drift only while it is wanted, so `schedule()` stays the only request. It is not wanted when input
  holds it, the page is hidden (`document.visibilityState`), a flight or fly-in runs, reduced motion
  is on, or it was not asked for.
- **Pause and resume.** Any key, press, touch or wheel on the page (window listeners, so a wheel over
  a label counts, #272) and any camera gesture holds it. It stays held **until the next arrival** (a
  ship flight to a body or home, or a classic blend). Why: nothing moves on its own while someone
  reads or points, and there is no idle timer to resume it. The pointer over a label holds it only
  while it is there (a label must not slide from under a cursor). After **3 minutes with no input**
  (`DRIFT_IDLE_MS`) it stops until the next arrival: it is decoration, and a tab left open should not
  redraw the scene all afternoon. A page that becomes visible again, or is attached again, wakes the
  loop and starts the idle count over. All of this state is `DriftState` (`shipDrift.ts`).
  **The visitor's own pause (#294).** The corner's "Pause motion" control calls
  `OrreryRenderer.setMotionPaused`: `DriftState.paused` holds the drift and `runSceneLayer`'s
  `animate` goes false, so the news pulse stops too: `SceneLayerFrame.still` is true, and `TodayLayer` freezes each ring at
  one mid-phase (0.35) instead of removing it, so the cue that a place has news stays, and
  `data-orrery-news` still lists the places. Under reduced motion and in a hidden tab (`still` false)
  the rings are hidden, as before. `data-orrery-motion-paused` is written only when the drift is on
  (the preview), so the classic canvas carries none. Nothing but the control
  frees it: an arrival, the idle stop and a page coming back into view do not. Resuming also frees an
  input hold (the press on the control holds the drift as input before its click) and restarts the
  step clock, so there is no lurch. The canvas reports `data-orrery-motion-paused`. The state
  (`src/next/chrome/motionStore.ts`, `localStorage` key `observatory.next.motion-paused.v1`) is
  pushed to whichever renderer is current, so a rebuilt renderer is paused again. Reduced motion:
  the control is not drawn. `tests/e2e/preview-pause-motion-294.spec.ts`.
- **Reduced motion at runtime.** The renderer is shared across visits, so the page calls
  `setReducedMotion` whenever the setting changes: the drift stops at the next frame, damping goes
  and a flight in progress is cut to its end. A page that asks for a different `lineStyle`,
  `flightStyle` or `drift` than the shared renderer was built with gets a new renderer (the old one
  is detached and disposed).
- **Frame rate.** A drift step is taken at most every 30 ms: at 60 Hz that is every second frame
  (30 fps, the clock's own `MIN_FRAME_MS` cap), at 120 Hz every fourth; the rAF callbacks in between
  do no drawing. A step is time-based (capped at 0.5 s) so a slow GPU still drifts at 1.2 degrees a
  second in wall time. The 1x clock's once-a-second tick is moot while drifting.
- **Refits keep the angle.** `refitPreset` re-applies the drift's accumulated angle (kept inside one
  turn) after a resize, `setFrameReserve` or the heliosphere refit; the inspector opening or closing
  on a looked-up object does the same through `refitPose`, and on a close approach (whose view keeps
  the camera's side) the angle is simply not reset. The picture does not snap back mid-drift.
- **Landed (#349).** The canvas says when a pick's flight is in: `data-orrery-landed` is the pick's key
  (`focusOn`'s name, so the Moon and the heliosphere stops, which are frames and have no `focusBody`,
  report too) and is absent while it flies. It is written where the flight ends (both animators), on a
  cut (reduced motion, an instant move), when a drag or zoom cancels the flight, and at once when there
  is nowhere to fly. `focusOn` and any preset that names no pick clear it (`beginLanding`); a preset applied with a `landing` key (a satellite link's `orbit`, `openOrbit`; a link or guide lesson that names both a preset and an object, #386: `useOrreryLink` hands the pick's key to `applyPreset`) keeps the mark on that pick, so its flight ends on the pick and the panel opens; a refit never clears it,
  because the destination panel opening is itself a refit and would close and reopen the panel.
  **The panel waits for it (#349).** `DestinationFrame` stays mounted but is `display: none`
  (`data-pending`) until `useLanded(objectKey)` sees the mark equal its key, so Esc, Back and the
  page's ref work as always. It opens at once with no stage, a stage in `unavailable` (WebGL failed
  or the context lost), reduced motion, or a pick already landed. `useLanded` is a
  `MutationObserver` pair on the stage (`[data-orrery-stage]`, which always exists; the canvas host
  and canvas arrive inside it), watching the three data attributes through the subtree and the
  stage's direct children only: no polling, no frame loop. `focusOn(target, instant, landing)` names
  the pick in the mark, so a moon (whose target is its planet) still opens its own panel
  (`focusTarget.ts`), and a pick made before the renderer existed is flown to when it loads. A
  `role="status"` line beside the panel announces it, without moving focus. While it waits the panel has
  no box, so `OrreryPage` measures no inset for it; the reveal is a resize its observers see, which
  moves the body aside through `setViewInset` (a refit, not a second flight).
- **Bundle.** The new modules live in the `OrreryRenderer` chunk; its budget is raised (see the commit
  message and `scripts/check-bundle.mjs`). The first load does not change.
- **Tests:** `orrery-ship-flight.test.ts`, `orrery-ship-drift.test.ts`, `tests/e2e/orrery-ship-camera.spec.ts`.
  The preview e2e tests that wait for the loop to stop press a key first (the drift is on there).

## The opening: poster, then the Voyager sweep (#280)

Built behind `?next=1`, the site since the flip (#292). `NextHome` (the preview's lazy chunk) puts a **poster** over the load and then plays the **sweep**: September 1977 to now in 14 s, ending on the home view at real time, where the #279 drift runs. Default `/` and `/orrery/` are unchanged: no poster, no readout, no `data-orrery-sweep`.

- **Where it lives.** `src/next/opening/`: `sweepClock.ts` (the clock), `captions.ts` and `sweepPlan.ts` (what it says and when), `runOpening.ts` (the driver), `useOpening.ts` (the state machine), `OpeningLayer.tsx` and `opening.module.css` (poster and readout). The orrery's own chunks take only what the sweep must reach into: `OrreryRenderer` gets `viewFor`, `startOpening`, `openingPose`, `setOpeningTrails` and `endOpening`, `CraftLayer` gets `setTrails`, and `OrreryPage` gets two props (`opening`, `onStage`).
- **The clock.** `createSweepClock(keys, durMs, startWallMs)` is a monotone Fritsch-Carlson cubic through keys of wall fraction and sim time (`SWEEP_KEYS`). Its end key is the wall clock when it finishes, with zero speed on the curve. A wall clock that keeps moving would sit just behind a curve that stops, so the result is clamped to the wall clock (`Math.min`): it never runs past now, and the last stretch is real time (`rate` 1000 ms a second). It is pure (the caller passes the elapsed wall time) and has unit tests, including a plan whose curve is ahead of the wall.
- **How the renderer is driven.** `startOpening(driver)` swaps the renderer's `ClockReader` for the driver's `simTime`, clears the preset, focus and flight, and the frame loop calls `driver.frame()` once a frame before the bodies are placed (it sets the camera, `openingPose`, and the readout). `animating` includes `opening !== null`; nothing else requests a frame, so **`schedule()` is still the only requester** (#91). When `frame()` returns false the renderer calls `endOpening`: the clock is the page's again, the trails go, the bodies are placed at now, then `applyPreset(DEFAULT_PRESET)` cuts to the home view (framing the craft where they are now, not where the sweep date put them) and `drift.arrive` frees the drift. The loop then stops as it always does. The sweep never writes the clock store (nothing re-renders per frame); the time bar and voice line, which read the store, are hidden while it runs (`data-opening` on the page root).
- **Poster.** Static HTML and an SVG (no animation), drawn by `NextHome` until the flip. **In the shell from the flip (#332):** `src/next/opening/shellPoster.ts` holds the same poster as an HTML string with self-contained inline CSS (hex values, no tokens or fonts, each pinned to its token by `tests/unit/shell-poster.test.tsx`), and `scripts/view-shells.mjs` writes it into `dist/index.html` right after `<body>` between the poster markers, only when `ALL_VIEWS_ARE_HOME` is true (`renderHome`); source `index.html` and every other shell never carry it, and while the constant is false the built `/` differs from before only in hashed asset names (checked 2026-11-30 against a build of the parent commit, after normalising the hashes). `OpeningLayer` adopts the node it finds (`[data-next-poster][data-shell]`) instead of drawing its own: the same phase from `useOpening` sets its `data-state` and removes it at `gone`, so the lift, failure and failsafe rules below are one set. Two things the shell version needs that the React one does not: a `<noscript>` rule that hides it (it would cover the no-JavaScript message) and a CSS-only last-resort fade at 40 s (from parse; `POSTER_SHELL_FAILSAFE_S`, pinned at least 10 s past `POSTER_FAILSAFE_MS`, which counts from the hook's mount), because a failed entry script never reaches `useOpening`'s failsafe. It fades (400 ms) when the sweep starts, or as soon as the renderer is up when no sweep will play (reduced motion, a tap or key under the poster, a restart), or when it failed: the renderer failed (`failed`), a context was lost (`contextGone`), or the orrery's code did not load. It is derived from those states, so the WebGL-failure message is never under it. An `OrreryPage` render error lifts it at once too: `NextHome` wraps the page in `ReportingBoundary`, which shows the shared `ErrorBoundary` message and tells the opening (a page that threw never reports its stage). A 25 s failsafe lifts it whatever happens. **Only the sweep's start waits for the craft data** (`craft` in `OrreryStage`), at most 8 s: past that it plays without trails. So when a sweep plays, the poster lifts when it starts, not at renderer-ready: lifting earlier would show the home view for a moment and then jump back to 1977.
- **Skip.** A visible "Skip opening" button (top corner on a phone), a tap (`pointerdown`) or any key except Tab and the modifier keys (so a keyboard visitor can reach the button), from mount, and not once the renderer is unavailable. After a skip, focus goes to the stage (not `body`) and a polite live region says "Live"; it also announces each caption once while the counter stays `aria-hidden`. The deferred cut's timer is cleared on unmount. Input before the sweep starts means it never plays. The cut is deferred one task so the renderer's own drift-hold listener (same event) runs first and the arrival at home, which follows the cut, frees the drift instead of the reverse (listener order depends on when each mounted).
- **Reduced motion** skips the sweep (the canvas reads `skipped`); turning it on mid-sweep cuts it. **A restart after a lost context** does not replay it: only the first renderer the page sees gets an opening.
- **Trails.** Voyager 1, Voyager 2 and New Horizons (`naif:-31`, `-32`, `-98`) as A1 `trail` lines through `trajectoryPoints` (the path the chosen craft's trajectory draws), revealed as the sim date passes each point, brightest at the craft. A1 only (the preview always is). They go when the sweep ends: the home view does not carry them.
- **Captions** (`captions.ts`, each with its source): the four flybys from NASA's Voyager mission pages (Jupiter 5 Mar 1979 and Saturn 12 Nov 1980 for Voyager 1, Uranus 24 Jan 1986 and Neptune 25 Aug 1989 for Voyager 2), New Horizons' launch (19 Jan 2006, 19:00 UT, NASA's New Horizons page: the craft data's `launch` is only a span seed, 20 Jan) and Voyager 1's heliosphere crossing, 25 Aug 2012 (NASA/JPL). `SWEEP_KEYS` takes each caption's date from `OPENING_CAPTIONS`, so the clock and the words cannot drift apart. `sweepPlan.ts` places the clock's keys so each is the latest caption for over a second and the last has time to be read (a unit test measures it).
- **Numbers.** The counter's date changes live, so it is Archivo with `tabular-nums` (the 2026-11-28 type decision), not Big Shoulders.
- **Canvas hooks for e2e:** `data-orrery-sweep` = `running`, `done` or `skipped` (absent on the default site); `data-orrery-trails` = `trails:points drawn` (`3:812`, then `0:0` after the sweep); the readout is `[data-opening-hud]`, the poster `[data-next-poster]`.
- **Tests:** `tests/unit/opening-sweep-clock.test.ts`, `tests/unit/opening-captions.test.ts`, `tests/e2e/opening-sweep.spec.ts`. The older preview specs open the page through `gotoPreview` (`tests/e2e/openingPayload.ts`), which mocks the craft and clicks Skip.
- **Bundle:** the sweep's code is in the `NextHome` chunk; `OrreryRenderer` grew by the trail and handover methods only.

## The destination panel (#281)

Built behind `?next=1`, the site since the flip (#292). Picking an object in the preview opens a **destination panel** instead of the classic Inspector drawer: a title, a Follow star, Expand, Close, a row of tabs and the active tab's content. Default `/` and `/orrery/` are unchanged (the classic drawer, no tabs, Follow or Expand). The stops' real tabs come later: Earth (#283), Earth orbit (#284), Sun (#285), Moon, Mars, Near Earth and Beyond (#286), the Today hub (#287). For now every object has one tab, **Now**, holding today's Inspector card, so nothing the Inspector shows is lost.

- **Where it lives.** `src/next/destination/`: `registry.ts` (stops, tabs, what each mounts), `Tabs.tsx` (the WAI-ARIA tabs pattern), `DestinationFrame.tsx` (the panel), `DestinationAddress.tsx` and `address.ts` (place and tab in the hash), `shown.ts`, `followStore.ts`, `destinationStore.ts`, `slot.ts` (what `NextHome` hands the page). The orrery's chunks take only the hook: `Inspector`'s optional `frame` prop (default = today's drawer, `ClassicFrame`, and the `CLASSES` it passes down), `OrreryPage`'s `destination` prop (`destinationSlot.ts` is types only) with `panelSide`, `clearSelection`, the `resolveFocus` call and the `Address` render, and `panelInset`'s optional `side`. **`src/next/` must not import `orrery.module.css`:** the frame wears the drawer's class names from its `classes` prop, because importing the page's stylesheet splits it into a shared chunk (`orrery.module-*.js`) that the classic `/orrery/` then fetches too (seen once while building this unit).
- **The registry.** Plain data: `STOPS`, each with `id`, `label`, `matches(key)` and `tabs`; each tab has `id`, `label`, `Content` and `mounts: { sources, panels }`. `stopForKey` picks the first stop that claims a scene key; `OBJECT_STOP` ("every other body or craft") claims all and is last. A later unit adds rows, and moves what it mounts from `PENDING` in `tests/unit/destination-coverage.test.ts` to its tab's `mounts`. `Content` receives the Inspector card as `children`; a stop with its own tabs ignores it.
- **The coverage test.** Fails if a `SourceName` (`SOURCE_NAMES` in `health.ts`) or a panel component (every `.tsx` in `src/components/panels`, `stage` and `lens`, every `*Panel.tsx`, and a named few: SatBrowser, WorldMap, GlobeHost, Ticker, ConsoleVoice) is mounted by no stop and is not in `PENDING_*` naming #283 to #287, or is both; or a name in `PENDING`, the exempt list or a tab does not exist. Helpers (ApodLightbox, SkyDome, KpSparkline, SunRegionLayer, ExpandButton, GlassPanel) are exempt with a reason. `PENDING` must be empty before the flip (#292); a `.todo` says so. The mounts are a declaration the test checks against the real lists, not proof the tab renders the panel. The Now tab mounts the orrery's own feeds (`orrery-bodies`, `orrery-dwarfs`, `orrery-smallbodies`, `orrery-sats`, `discos`, `jpl-lookup`, `jpl-trajectory`); `orrery-neo` and `spacetrack` stay pending because the card shows one row of what #286 and #284 list in full.
- **Tabs** follow the WAI-ARIA pattern with automatic activation: one tab stop (roving tabindex), Left and Right wrap, Home and End, `aria-selected`, `aria-controls`, and a tabpanel labelled by its tab. Up, Down and Esc are not taken. On a phone the row scrolls sideways. With one tab, the keys keep focus on it; the multi-tab movement is proved in `tests/unit/destination-tabs.test.tsx` with a fake set of tabs, because no production stop has two yet.
- **Expand** widens the drawer to 72% of the stage (at most 1080 px). The page keeps the object visible at the left edge through the **view inset** it already sets from the panel's box. A drawer wider than 60% of the stage would read as a bottom sheet, so the expanded panel says `data-side="right"` and `panelInset(stage, panel, 'right')` honours it (on a phone it does not say it, and stays a sheet). Esc collapses and takes the key (`preventDefault`, on `document`, like the guide's and the close-up's listeners), so the page's own Esc, which deselects, leaves the object open; a second Esc deselects. With the guide open too, whichever listener runs first takes the press and the next press reaches the other. Focus goes to the panel's title on expand and back to the Expand button on collapse, only on the visitor's own toggle (never on a mount or a reselect). Closing the panel, or choosing another object, forgets the expansion and the tab. A guide lesson caps the phone sheet at 30% for the lesson's scene; Expand overrides that.
- **The phone** (under 900 px) is the page's bottom sheet, with the bottom inset it already sets, `env(safe-area-inset-bottom)` on the sheet's offset (it does nothing until the page sets `viewport-fit=cover`, which `index.html` does not today: do it at the flip, #292), 44 px touch targets, and the tab row scrolling sideways. Expanded, the sheet rose to 78% of the stage and left a strip for the object; since #288 it takes the whole screen (see "The chrome"). The panel is solid black: a see-through sheet let the time bar and the guide chip read through it.
- **The address.** Read, written and watched only through `viewRoute` (`readLocation`, `navigate`, `subscribeLocation`, `urlWithHash`, which keeps the path and `?next=1`). `#place=saturn&tab=now`, written next to the keys it does not own (`t`, `layers`). A place is a lower-case body name or a scene key (`naif:-31`). Loading it flies to the object and opens the tab; the visitor's own pick, tab change or Close is a history entry, so Back and Forward work, while tidying an address the visitor did not change (a junk tab, an unknown place) uses `replace`. A place the catalog lacks (a dwarf planet by name, `sbc:` keys, `lookup:`, `sat:`) is requested and waited for by `stepFocus` (`linkFocus.ts`), the same step `useOrreryLink` uses, so it resolves in the preview as in an orrery link. A place that names nothing, once the data has answered, is replaced in the address by what is shown; an unknown tab falls back to the first. An orrery link's `focus=` is read as the place when there is no `place`; the preview does not write `focus`. **An address that names a place skips the opening sweep.** The `sat:` path runs the shared step (opens Earth orbit, waits for the group, widens once) but has no e2e of its own yet.
- **Follow.** A star with `aria-pressed`, kept in localStorage under `observatory.next.follow.v1` (at most 200 keys). Every read and write is in try/catch, so a private window still works for the visit. The Today hub ranks items about followed places higher (#287), and the corner's Following list shows and flies to them (#288, see "The chrome").
- **Canvas and panel hooks for e2e:** `aside[data-destination]` with `data-stop`, `data-tab`, `data-expanded`, `data-side`; the canvas's `data-orrery-inset` (right, bottom, top) follows the panel.
- **The guide** (`guide/sections.ts`) was shared with the classic page and said nothing about the preview's tabs, Follow or Expand, so classic visitors were not told about controls they lacked (the classic page is gone). The redesign's controls are documented in the guide rewrite (#291). One thing changed in #288: Find and Learn moved to the corner, so the preview's guide swaps one paragraph (`CORNER_SECTIONS` in `guide/sections.ts`, chosen by the page's `corner` prop); the classic guide is word for word as it was.
- **Tests:** `tests/unit/destination-{address,follow,registry,tabs,frame,coverage}.test.ts(x)`, `tests/e2e/destination-panel.spec.ts` (1440 and 390).

## The Earth stop (#283)

Built behind `?next=1`, the site since the flip (#292). Choosing Earth in the preview (a click, a link, `#place=earth`) opens its own stop: **Quakes, Hazards and weather, Aurora and Kp, Climate, Tonight's sky, Deep Space Network**, then **Now** (the Inspector's card for the planet, kept last so `tab=now` links and the facts survive: a seventh tab the issue did not list, added so no data is lost). The first tab is what no `tab` means, so `#place=earth` stands without `&tab=quakes`. Decisions: ADR 0040's 2026-11-28 addenda (option B, the sky link, the arrival size).

- **Where it lives.** `src/next/earth/`: `earthStop.tsx` (the row for `STOPS`; each tab's code loads when it is first shown), `tabs/*Tab.tsx`, the supplements the tabs add beside the console's panels, `earthMarkerLayer.ts` and `EarthMarkers.tsx` (the markers), `EarthStopHost.tsx` (mounted by `DestinationAddress`), `homeSkyLink.ts`, `homeSkyAddress.ts` and `skyKeys.ts` (the sky view's address), `earth.module.css`.
- **The markers are drawn on the orrery's own Earth, in its one WebGL context.** The globe's `GlobeLayerObjects` builds them (quake spikes, fires, the ISS and its trail, tracked satellites with plates, and on the right tab events, GDACS alerts and the aurora with its reach lines); `EarthMarkerLayer` parents its group to Earth's skin mesh and keeps it current. No hand-over to `GlobeRenderer`, no second canvas. Fireballs are drawn on the Hazards and weather tab since #286. Not drawn yet: launch pads and DSN stations (the globe's other layers; not asked for), bloom, and the night side (#296).
- **The seam in the renderer is small and preview-only.** `OrreryRenderer.setEarthHook(hook)` (called once per drawn frame, after the bodies are placed and before the draw, with `EarthFrame` from `earthHook.ts`: Earth's skin, the camera, a pixel scale and the canvas size) and the per-object arrival setting `setArrival(key, arrival)` (since #286 one setting for Earth, the Sun, Mars, the Moon and the deep-space craft: see "The Moon, Mars, Near Earth and Beyond stops"); `BodySkins.earthSkin()`. The hook never asks for a frame (`schedule()` stays the only place, #91), and `dispose` drops it. The page hands the destination slot the `renderer` (`DestinationAddressProps.renderer`).
- **Arrival size.** The brief and the spec's stills say about 200 px radius at 1440 and about 67 px on a 390 px phone; `useArrivals` (`src/next/destination/`) sets that while the renderer is up (before the flight, whose distance is worked out at the pick) and clears it when the preview goes. `#place=earth` alone arrives at about 35 px (the Earth-Moon framing) without it.
- **The chunk.** `EarthMarkers` is its own lazy chunk, imported when Earth is chosen, and it takes `GlobeLayerObjects` from the globe's own chunk (`GlobeRenderer` re-exports it): a second importer of `layers.ts` would have split it into a file the classic Earth console fetches too (the spike's `layers.js`, +4.3 kB). `EarthMarkerLayer` imports the globe's code as types only.
- **The focusable list.** Real elements over the canvas (`[data-earth-markers] [role=listitem]`, one per quake, event, alert, tracked satellite and the ISS; not the fires: hundreds of tab stops are not access), positioned each frame from the layer's own projection through refs, never state. A marker behind Earth is `hidden` unless it has focus. **The list is one tab stop** (a roving tabindex, `rovingMarkers.ts`): one shown marker has `tabindex=0`, Tab enters and leaves in one press, the arrows move between the shown markers and Home and End jump. The order is the ISS and satellites, then GDACS alerts and events, then quakes strongest first. Pointer events go through to the canvas. Focus shows a tooltip with the same label the globe used (`quakeLabel`).
- **Console panels are reused untouched where they are in the first load.** `SeismicPanel`, `NwsAlertsPanel`, `GeomagKpPanel`, `SunMoonPanel`, `PlanetsPanel` and `GlassPanel` are in the entry. A first build gave four of them an opt-in prop (and `GlassPanel` two data attributes); its entry came out 519 bytes gzip larger (50,014 to 50,533; not isolated: that build also kept a `vec3ToLatLon` export the entry does not use and exported more bindings). So the tabs compose them instead: `Plate` (a hook for the restyle) around the panel, and supplements beside it that read the same hooks (`QuakeTable`, `AftershockTable`, `NwsAlertTable`, `SunTimesExtra`, `HazardFeeds`, `AuroraDetail`). The panels in lazy chunks (`EpicPanel`, `SkyViewPanel`, `CometsTonight`) take an opt-in prop or the address context. The restyle is `earth.module.css`: it points the classic tokens the panels read at look A inside `.tab` and takes the plate down to a hairline block. The Climate and Tonight tabs get `Co2Panel`, `EpicPanel` and `SkyViewPanel` from `EarthConsoleRest` and `SkyConsoleRest`, which re-export them, so the classic consoles load no file of their own because of the preview. **`WeekCount` in `TonightTab` imports `useCometsTonight` on purpose** (it reads the cache and fetches nothing): the Tonight tab then shares `skyLink.ts` and that hook with the Tonight panel and the sky view, so the bundler keeps them in one file. Without that import the hook split into a file of its own that the classic Sky console fetched too (measured in this unit). Do not delete it without re-checking the chunk list.
- **Colour inside reused panels (#351).** Cyan is spacecraft and telemetry only, but the console's panels draw cyan and green (a miss distance, the next Moon phase, a B flare, an elongation, a low aftershock chance). `Plate calm` re-points the classic `--signal`, `--signal-2`, `--cyan`, `--terminal` and `--green` to look A's inks (`.calm` in `earth.module.css`); it is opt-in, and every plate of the Earth, Sun, Near Earth, Mars, Moon and Today tabs is calm except the Deep Space Network's. The Orbit, Beyond and shared Launches plates are not (their owners decide). Amber is not re-pointed: the status steps and "watch" names carry meaning in it. `tests/unit/stop-panel-colours.test.tsx` pins the plates; `tests/e2e/preview-colours-351.spec.ts` resolves the real colours on four tabs.
- **What each tab shows.** Quakes (#350): the lead (count, M4.5 and up, strongest, with no place name), the hourly chart (`QuakeHours`: 24 bars, the oldest at the left, a zero-count hour a hairline, an hour with a hazard-strength quake in the hazard colour; the threshold is `quakeStatus`'s M6 in `severity.ts`, not the spec mock's "an M5 or bigger"), every quake of the last 24 hours with depth, tsunami flag (a diamond and words), USGS link, sortable; the aftershock odds for the next day and the week. `SeismicPanel` is drawn in Expand only: its four strongest and its odds are the table and the odds table again, so the strongest quake is named once. Hazards and weather: `NwsAlertsPanel`; natural events, GDACS alerts and fires; Expand adds every US alert. Aurora and Kp: `GeomagKpPanel`; Expand adds the forecast times, the reach table and the recent Kp readings. Climate: CO2, EPIC with NASA's whole caption, the sub-solar plate (with the longitude under the camera, written by the marker layer through `earthFacing.ts`). Tonight's sky: planets, Sun and Moon with transit and the end of civil twilight, tonight's passes and comets, the sky view of one object, the celestial chart. Deep Space Network: `DsnPanel`.
- **Expand** (Quakes and Hazards and weather) shows the classic MapLibre map (`WorldMap`, attribution control `compact: false`, worker URL wired by the component itself) with its own layer switches: `WorldMap` takes an optional `layers` prop, so the choices here never write the layers the classic console saved. Hazards: US alert polygons, events, alerts, fires, air quality, buoys, aircraft, rain; Quakes: quakes, ISS, events. The map keeps the classic warm grade (`basemap.ts`); look A's neutral map is a later choice.
- **Tonight's sky and ADR 0033.** The sky view's state is still the address and the panels still only read it. `SkyAddressContext` (the context object alone, in `lib/sky/skyLink.ts`, the chunk both panels already share; the preview's hook and address are `src/next/earth/useHomeSkyLink.ts` and `homeSkyAddress.ts`, so the classic pages load none of them) lets the tab keep it in the home hash as `sky=sbc:<SPK-ID>` and `skyat=<ISO UTC>` (the Sky console's `target` and `t`; `t` is the orrery clock's here). `withDestination` drops both unless the address is `place=earth&tab=tonight`. Not done: the orrery inspector's own "Sky view" button still navigates to `/sky/`, which the preview loads in full as the classic site (still so after #289: the route map reads an old address at `/`, and the flip's `ALL_VIEWS_ARE_HOME` is what routes a move to `/sky/`, #292).
- **Bundle (gzip, measured on the final build against `caac7e3`; `scripts/spike-chunk-sizes.mjs`).** First load 165,722 to 165,802 (+80), all in `index.js` (50,014 to 50,094; `vendor.js`, the runtime and the CSS are unchanged): the entry's trailing `export{}` clause names the entry modules the new lazy chunks use (105 to 121 bindings when measured at +69; the last 11 bytes after the review fixes were not traced). The entry's code was the same when measured at +69 (a normalized diff of the two builds showed five lines of renamed identifiers). `OrreryRenderer` 43,883 to 44,085 (+202), so `orreryGzip` is 44.5 kB. `NextHome.js` 7,023 to 8,470 and its CSS 2,214 to 3,249. New lazy chunks: `QuakesTab` 2,037 (2,513 after #350: the hourly chart, measured with `gzip -c` on a 2026-11-30 build), `HazardsTab` 1,727, `TonightTab` 1,285, `AuroraTab` 1,233, `ClimateTab` 758, `DsnTab` 356, `EarthMap` 734, `Plate` 169 (215 after #351's `calm` prop), `earthFacing` 157, `EarthMarkers` 3,043. Classic chunks that changed: `GlobeRenderer` 9,930 to 9,956 (the re-export), `EarthConsoleRest` 1,948 to 1,978, `SkyConsoleRest` 8,855 to 8,893, `skyLink` 1,421 to 1,538 (the address context and the keyed parse and write; the hook is preview-only), `WorldMap` 289,354 to 289,370 (the `layers` prop); no file the classic site did not load. The guide (`sections.ts`) is unchanged: no control it explains changed.
- **Canvas and panel hooks for e2e:** `[data-earth-markers]` and `[data-marker=quake:0|events:0|disasters:0|satellites:0|iss]`; `[data-earth-map]`; `[data-tsunami]`. Markers are checked through these, not through pixels.
- **Tests:** `tests/unit/earth-{home-sky-link,marker-layer,stop-small,stop-host,tab-panels,tonight-sky-address}.test.ts(x)`, `destination-coverage.test.ts` (nothing pending on #283), `tests/e2e/earth-stop.spec.ts` (1440, 390, and the classic `/orrery/` and `/` unchanged).

## The night side (#296)

Built behind `?next=1`, the site since the flip (#292) ([ADR 0040](../decisions/0040-the-orrery-is-home-and-data-lives-at-destinations.md), addendum 2026-11-30). The orrery's Earth draws city lights and a day/night terminator, the owner's condition for drawing the Earth stop's markers on it (option B).

- **Where.** `src/components/orrery/three/skinNight.ts` (the shader splice, `skinSunDirection`, the uniforms) and `BodySkins` (`setNightSides`, the per-planet load and release); `OrreryRenderer.setSkinNight(on)` is the seam (generic: every planet whose `BODY_IMAGERY[body].night` exists, today Earth) and `src/next/earth/useSkinNight.ts` calls it from `DestinationAddress`. The classic page never calls it, so it fetches no night map and its Earth is plain `MeshLambertMaterial` as before (the night program is compiled in only when it is switched on).
- **One light.** The night code is spliced into the Earth skin's Lambert shader before `opaque_fragment`: `outgoingLight += brass * pow(city, 1.6) * 1.8 * (1 - smoothstep(-0.08, 0.12, ndl)) * nightAmt`. Those two curves and the brass (`GLOBE_GRADE.night`) are the classic globe's, copied (a test compares the strings with `globe/three/shaders.ts`, which the orrery must not import). No copper grade.
- **Sun direction.** `skinSunDirection(sun, earth, skinQuaternion)`: the drawn Sun's position minus Earth's, in the skin's axes (+x lon 0, +y north, -z 90 E). Set each frame the skin draws. It follows the drawn scene, so the terminator matches the point light in every scale and the fly-in's ease. Against the classic globe's `subsolarPoint` it agrees to 1 degree on Apr 15, Jun 13, Sep 1 and Dec 25 (equation of time nil) and differs by the equation of time otherwise (about 4 degrees of longitude in early November): `solar.ts` leaves that out, the ephemeris includes it.
- **Loading.** `night-2048.webp` (64,738 bytes) loads once the preview is on and Earth's skin draws (6 px, `SKIN_MIN_PX`), after the day map; a failure leaves the day skin (`night` state `failed`, `nightAmt` 0). No 4096 map, no preload. Turning the night side off (the preview leaving) disposes the map, and a map arriving after that is disposed on arrival (an epoch counter). `data-orrery-night="on"` is on the canvas while any night map draws. The map's URL is the imagery table's own, not a second copy.
- **Credit.** `BODY_IMAGERY.Earth.night` is printed by `ImageryFacts` (prop `nightSide`) when the card is the redesign's frame, so the credit shows where the imagery credit shows and only while the map is drawn.
- **Measured (07c0ddd against #296, macOS Chromium on Metal, `scripts/` harness not committed).** GPU process RSS at the Earth stop, three runs each: 141 to 149-150 MB at 1440 (+8 to +9 MB) and 135-137 to 144 MB at 390 (+7 to +9 MB); a 2048 RGBA8 map with mipmaps is 11.2 MB by arithmetic. Programs 7 to 8 (the Earth's night variant), textures +1 at 1440. Bundle (gzip -9 of each file in `dist/assets`): `OrreryRenderer.js` 44,550 to 45,452 (+902; budget 45,000 raised to 46,000), `imagery.js` +81 (the credit text), `OrreryPage.js` +70, `NextHome.js` +50, `index.js` 51,841 to 51,847 (+6, the entry's trailing export list; `vendor.js` and the runtime unchanged), every other file within 5 bytes (hashed names). 96 files in both builds, none added or removed. Requests: the preview adds `night-2048.webp` at Earth; `/orrery/#focus=Earth` and `/` add none (`/` asks only for the globe's own 2048 pair, as at `07c0ddd`).
- **Tests.** `tests/unit/orrery-earth-night.test.ts` (the Sun direction against the ephemeris and the classic subsolar point, the shader anchors and uniform wiring, which textures load and when, release), `earth-night-credit-and-seam.test.tsx`, `tests/e2e/earth-night.spec.ts`. The look is proved by real-GPU frames, not pixels in a test.
- **Not here.** Bloom (the orrery has none) and the 4096 tier.

## The Earth orbit stop (#284)

Built behind `?next=1`, the site since the flip (#292). Choosing any satellite (`sat:<NORAD id>`: the ISS from Find, a row of the browser, a link) opens the Earth orbit stop: **Now, Satellites, Launches, Altitude**, each with Expand. The classic `/orrery/` and the site without the flag are unchanged.

- **Which place is "Earth orbit".** There is no scene object called that (the orrery's Earth orbit is a camera preset, `data-orrery-focus="orbit"`, not a selection). The stop matches every `sat:` key, so the browser and the box score stay beside whichever satellite is chosen. `#place=earth-orbit` (also `earth orbit`, `iss`) reads as the ISS, `sat:25544`, and the address is then rewritten in place to `#place=sat:25544`. Written out in `src/next/orbit/orbitPlace.ts`, with the satellite prefix and the ISS id spelled out there rather than imported from `satView.ts`: an import from the preview's chunk split `satView`, `satToggles`, `satCatalog` and `units` into shared chunks the classic page also fetched (seen in the build, 4 new files). A unit test pins both spellings to `satView`. Choosing the preset button alone selects nothing, so it opens no stop.
- **Where it lives.** `src/next/orbit/` (`orbitStop.tsx`, `tabs/`, `altitude.ts`, `AltitudeChart.tsx`, `satPanelStore.ts`), plus `src/next/shared/LaunchesTab.tsx`. `TabContentProps` gained `objectKey`, so a stop that serves many objects knows which one is open; `lazyTab` moved to `src/next/lazyTab.tsx`.
- **Now.** For the ISS: `IssPlate` (height, speed, ground point; its Globe/Map toggle is not drawn when `onMapMode` is absent, +3 bytes gzip in the first load), `PeopleInSpacePanel` composed untouched, then the agency counts the feed carries and the panel does not, then the Inspector's card. For any other satellite: the card.
- **Satellites.** The Box Score lead (satellites, debris, rocket bodies), the week's re-entries (TIP) with the last 30 days in Expand, Hubble and Tiangong's live positions (the `satellites` feed), and the satellite browser. The browser needs the page's switches and loaded field, so the page builds `SatPanelInputs` (a memo, null on the classic page) and `useSatPanelSync` copies it into a store only while a satellite is chosen. The browser is the page's own lazy `LazySatBrowser` (exported from `SatControls.tsx`): a tab importing it itself would split its shared modules (the same chunking trap).
- **Launches.** One component for two places: `LaunchesTab` takes no props and knows no stop, so the Today hub (#287) mounts the same file. `LaunchPanel` is taken from `OrbitConsoleRest`'s chunk, which re-exports it (a separate `LaunchPanel` chunk appeared otherwise).
- **Altitude.** `/api/spacetrack?part=history` (the Function already existed and nothing fetched it): `spacetrack:history:v1`, 245,035 bytes on 2026-11-29 (ISS and Hubble 676 weekly element sets each, Tiangong 344, months 2016-01 or 2021-05 to 2026-10), served by `serveKv` (streamed, Cache API, no KV write). It is a source, `spacetrack-history` (`health.ts`: the ISS with 13-column rows; degraded after 60 days; not a headline; a probe in `check-health.mjs`). Client: `fetchSpaceTrackHistory` (`getJsonMeta`), `useSpaceTrackHistory`, a zod tuple schema with no unions. The altitude is an approximate mean from each set's mean motion by Kepler's third law (`altitude.ts`; Kozai mean motion, so a few km from SGP4), labelled so. **The history ends at the last completed month** (`historyPlan` asks months before the current one only, `src/lib/spacetrack.ts`; the stored months ended 2026-10, so the last set is 29 Oct): the newest point is therefore the live element set the site already fetches (`useLiveElements`: `/api/iss-tle` for the ISS, `/api/satellites` for Hubble and Tiangong, same formula), joined to the line across the unfinished month, and the lead says "now" only for it, else the set's date. One `plotModel` scales the axis, the line and the lead's extremes from the same series; a hole of 3 weeks or more in the history breaks the line (the real gaps are at most 10.5 days, so it is continuous today). The SVG chart is drawn at its measured width so its 11 px labels do not shrink on a phone; fixed 220 px height; an image with the summary sentence as its name, the same sentence on the page, and a by-year table in Expand. The tab shows two years, Expand all since 2016. Hubble and Tiangong are buttons beside the ISS. Credit: "Space-Track.org (USSPACECOM)". Never written or deleted from here.
- **Bundle (gzip, 2026-11-29 against 76f29ff).** First load 165,802 to 165,892 (+90), all in `index.js` (50,094 to 50,184). Traced by reverting the `IssPlate` edit: that is +3, the rest (+87) is the new source's contract in `health.ts`. New lazy chunks: `AltitudeTab` 2,350 (+307 css), `SatellitesTab` 1,541, `OrbitNowTab` 832, `LaunchesTab` 643, plus shared preview-only `Lead`, `orbitPlace` and `useOrbitExpanded`. `NextHome` 8,470 to 9,045. `OrreryPage` 39,900 to 39,934, `OrreryRenderer` 44,085 to 44,087; no budget moved.
- **Tests:** `orbit-altitude`, `orbit-tabs`, health and check-health cases, `destination-registry`, `destination-address-sync`, the coverage test (nothing pending on #284; `launches` and `LaunchPanel` left #287's list), `tests/e2e/earth-orbit-stop.spec.ts` (needs `serveMoons`: the Earth orbit view only opens with Earth and the Moon in `orrery-bodies`).

## The Sun stop (#285)

Built behind `?next=1`, the site since the flip (#292). Choosing the Sun (a click, a link, `#place=sun`) opens a stop with **Now, Wind and storms, Forecast, Imagery**, each with Expand. The classic `/orrery/`, `/sun/` and the site without the flag are unchanged (e2e checks the three, and that none of the stop's chunks is fetched).

- **Where it lives.** `src/next/sun/` (`sunStop.tsx`, `tabs/`, `restPanels.tsx`, `SunLead.tsx`, `flux.ts`, `sun.module.css`) and `src/next/shared/RecentKp.tsx` (the Kp table, shared with the Earth stop's Aurora tab).
- **Arrival.** Choosing the Sun flies in to it as Earth is flown to: the per-object arrival setting `OrreryRenderer.setArrival('Sun', px)` (preview only, none on the classic page), set with Earth's by `useArrivals`: 200 px radius at 1440, 67 px on a phone, reduced motion cuts to it.
- **Now.** `SunLead` (flare class and flux, written 3.2 × 10⁻⁷ with a spoken name, from `xray.currentFlux`), `SunStage` (the SDO disc in five wavelengths, SWPC's region marks, the GOES class; **in Expand only since #350, at 640 px**: the orrery already draws the Sun behind the short panel), `SolarActivityPanel` (X-ray, then the NOAA scales: observed now, then the forecast chances), then the Inspector's card.
- **Wind and storms.** `SolarWindPanel` (wind, Bz, density and Kp with its sparkline), `GeomagPanel` (Dst, Bz), `CmePanel` (WSA-ENLIL). Expand adds `RecentKp`.
- **Forecast.** `SolarRegionsPanel extended` (flare odds, then each region with spot class and the C, M, X and proton odds; the table, and only the table, scrolls sideways in a focusable box), `SwpcAlertsPanel` (six headlines of up to 120 characters; in Expand ten, each with its whole message: `text`, from the headline on, at most 1500 characters, cache key `noaa:swpc-alerts:v4`, #300, #380: the newest ten by UTC issue time, whatever order NOAA lists them), `SolarCyclePanel`, `SpaceWeatherStrip` (DONKI: four events; all in Expand).
- **Imagery.** `SunImageryPanel`: HMI magnetogram from sdo.gsfc.nasa.gov, LASCO C2 and C3 from soho.nascom.nasa.gov, fetched directly (the CSP allows both, nothing is proxied). The chosen view is drawn in ink, not the console's cyan (`sun.module.css`). The tab credits NASA/SDO and its AIA, EVE and HMI teams, and SOHO as an ESA and NASA project.
- **Chunking.** The Rest panels come through `SunConsoleRest`'s own re-export (`restPanels.tsx` lazy-loads them from there); the first-load panels (`SunStage`, `SolarActivityPanel`, `SolarWindPanel`, `GeomagPanel`) are imported directly and composed untouched. `ls dist/assets` before and after: the new files are only the tabs' own (`SunNowTab`, `WindTab`, `ForecastTab`, `ImageryTab`, `restPanels`, `RecentKp`, `sun.module`, `sun.css`).
- **Bundle (gzip, 2026-11-29 against `4de659d`).** First load 166,258 to 166,277 (+19), all in `index.js` (50,531 to 50,550; `vendor.js`, the runtime and the CSS unchanged): its export clause names 130 bindings, up from 125, and the other differences are renamed identifiers. `NextHome` 9,046 to 9,456; `OrreryRenderer` 44,084 to 44,131 (the Sun arrival seam). New lazy chunks: `SunNowTab` 871, `WindTab` 494, `ForecastTab` 516, `ImageryTab` 483, `restPanels` 459, `RecentKp` 659, `sun.module` 78 (+137 css); `AuroraTab` 1,232 to 1,048. Classic: `SunConsoleRest` 4,856 to 5,232 and its css 1,730 to 1,785 (the optional props, the scroll box and the re-export), no file the classic site did not already load.
- **Tests:** `sun-tab-panels` (flux, the lead, each panel's default render and its prop, `RecentKp`), `destination-registry`, the coverage test (nothing pending on #285), `tests/e2e/sun-stop.spec.ts` (1440, 390, and the classic `/orrery/`, `/sun/` and `/`).

## The Moon, Near Earth and Beyond stops (#286; Mars retired from this list, #267)

Built behind `?next=1`, the site since the flip (#292). Three stops and the card for every other object (Mars is one of those since #267: its weather feed was retired, see ADR 0040's addendum of 2026-12-01). Decisions and the bundle numbers are in ADR 0040's addendum of 2026-11-29. The classic `/orrery/`, `/sky/` and `/` are unchanged (e2e checks they fetch none of the new chunks, that the classic Sky view keeps twelve approaches and eight fireballs, and that a moon still sends the classic camera to its planet).

| Stop       | Claims                                                                       | Tabs                                          | Arrival                                                 |
| ---------- | ---------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------- |
| Moon       | `naif:301` (`#place=moon`)                                                   | Now, Next phases                              | the Earth-Moon frame                                    |
| Near Earth | `L1`, the L1 craft, `sb:` approaches, `scout:` (`#place=near-earth` is L1)   | Now, Close approaches, Impact risk, Fireballs | the Earth-Moon frame, as L1 or an approach already does |
| Beyond     | Voyager 1 and 2, New Horizons (`#place=beyond` or `heliopause` is Voyager 1) | Now, Exoplanets                               | the heliosphere frame                                   |
| any other  | everything else                                                              | Now (the card, with Follow)                   | the classic framing                                     |

- **Where it lives.** `src/next/{moon,near,beyond}/` (`*Stop.tsx`, `tabs/`), `src/next/destination/{arrivals,useArrivals,placeKeys}.ts`, `src/next/near/{nearStore,approachRows,ApproachList,SentryAll,sentryOrder}`, `src/next/earth/fireballMarkers.ts`, `src/lib/{moonPhases,fireballTime}.ts`.
- **The arrival seam** is `OrreryRenderer.setArrival(key, arrival)`, `clearArrivals()` and `hasArrival(key)` (preview only; the classic page sets none). An arrival is a radius in px or a `FocusPreset`; `arrivalTable(width)` is the whole table. A frame arrival is checked in `focusOn` before the "nowhere to fly" test, and `OrreryPage.select` does not redirect a moon with an arrival to its planet. Reduced motion cuts (`focusOn`'s `instant` default).
- **Keys are written out** in `placeKeys.ts` and pinned to the craft table by `destination-place-keys.test.ts`: importing the craft table from the preview split it onto the classic page. Close approaches are `sb:`, never `sbc:` (comets and dwarf planets).
- **Moon.** Phase, illumination and rise and set from USNO (`useSunMoon`), the next phases from Meeus (`moonPhases.ts`, a minute or two). With no USNO answer the tab says so and still gives the next phase.
- **Mars** has no stop since #267: it is the generic planet card (the `object` stop, one Now tab), and keeps its arrival, a flight in at 200 px (67 on a phone), through `MARS_KEY` in `arrivals.ts`. An old `&tab=weather` link lands on Now.
- **Near Earth.** Close approaches: `AsteroidTable all` (the week's NeoWs, twelve in the console; the short tab hides the velocity column so the table fits the 440 px panel, found by position because the classic cell classes are hashed, and Expand keeps all six, #352), then the orrery's own list (JPL CAD and Horizons, six, all in Expand, each a button that flies there), handed over by the page through `nearStore`. Impact risk: `SentryPanel` untouched; Expand draws `SentryAll` (the 50 the Function stores). Fireballs: `FireballList all` (30), times read as UTC.
- **Beyond.** Now is the Inspector's card (Voyager's facts); Exoplanets is `ExoplanetPanel` with the count in ink, not the cyan of spacecraft and telemetry.
- **Chunking.** The tabs take `AsteroidTable`, `FireballList` and `ExoplanetPanel` from `SkyConsoleRest`'s own re-export; `SentryPanel`, `useSentry` and the formatters are in the entry and are imported directly.
- **Tests:** `destination-{arrivals,place-keys}`, `moon-phases`, `mars-weather-retired`, `fireball-time`, `earth-fireballs`, `near-stop-{panels,tabs}`, `destination-registry`, the coverage test (nothing pending on #286), `tests/e2e/moon-mars-near-beyond.spec.ts` (1440 in Auckland, 390, and the classic `/orrery/`, `/sky/` and `/`).

## The Today hub, the news pulse and the DSN lines (#287)

Built behind `?next=1`, the site since the flip (#292), on home. The Today hub is the list of what changed, with Launches, News and the Picture of the day beside it; the news pulse rings the objects the list has news about; the Deep Space Network lines join Earth to each craft in contact. The classic `/`, `/orrery/`, `/sun/`, `/sky/` and `/orbit/` are unchanged (e2e checks they have no hub and fetch none of the new files). Decisions and the bundle numbers are in ADR 0040's addendum of 2026-11-29 (later).

- **Where it lives.** `src/next/today/`: `todayFeed.ts` (the model), `useTodayFeed.ts` (the live sources), `TodayHome.tsx` (reads the feed once for the hub and the scene layer), `TodayHub.tsx` and `tabs/` (Today, News, Picture), `TodaySheet.tsx` (the phone's handle and sheet, #288), `hubTabs.ts` (the four tabs as a `StopDef`), `pickItem.ts`, `dockStore.ts` (now only `openingOver`), `todayLayer.ts` (the scene layer), `TodayScene.tsx` and `TodaySceneHost.tsx` (its React side, a lazy chunk). The renderer's seam is `OrreryRenderer.setSceneLayer` with the types in `src/components/orrery/three/sceneLayer.ts`.
- **A stop in shape, not in `STOPS`.** `TODAY_HUB` (`registry.ts`) has tabs that declare what they mount, so the coverage test reads them, but `matches` is never true: home is where it shows, not a place to fly to. The tab is the hub's own state, not in the address (`withDestination` ties `tab=` to a place).
- **When it shows.** `DestinationAddress` draws it while no object is chosen and the address names no place, so it is never beside a destination panel. At 900 px and wider it is down the left of the orrery's stage, under the corner block (the wordmark, the clock and the scale badge, #288) and clear of the "New here?" chip and the time bar; on a phone it was a block in the page's flow under the orrery (the dock element in `dockStore`, which the hub portaled into); since #288 it is a handle and a sheet (see "The chrome"). Neither it nor its scene layer is mounted until the opening sweep ends or is skipped (`dockStore.openingOver`, set by `NextHome`): the sweep runs over a clear stage, and the hub's feeds slowed it under load (e2e's Skip click lost the race with a sweep that finished on its own). Nor is it mounted without a 3D view (it would cover the "lost its graphics" notice's Restart button), and it is memoised, because the page re-renders it every frame while the clock moves.
- **The feed** (`buildFeed`, pure). Sources and what each contributes: quakes (the strongest of 24 hours; M6 and up is a hazard, from `severity.ts`), close approaches (the two nearest in the next week, from the page's `orrery-neo`; one without Horizons' samples goes to Near Earth's list, not to an object that cannot be flown to), re-entries (the week's count and the next, Space-Track.org), space weather (Kp and the wind), DONKI's strongest flare of M class or more in two days and the newest CME, EONET's two newest open events in three days, Sentry's top object (dropped when it is also a close approach: one story once), the newest fireball in a week, and two of the console voice's sentences (people in space with the next launch; the Moon with the week's asteroids), only from answered feeds. **Order:** most important first (hazard 85 to 95, what is coming up 50 to 70, a watch 55 to 60, the ambient lines 10 to 45), then newest, then id so it never flickers; at most eight. A followed place (`followStore`) ranks above every non-hazard item and never above a hazard (`FOLLOWED_FLOOR`). Each item names its place as a scene key and a tab id (`place=`, `tab=`); a test resolves every one through the registry. **Text is untrusted:** it is cleaned of control, format and separator characters, clipped, and rendered as text. **Times** are epoch milliseconds, CNEOS's zone-less stamps are read as UTC, and the tests run in two zones that are not UTC.
- **Expand (#309).** The hub has an Expand control beside its heading (`TodayHub`, local state like the tab): wider on a desktop (72% of the stage, to 1080 px), the sheet's full height on a phone, and News lists all eight articles the Function sends (`SpaceNewsPanel all`; collapsed it is the console's seven). Launches already lists every launch the Function carries (RocketLaunch.live `next/5`, so five). The Today list is the ranked top eight collapsed and every ranked item the feed keeps when Expanded (`buildFeed(input, Infinity)`; the handle's count and the scene layer stay on the eight). Escape collapses Expand first and the phone sheet stays up (the hub's listener is on `window`, so a layer above it takes the key first); focus goes to the heading, and back to the control. See ADR 0040's addendum for #309. (The earlier "no Expand" note here was true until #309.)
- **Scroll cue and the phone sheet (#353, #354).** A list longer than its panel fades the edge that has more beyond it: `useScrollFade` sets `data-fade` on the element that scrolls (from `fadeEdge`, as the tab row does) and a mask in `today.module.css` draws it, so it shows only where there is more and works over any background. On the raised phone sheet Expand is drawn in the handle's own row (the hub's heading is hidden, so a row of its own held only this control), and the handle's count is hidden while the sheet is up. The mask is on the panel, never on an element that contains Expand, or it would clip the control.
- **Picking.** `pickItem` writes the place and tab with `destinationHash` through `viewRoute` (a new history entry, so Back returns to home); the destination address hears it and flies there as it does for a typed link. The hub holds no handle on the renderer.
- **The scene layer.** `setSceneLayer(layer)` adds the layer's object to the scene and removes it when cleared; `frame(f)` runs on every drawn frame before the draw (`schedule()` stays the only place a frame is requested, #91) and says whether it is animating, which the renderer ORs into `animating` and the outer draw condition (still capped at `MIN_FRAME_MS`). `f` carries positions (`drawnPosition`), `unitsPerPx`, a body's drawn radius, `live` (the clock is playing at 1x within seconds of the wall clock and the sweep is not running), `animate` (reduced motion off and the tab visible) and `report`, which writes `data-orrery-news` and `data-orrery-dsn` on the canvas. It is on the renderer only while the hub shows, so a stop's own view is not ringed; disposing it frees its geometry and materials.
- **The news pulse** is the only looping motion on the site: one thin ring in ink (not cyan, not hazard red), 3.2 s a cycle, never brighter than half strength, on each object with news (at most five). In reduced motion, in a hidden tab, over the opening sweep or on a scrubbed date (`animate` or `live` false) there is no ring and the layer answers "not animating", so it cannot keep the loop alive; the layer registers a `visibilitychange` that calls `invalidate()`, so the loop wakes when the tab is shown. Its keys are the feed's items with `pulse` set (a quake of M4.5 or more in the last six hours, a flare of M class or more in the last twelve, a storm of Kp 5 or more, a pass within a day and a half that the orrery can fly to), never a satellite.
- **The DSN lines** come from the existing `useDsn` hook (NASA's DSN Now, polled every 15 s): `dsnContactsById` gives the NAIF ids and the layer draws one still cyan line (`ISS_HEX`, the palette's spacecraft colour) from Earth to each craft the orrery draws, in one `LineSegments` buffer updated in place. They draw only at the present (a line is a fact about now), stay in reduced motion (they are still), and never animate. React hands the layer a list of keys when the contact changes; positions are read in the layer each frame, so there is no per-frame React state.
- **Chunking.** The hub's feed hooks are all in the first load (the ticker, the console voice and the orrery's DSN highlight read them), and `NewsTab` and `PictureTab` take `SpaceNewsPanel` and `ApodCard` from `OrbitConsoleRest`'s and `SkyConsoleRest`'s own re-exports, as the Launches tab does. The NOAA alerts feed (`useSwpcAlerts`) is not in the feed: importing it split it into a chunk the classic `/sun/` fetched.
- **Tests:** `today-feed` (every source, order, de-duplication, the age cut-off, the follow boost, place and tab resolution through the registry, untrusted text, two zones), `today-scene-layer`, `today-hub` (the list, text only, the pick and the address), `destination-registry` and the coverage test (PENDING is empty, and says so), `tests/e2e/today-hub.spec.ts` (1440 in Auckland, 390, the pulse, reduced motion, a hidden tab, the lines, and the classic pages).

## The chrome (#288)

Built behind `?next=1`, the site since the flip (#292). The stage fills the viewport, and the classic page's frame is gone round it. Before the flip the classic `/`, `/orrery/`, `/sun/`, `/sky/` and `/orbit/` were unchanged and an e2e checked they fetched none of the new files; they are gone, and every path is this page.

- **Where it lives.** `src/next/chrome/`: `Chrome.tsx` (the corners), `Following.tsx`, `clockLine.ts`, `stopHealth.ts` and `stopId.ts` (the per-stop LIVE lists and the stop for an object), `aboutSources.ts`, `AboutPanel.tsx` (lazy), `AboutHost.tsx` and `aboutStore.ts`, `Credits.tsx` (the footer), `useDismiss.ts`, `followLabel.ts`, and the two stylesheets. `NextHome.module.css` holds the rules that take the classic frame away.
- **The seam in the orrery page.** `DestinationSlot` has a third member, `Chrome`, drawn inside the stage when the page has a `destination` (the classic page draws its Controls and Guide buttons where it always did). The page hands it pieces as elements, so their code stays in the orrery's chunk: the Find box (`SearchBox`), the Controls and Guide buttons, the catalog items (Following's names), the simulated moment and whether it is the real one (`useOrreryClock`), and the chosen key. The preview's chunk never imports the search box, the clock store or the catalog by value (a second importer would split them onto a file the classic `/orrery/` also fetches, #284). `ControlRail` takes `corner` to leave out Find and Learn; `OrreryGuide` takes `corner` to swap one paragraph (`CORNER_SECTIONS`); the page adds `data-orrery-badge` and `data-orrery-notices` to its badge and notices, only with a destination.
- **The frame, by attribute.** The page's class names are hashed, and a CSS module hashes an `#id` too, so `NextHome.module.css` keys off attributes: `[data-orrery-page]`, its first child (the voice line and source line, hidden), its `section` (the stage), `[id='orrery-controls']`, `[aria-label='Simulation time']`, `[role='note']`, `[data-guide-drawer]`, `[data-guide-bar]`, `[data-orrery-badge]` and `[data-orrery-notices]`, each under `.home`. `--stage-h` is the viewport less the footer's strip (30 px) on a wide screen, and the whole viewport on a phone.
- **The corners.** Top left: the wordmark (a paragraph, not an h1), then the LIVE box and the clock (`describeClock`: "Real time" or "Simulated", the date, the time in UTC, Archivo with tabular figures). Top right: Find, Following, Controls, Guide, About. On a phone the pieces are a grid of three rows (the wrappers are `display: contents`) and 44 px targets. Each block is a label obstacle (`data-label-obstacle`), so labels keep out of it.
- **Controls.** The existing rail, as a panel over the left of the stage on a wide screen (the Today hub's column, so it covers the hub exactly while open) and the page's own bottom sheet on a phone. Opening it moves focus into it (it comes before the stage in the page, so Tab from the button would miss it); Escape closes it and returns focus to the button, and takes the key. Choosing a preset closes it, as the phone's sheet always did. The rail, the time bar, the guide and the "New here?" note wear look A by re-pointing the tokens they draw with (the guide's drawer and collapsed bar also start under the corner block, and in a lesson the destination panel opens below the bar; the guide's italic serif titles are the classic face still).
- **Pause motion (#294).** `MotionToggle.tsx`, beside the wordmark on a wide screen (it adds no height, so the Today hub stays put), an icon in the clock's row on a phone, and floating under About while a sheet is up (the arrival drift runs then, and the block keeps one row). `aria-pressed`, constant name; see "Pause and resume" above.
- **Following.** `followStore` holds scene keys; the list names them from the page's catalog (`followLabel`: a planet, a craft, a satellite as "Satellite 25544", a close approach as "Asteroid …", a comet or dwarf planet as "Small body …"). Picking writes the place through `pickItem` and the address flies there, so Back works and the pick is a link. Each row has a star that stops following.
- **LIVE, per stop.** `STOP_HEADLINES` lists the feeds each stop always asks for, on every tab; `deriveStopStatus` is SYNCING until all have reported, LIVE when all pass their contracts, DEGRADED otherwise. See ADR 0018's addendum. The box is feed health only; the clock's word is a separate signal.
- **About.** `aboutEntries` lists every provider once with the feeds it supplies. `FEED_PROVIDER` is a `Record` over `SourceName`, so a new feed fails the typecheck until it has a provider, and `tests/unit/about-sources.test.ts` fails if a feed or an orrery Data source has no entry or a required credit drifts (Space-Track.org's, RocketLaunch.Live's, OpenAQ's and adsb.lol's are pinned to the surfaces that show them). Providers no feed stands for (SDO and SOHO imagery, GIBS, the map tiles, the DSN, ESA's risk list) are listed too. The Escape key closes it, takes the key, and focus returns to the opener.
- **The footer.** `Credits.tsx`: the preview badge with "Leave preview", and the classic footer's words and links (pinned to `Footer.tsx` by a test), with a Sources link to About.
- **The phone.** The stage is the whole screen. The destination sheet can rise over most of it, and Expand takes all of it: the sheet is `inset: 0` and the corner block is hidden while expanded (the build spec's "Expand fills the screen"). With a sheet up the page counts the corner block in the camera's top inset, so the body is framed between the block and the sheet. **The Today hub is a handle and a sheet** (`TodaySheet`): a "Today" button at the foot of the stage, above the time bar (measured from it with a `ResizeObserver`, since the bar is two rows at 390 and taller on the narrowest phones; the first-visit note is set above it through `--today-handle-top`). A tap, Enter or Space, or a drag up of 24 px raises the hub as a sheet from the foot up to under the corner block; a tap on the handle, a drag down or Escape (taken, so the orrery's own Esc does not also act) lowers it. Focus goes to the hub's heading on a rise and to the handle on a lower; the hub's tabs are its own, with a roving tabindex. The hub is drawn only while raised. The only motion is the 200 ms rise (`today-rise`, once), cut by reduced motion. Wide screens are unchanged.
- **Layers.** About is the top layer while it is open: its Escape runs in the capture phase and stops the key, so one Escape closes About alone and focus goes back to what opened it, and its Tab trap wraps from anywhere, including from the body after a click on its text.
- **Imagery credits.** The Inspector card carries them (`ImageryFacts`), and every stop's Now tab shows that card, so each planet's and the Sun's credit is on screen at its stop; `tests/e2e/stop-imagery.spec.ts` opens each body's Now tab and checks its credit (and link). The Moon and the other bodies have no entry in the imagery table, as on the classic page.
- **Expand refits the stop (#301).** `OrreryRenderer.stopDistance` fits a px arrival to the free stage (`stopFitPx` in `three/arrival.ts`: the disc may fill 90 percent of the free width or height, never grows, and is left alone when under 120 px of stage is left); `setViewInset` calls `refitStop` when the inset changes, which moves the camera in or out along its own line to the distance the free stage allows (a cut under reduced motion, else the 0.9 s blend, never a new landing: `data-orrery-landed` and the panel stay). It runs only in the ship style (the preview), only for a stop (`this.stop`: Earth, the Sun, Mars), and not after the visitor has dragged or zoomed (`stop.fits`) nor during a flight. A change that comes during a flight is not lost: `stop.distance` is the distance last asked for, `refitStop` compares the wanted distance with it (not with the camera's), and the frame loop calls it again where each flight lands (so Expand then Collapse inside the 0.9 s blend ends at the arrival size). `resize()` calls it too, so a window that shrinks or turns refits (at the arrival's px radius, which is what a stop arrives by). At 1440 an Expanded Earth arrives about 175 px in radius instead of 200, and Collapse brings 200 back; on a phone Expand covers the whole screen, so nothing is refit. Gas giants arrive about 54 px in radius and already fit. `tests/e2e/preview-expand-refit-301.spec.ts`, `tests/unit/orrery-stop-fit.test.ts`.
- **Not done.** The stage's labels, notices and scale badge keep the classic faces.
- **Bundle (gzip of each file in `dist/assets`, against `5ef0d08` built from `git archive`).** Entry (`index`, `vendor`, runtime; JS) 154,912 to 154,923 (+11), with CSS 166,350 to 166,361. `index.js` is 158,169 bytes raw in both builds and the export clause names 139 bindings in both, so the entry's code is unchanged and the +11 is hashed file names. New lazy chunk: `AboutPanel` 4,127 JS and 748 CSS (opened from About or the footer; its one import from the entry is `SOURCES`, already exported). `NextHome` 14,770 to 17,186 (+2,416) and its CSS 3,754 to 5,652 (+1,898): the corners, Following, the footer, the stop lists, the phone's Today handle and sheet, and the frame's rules. Files the classic `/orrery/` fetches: `OrreryPage` 39,964 to 40,315 (+351: the slot, the focus effect, the top inset, the corner attributes; budget 45.0 kB, not raised) and `OrreryGuide` 12,643 to 12,780 (+137: `CORNER_SECTIONS`; budget 14.0 kB, not raised); the classic page does not use that code, so this is a cost, not a change. `OrreryRenderer` is unchanged (44,525; budget 45.0 kB). Every other chunk moved by seven bytes or fewer (hashed names). `ls dist/assets` against the base: no file is new but `AboutPanel`'s two, and e2e checks the five classic paths fetch neither it nor `NextHome`.
- **Tests:** `stop-health`, `stop-headlines-tabs`, `about-sources`, `about-panel` (Escape layering, the focus trap), `today-sheet`, `co2-panel-text`, `chrome-clock`, `chrome-following`, `chrome-credits`, `chrome-live`, the corner cases in `orrery-control-rail` and `orrery-guide-sections`; `tests/e2e/chrome.spec.ts` (1440, 390 and the classic page), `tests/e2e/stop-headlines.spec.ts` (every stop at every tab), `tests/e2e/stop-imagery.spec.ts` (each body's credit on its Now tab), and the classic-pages check in `today-hub.spec.ts` with the new chunk names.
