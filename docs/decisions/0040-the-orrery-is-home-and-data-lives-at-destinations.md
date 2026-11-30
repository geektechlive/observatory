# 0040. The orrery is the home page, and the data lives at destinations inside it

Status: Accepted · Date: 2026-11-27 (direction agreed 2026-11-24 to 2026-11-26)

## Context

- The site is five tab pages: the Earth, Sun, Sky and Orbit consoles, plus the orrery. They wear the ROCI v2 "Instrument" look (ADR 0005).
- The owner asked for a full redesign (#274). His reasons: the look is dated and generic, things are hard to find, and the views don't match each other.
- He rejected a first round of three directions as flat and boring.
- The second round ran in this order:
  1. a moodboard of space and science sites;
  2. questions about what the site is for;
  3. static mockups in two looks;
  4. motion tests recorded in the real orrery renderer;
  5. one combined journey.
- **His answers along the way:**
  - The data is why the site exists. The wow should come from showing that data, with the orrery as the vehicle.
  - A first visit should impress before a word is read.
  - People come back to check on things they follow and to see what changed.
  - The tabs should go. You fly to an object and its data opens beside it.
  - There should be one look throughout.
  - He liked dense, practical sites people use, more than showcase sites.
- **What the motion tests measured.** Prototype, phone size, CPU slowed 4x, on a desktop GPU:
  - **Frame rate:** 59 to 60 fps through the whole journey.
  - **Slow 4G:** a static poster painted at 0.75 s. The orrery's first frame came at 5.6 s, close to production's 5.5 s for `/orrery/` today.
  - **Bundle:** the A1 lines cost about 5 kB gzip in the orrery's lazy chunks, and the first load about 25 bytes. Separately, the preview switch itself adds 363 bytes gzip to the first load (measured 2026-11-27: 165,339 to 165,702 bytes of first-load JS and CSS); that goes away at the flip, when the switch is removed.
  - Details and stills: [the build spec](../design-history/orrery-home-2026-11/README.md).

## Decision

The owner approved the combined journey (2026-11-26) and the build plan (2026-11-27).

**The orrery is the vehicle and the data is the destination.**

- **Home (`/`) is the live orrery.** Every visit opens with the same Voyager sweep from 1977 to now (about 14 s), with a visible Skip. A light static poster covers the load before it.
- **Home stays live.** It drifts slowly at real time and shows LIVE. The clock never runs fast at rest.
- **Picking anything is a ship flight.** The camera turns, flies straight in, and eases into a slow orbit. The object stays on screen, smaller and to one side, and its data opens beside it in tabs.
- **Every tab has an Expand view** with the full tables, filters and the MapLibre map, so **no data is lost**. A coverage test enforces this.
- **Stops:**
  - a home Today hub, with Today, Launches, News and Picture of the day;
  - Earth;
  - Earth orbit;
  - Sun;
  - Moon;
  - Mars;
  - Near Earth;
  - Beyond;
  - a card of live numbers for every other body or craft.
- **The ticker folds into Today** and into one gentle pulse on objects with news. That pulse is the only looping motion.
- **Followed objects** are kept in the browser (localStorage).
- **Old view links** (`/sun/`, `/sky/`, `/orbit/`, `/orrery/…`) keep working and arrive at their stop.

**There is one dark look,** look A: black, hairline rules, Big Shoulders for headlines and numbers, Archivo for body text.

**Orbit lines are style A1,** a subtle neon tube: a bright core and a soft glow, fading along the orbit behind the body. No line has any looping motion. The selected line brightens once and holds.

**Unchanged from ADR 0005:**

- cyan means spacecraft and telemetry only;
- red means hazard only;
- glyph shape is required where colour alone would carry meaning;
- nothing is under 11 px;
- reduced motion stops every motion.

**The build lands on main behind a preview switch.** `?next=1` turns it on and remembers it in the browser, and `?next=0` turns it off (`src/lib/previewFlag.ts`, #276). A default visitor sees today's site until the flip (#292). The orrery stays lazy behind a small entry: check-bundle's `entry-has-no-orrery` rule stands.

**This ADR supersedes:**

- ADR 0005 (the Instrument look) for the new site;
- ADR 0008 (the orrery as a separate page).

**It amends** ADRs 0014, 0017, 0018, 0021, 0033, 0036, 0038 and 0039. Each carries a dated addendum.

## Consequences

- **The whole site is one place.** A visitor finds things by flying to them rather than by learning five pages. The data each page held moves to a tab and an Expand view, not away.
- **Cost:** about 46 hours of agent time across 17 units (#276 to #292), plus the owner's reviews at the spec, the Earth-renderer spike (#282), the preview and the flip.
- **What it rules out:**
  - The five-tab layout and the fixed bottom dial on phones.
  - ROCI's copper hull, rivets, scanlines, Special Elite and the one-Fraunces-line rule.
  - Removing data to simplify a page. The coverage test forbids it.
- **The orrery becomes the first thing every visitor loads.** Phone performance at `/` has to be re-measured (#290). ADR 0017's Earth first-load figure no longer describes the home page after the flip.
- **Open:** which renderer draws Earth when you arrive there. It is either the existing globe on a second WebGL context or markers on the orrery's own Earth. Spike #282 decides, with an addendum here.
- **Revisit:** if real-visitor data after the flip shows phones failing to reach a usable orrery at `/`, or the owner finds the destinations harder to use than the old pages.

## Evidence

- #274: the brief, the direction comments, and the build plan with links to #276 to #292.
- [docs/design-history/orrery-home-2026-11/README.md](../design-history/orrery-home-2026-11/README.md): the build spec, the data map and the stills.
- `src/lib/previewFlag.ts`, `src/next/NextHome.tsx`, `tests/unit/preview-flag.test.ts` and `tests/e2e/preview-flag.spec.ts`: the preview switch.
- ADR 0005, ADR 0008, and the addenda added to ADRs 0014, 0017, 0018, 0021, 0033, 0036, 0038 and 0039 in the same change.

## Addendum 2026-11-28: fonts for numbers (owner decision)

Big Shoulders has no `tnum` feature (proportional digits, checked with fontTools 2026-11-27). The line "Big Shoulders for headlines and numbers" above now reads: Big Shoulders for headlines, names and numbers that stay put; numbers that change live and table columns use Archivo with `font-variant-numeric: tabular-nums`. Approved by the owner 2026-11-28. The build spec's type section records it.

## Addendum 2026-11-28: the opening, and where the poster is drawn (#280)

The opening (a poster, then the Voyager 1977-to-now sweep) landed behind `?next=1`. Two decisions worth keeping here:

- **The poster is drawn by `NextHome` for now, not by the shell.** The shell is shared with default visitors, the CSP forbids inline script, so the shell cannot read the flag, and anything it did to show or hide a poster would reach default visitors or grow the entry. Cost: the poster appears after the entry and the preview chunk load, not before any script runs. The shell version, for the flip, is planned in the spec README ("The opening as built"). The default first load is unchanged (entry gzip 165,704 to 165,701 bytes, the lazy chunks' hashed names).
- **The sweep plays on every visit, with a visible Skip button for everyone** (owner, 2026-11-27, superseding the issue's repeat-visit shortcut). It runs on a clock handed to the renderer for its duration, not on a loop of its own, so `schedule()` stays the only frame request (#91).

## Addendum 2026-11-28: the destination panel, its address and the coverage test (#281)

The destination panel landed behind `?next=1`: today's Inspector grown into a title, a Follow star, a row of tabs and Expand. Three decisions worth keeping here:

- **The panel is a frame round the Inspector's facts, not a second Inspector.** `Inspector` takes an optional `frame`; the default is today's drawer, so the classic DOM is the same and the facts stay one component. The preview passes its own frame and an address component through one prop on the page (`destination`, `src/components/orrery/destinationSlot.ts`). The panel's code lives in `src/next/destination/`; the orrery's chunks hold only the hook (the `frame` prop, a `destination` prop, the classic frame and a few lines in the page), and the entry's gzip total is unchanged. The frame gets the drawer's class names as props: importing the page's stylesheet from `src/next/` split it into a chunk that the classic `/orrery/` would also have fetched.
- **Stop and tab are two more keys in the home hash** (`#place=earth&tab=now`, ADR 0036's "a view's own state is the hash"). The codec is in `src/next/destination/address.ts`; the address is read, written and watched only through `viewRoute.ts` (`readLocation`, `navigate`, `subscribeLocation`, and `urlWithHash`, which keeps the path and `?next=1`). A place the catalog lacks is resolved by the same step an orrery link uses (`linkFocus.ts`), factored out of `useOrreryLink`. A visitor's pick or tab is a history entry (Back undoes it). An orrery link's `focus=` is read as the place when there is no `place`, and dropped when the place is written, because the preview does not keep it up to date. An address that names a place skips the opening.
- **"No data is lost" is enforced by a declaration and a test.** Each tab in the registry declares the `SourceName`s and panel files it mounts. `tests/unit/destination-coverage.test.ts` fails if a source or a panel component (found by reading `src/components`) is mounted by no stop and is not in a `PENDING` map naming the issue (#283 to #287) that will mount it, or is both. The declaration is not proof the tab renders the panel; the unit that mounts one moves it from `PENDING` to its tab in the same commit. `PENDING` must be empty before the flip (#292).

## Addendum 2026-11-28: which renderer draws Earth at arrival (#282), proposed, pending owner review

**Status: proposed, pending owner review. Not decided.** Until the owner decides, the "Open" item above stands and #283 does not start. The spike's evidence, method and every claim's status (verified or not) are in [spike-earth-renderer.md](../design-history/orrery-home-2026-11/spike-earth-renderer.md).

**Proposed decision: option B.** The Earth stop draws its quake, fire, ISS and satellite markers on the orrery's own Earth, in the orrery's one WebGL context, with the globe's own `GlobeLayerObjects` building the markers. There is no hand-over to `GlobeRenderer` and no second context for Earth.

**Why (measured 2026-11-28 on one Apple-silicon Mac with Metal, Chromium; prototypes of both options behind `?next=1`):**

- **Memory and the arrival hitch.** The globe on a second context held 28 MB more in the GPU process at 390 (low tier), 29 MB more at 1440 on the low tier and 87 MB more at 1440 on the high tier (4096 textures and bloom); the markers on the orrery's Earth held 1 to 2 MB more. The globe's worst frame at arrival was 167 ms at 1440 on the high tier (67 ms forced to the low tier, which phones get, against B's 50 ms) and 150 ms at 390 with a 4x CPU slowdown (300 ms at 8x), against 17, 50 and 117 ms with no markers and 50, 83 and 150 ms for the markers on the orrery's Earth.
- **Frame rate does not decide it.** Both held 60 fps settled at 1440 and at 390 with 4x and 8x slowdowns. This machine's GPU is faster than a phone's; a real iPhone is not measured.
- **The hand-over is clean but is a second picture.** The globe lined up with the orrery's Earth in position, size and facing, with no flash or scale jump, but it needed an orientation API the globe lacks, its copper look replaced the orrery's blue Earth over a 600 ms dissolve, and the orrery's 5,745 satellite points disappeared wherever they were in front of the disc.
- **Code.** The globe keeps `src/components/globe/` (3,702 lines) for good. With B, the classic globe, its host, the SVG fallback and the bezel can go at the flip; `layers.ts` and `shaders.ts` stay. The Earth stop never needs the SVG fallback, because the orrery itself needs WebGL.
- **Contexts.** A needs 2 contexts at the Earth stop, 3 with Expand's MapLibre map; B needs 1 and 2. Both are far under the per-page limits in the sources read (Chromium 16 on desktop and 8 on Android, WebKit 16); the risk is eviction under memory pressure on iOS, which the sources do not describe and which is not tested.

**What B costs (accepted if this is decided):**

- no bloom glow at Earth (the orrery has no bloom pass);
- no night-side city lights or terminator look until the night map is added to the orrery's Earth skin (a separate, later choice);
- the focusable-marker overlay and picking are rebuilt on the orrery's projection;
- the globe's event, fireball, launch, GDACS, DSN and aurora layers were not turned on in the prototype and need checking.

**Alternative considered: A, the hand-over,** which keeps every globe feature and costs the memory, the hitch and a permanent second renderer above. It is the right choice only if the owner wants the Earth stop to look exactly like today's globe, with bloom and night lights.

**If accepted:** #283 builds the markers in a lazy chunk imported at the flight to Earth; the orrery's `OrreryRenderer` chunk budget is raised in that change (`check:bundle` on the prototype build showed 44.1 of 44.0 kB, from the prototype hooks); `GlobeHost` and its renderer stay until the flip (#292), then go; ADR 0021 gets its promised matching addendum; the real-phone check in #290 measures the Earth stop first.

**Revisit if** a real iPhone shows the Earth stop's orrery frames too slow with the markers on, or the owner decides bloom and the night map are part of the Earth stop.

## Addendum 2026-11-28 (later): option B decided, with the night map coming back

**Decided by the owner: option B,** as proposed above. The condition: the night side (city lights and the terminator) is removed only for a short time, not dropped. It returns on the orrery's Earth in #296, and #296 must land before the flip (#292), so default visitors, who keep the classic globe until then, never lose it. The "Open" item above is closed, and #283 builds the Earth stop on B. Bloom at Earth is not part of the condition.

## Addendum 2026-11-28 (later still): the Earth stop as built (#283)

The Earth stop landed behind `?next=1` on option B. Decisions the build made, for the owner to overrule:

- **The seam in the orrery is two preview-only methods and one accessor.** `OrreryRenderer.setEarthHook` (a callback once per drawn frame, with Earth's skin, the camera, a pixel scale and the canvas size) and `setEarthArrivalPx`, plus `BodySkins.earthSkin()`. Not the spike's `spikeProbe` and public mutable fields, and no `requestAnimationFrame` polling for the skin: the hook runs inside the renderer's own frame, so `schedule()` stays the only place a frame is requested (#91). `OrreryRenderer` grew 43,883 to 44,085 bytes gzip; its budget in `check-bundle` is 44.5 kB (ADR 0007's rule for a lazy chunk).
- **Earth arrives at the stop's size, not the Earth-Moon framing:** about 200 px radius at 1440 and 67 px on a phone, from the spec's stills. `#place=earth` alone arrives at about 35 px, too small to read a marker. The classic page keeps its framing (the option defaults to off and the preview resets it when it goes).
- **The markers' code comes from the globe's own chunk.** `EarthMarkers` re-uses `GlobeLayerObjects` through `GlobeRenderer`, which re-exports it, so the classic Earth console fetches no extra file (the spike's separate `layers.js` was +4.3 kB and one request for default visitors).
- **`GlobeHost` is not mounted by any stop,** because option B draws no globe. It moves from `PENDING_PANELS` to the exempt list with that reason, and goes at the flip with the classic globe (#292). Its layers are drawn by the markers (quakes, fires, the ISS, satellites, events, GDACS alerts, the aurora and its reach) and by Expand's map. **Not drawn on Earth yet:** fireballs, launch pads and DSN stations (not asked for in #283), bloom (not part of option B) and the night side (#296).
- **A seventh tab, "Now", last.** It is the Inspector's card for the planet (distance, period, imagery), which would otherwise be lost when Earth got its own stop; its id stays `now`, so a `tab=now` link still lands on it. The issue listed six.
- **The sky view's address in the home hash is `sky` and `skyat`,** because `t` is the orrery's clock there. The tab hands the sky panels an address through `SkyAddressContext`; the Sky console's default is unchanged. `withDestination` drops the two keys unless the address is `place=earth&tab=tonight`. ADR 0033's rule holds: the address is the state, the panels only read it, Back and Forward move between views. The orrery inspector's "Sky view" button still goes to `/sky/` (loaded in full as the classic site until the router, #289).
- **Console panels that are in the first load are composed, not edited.** The plan was an opt-in prop on `SeismicPanel`, `NwsAlertsPanel`, `SunMoonPanel` and `GlassPanel`; a first build with those edits came out 519 bytes gzip larger in the first load (not isolated: it also kept an export the entry does not use). They are wrapped (`Plate`) and the tabs add supplements beside them instead. The first load still rose, by 80 bytes gzip (165,722 to 165,802), all in `index.js` (50,014 to 50,094): the entry's trailing `export{}` clause names 16 more bindings (105 to 121), the entry modules the new lazy chunks use. The entry's code was unchanged when measured at +69 (a normalized diff showed five lines of renamed identifiers); the last 11 bytes after the review fixes were not traced. **This is a rise the owner's rule says to flag, and it blocks landing until the owner decides.**
- **Expand's map keeps its own layer switches** (`WorldMap` takes an optional `layers` prop), so a visitor's choices in the preview never rewrite what the classic console saved. The map keeps the classic warm grade.

## Addendum 2026-11-29: the Earth orbit stop as built (#284)

Decisions the build made, for the owner to overrule:

- **Every satellite is in the Earth orbit stop, and `earth-orbit` or `iss` in an address is the ISS.** The orrery's Earth orbit is a camera preset, not an object, so the stop has to be claimed by scene keys. Claiming only the ISS would drop the browser and the box score as soon as a visitor chose another satellite from the browser. The cost: a Starlink opens a stop whose Now tab is only its card.
- **The tab is called "Altitude", not "ISS altitude",** because the history holds Hubble and Tiangong as well and the tab offers all three. The issue's name for it is easy to restore.
- **The element-set history is a source in `health.ts`** (`spacetrack-history`), which costs the first load 87 bytes gzip. The issue allowed leaving it out; it is in so the history has a content contract and a health probe like every other feed (ADR 0004). The altitude tab's imports of the entry's `useIssTle` and `fetchSatellites` add about 8 more (not traced by experiment). Entry total +98 against `76f29ff` (165,802 to 165,900; flagged, not stopped for).
- **The altitude chart's newest point is the live element set, not the history's last.** The history holds completed months only (`historyPlan` asks months before the current one), so it ends weeks behind (29 Oct on 29 Nov). The tab appends the element set the site already fetches (the ISS's from `/api/iss-tle`, Hubble's and Tiangong's from `/api/satellites`), worked out with the same formula, and joins it to the line across the unfinished month (a hole of 3 weeks or more inside the history still breaks the line). The lead says "now" only for that live point, and otherwise gives the set's date. The figures are worded "about" and "approximate": a mean altitude from the mean motion is a few km from what a full orbit model gives. A satellite the history does not cover (anything but the ISS, Hubble and Tiangong) shows the ISS chart with the note "Charted for the ISS, Hubble and Tiangong."
- **`IssPlate` was edited** (the Globe/Map toggle is optional), against the habit of composing first-load panels untouched: +3 bytes. The alternative was hiding the toggle with a CSS selector on another file's class names.
- **The preview's code does not import `satView` or the browser itself.** Both split shared chunks onto the classic `/orrery/`. The page hands the lazy browser over.

## Addendum 2026-11-29: the Sun stop as built (#285)

Decisions the build made, for the owner to overrule:

- **Now is the Sun's first tab, with the Inspector's card last in it.** Earth puts Now last, because its six tabs are the reason to go there. The Sun's disc is the thing to look at, and the issue lists it first. The Sun's own registry row passes the shared Now tab in for its sources and draws its own content, so the Inspector's card is still there.
- **The current flux is the new lead.** `xray.currentFlux` was fetched and never shown. Now opens with the flare class and the flux in W/m² (Archivo, tabular figures), from the feed the stage and the activity panel already read. The flux is written "3.2 × 10⁻⁷" with a real superscript, the unit "W/m²" beside it in lower case (in the label it was upper-cased to "W/M²", mega), and a spoken name, "3.2 times ten to the minus 7 watts per square metre".
- **Each Rest panel takes one optional prop, defaulting to the console's render.** `SwpcAlertsPanel all` lists every alert the Function carries (it cuts at 10, `functions/api/swpc-alerts.ts`, so Expand shows 10, not "all of NOAA's"; the Function also cuts each summary at 120 characters); `SpaceWeatherStrip all` lists every DONKI event, not the four newest; `SolarRegionsPanel extended` adds spot class and the C, X and proton odds to each region (in the tab itself, as the issue asks, not only in Expand). The classic Sun view is unchanged, and e2e checks it still shows six alerts, four events and no extra region columns. These panels are in a lazy chunk, so editing them did not break the compose-don't-edit habit for first-load panels (`SunStage`, `SolarActivityPanel`, `SolarWindPanel`, `GeomagPanel` are composed untouched).
- **Kp is one table, shared with Earth.** The Wind tab's panel already draws Kp (and the shared `KpSparkline`). Expand adds the recent readings, which the Earth stop's Aurora tab already had inside `AuroraDetail`; that table moved to `src/next/shared/RecentKp.tsx` and both tabs use it. `GeomagKpPanel` is not mounted again: it would fetch the aurora feed for a number this tab already shows. The table lists every reading the Function sends (it keeps the last eight, `functions/api/solar-wind.ts:32`; the table's own cut of 12 could never apply and was dropped). It reads NOAA's Kp times, which name no zone, as UTC: `Date.parse` alone read them as local time, so a browser at UTC-6 showed 18:00 as 00:00 the next day. That was true of the Earth stop's table too (#283), fixed by the shared component.
- **The regions table scrolls sideways in its own focusable box** (ten columns do not fit a 330 px drawer or a phone), rather than hiding the new columns. The box is inside the panel and only when `extended`, so the odds above it and the SWPC credit below stay in view. A first try wrapped the whole panel, which pushed the odds values and half of the credit off the drawer; the real-GPU frames caught it. The new columns write a missing value with an en dash, as the activity panel does; the console's M odds column keeps its em dash.
- **Imagery's Expand is the wider drawer, and the image with it.** No panel was edited for it; the three views stay buttons on one image, as in the console. The chosen view is drawn in ink, not the console's cyan (cyan is for spacecraft and telemetry; a choice of image is neither): an override in `sun.module.css`, the classic file untouched.
- **Entry gzip +19 bytes** (166,258 to 166,277), all in `index.js` (50,531 to 50,550). No entry module was edited: its export clause names five more bindings (125 to 130; which five was not listed) and the rest is renamed identifiers. Flagged, as in #283 and #284, not stopped for.
- **The Sun arrives by a flight in, framed like Earth.** Picking the Sun used to keep the inner-planets view (the generic 30-radii framing). The renderer has a second small preview-only seam beside Earth's, `setSunArrivalPx`, and `EarthStopHost` sets both to the same size (200 px radius at 1440, 67 px on a phone). The distance is `radius × sqrt(1 + k²)` with `k = (height / 2) / (tan(fov / 2) × px)`, the formula Earth's frame uses (now one `arrivalFactor`). Reduced motion cuts to the same framing (`focusOn`'s `instant` default). The Sun's disc is visible whole in the stage beside the panel at both sizes (seen with the live SUVI image; its soft corona runs past the stage's left edge at 1440). Expanded, the refit keeps the same size, so the disc is cut by the wider panel (about 290 px of stage at 1440) and by the lifted sheet on a phone, as Earth's is; the classic `/orrery/` is unchanged because the size is 0 until the preview sets it. `OrreryRenderer` 44,084 to 44,131 gzip, under the 44,500 budget.
- **Found, not changed:** the stage's image alt reads "Sun at 0171" (the key, not "171 Å"). It is in `SunStage`, a first-load panel, and the classic view has it too (filed as #299).

## Addendum 2026-11-29: the Moon, Mars, Near Earth and Beyond stops, and the card for every other object (#286)

Decisions the build made, for the owner to overrule:

- **One arrival setting per object replaces the Earth and Sun seams.** `OrreryRenderer.setEarthArrivalPx` and `setSunArrivalPx` are gone; `setArrival(key, arrival)`, `clearArrivals()` and `hasArrival(key)` take their place. An arrival is a number (the body's radius on screen in px, worked out with the same `arrivalFactor` as before) or a frame (`FocusPreset`). The table is `src/next/destination/arrivals.ts`, set by `useArrivals` while the preview is up and cleared when it goes, so the classic orrery has none. Earth, the Sun and Mars arrive at 200 px (1440) and 67 px (phone); the tests for Earth and the Sun keep their numbers.
- **The Moon and Beyond arrive at a frame, not at an object, and Near Earth needs no entry.** The Moon at its true distance is a speck, so a pick of the Moon takes the Earth-Moon frame (`applyPreset('earth')`), where it shows beside Earth, L1 and the close approaches. The heliopause is a ring the orrery draws, not a thing to fly to, so a pick of Voyager 1, Voyager 2 or New Horizons takes the heliosphere frame (200 au), where the ring and the craft are. L1, an L1 craft and a close approach already open the Earth-Moon frame and aim into it (`focusNear`). The cost of a frame arrival on a craft: it replaces the craft fly-in of ADRs 0037 and 0038 for those three, and the camera does not follow the craft (the preset's own refit keeps the frame). A frame is checked before the "nowhere to fly" test in `focusOn`, because the Moon is a moon, not a craft, and has no position of its own; and `OrreryPage.select` keeps the Moon's own key when it has an arrival (it redirected a moon to its planet, which for Earth's Moon sent the camera to Earth's disc).
- **The stops claim scene keys, and the frame stops have address words.** The Moon is `naif:301`, Mars `Mars`, Near Earth is `L1`, the L1 craft, `sb:` (a close approach, not `sbc:`) and `scout:`, Beyond is the three deep-space craft. `#place=moon`, `near-earth`, `beyond` and `heliopause` read as the key of their stop and the address is rewritten to it, written with `&tab=now` (as `earth-orbit` is the ISS, #284). The keys are written out in `src/next/destination/placeKeys.ts` and pinned to the craft table by a test; importing the craft table would split it onto the classic page (#284). Any other body or craft (a planet, a dwarf planet, a comet, a mission craft, a JPL lookup) falls to the card of live numbers with Follow; a test names `Jupiter`, `Pluto`, a comet and a lookup, and e2e checks Follow survives a reload.
- **The Moon's next phases are worked out, not fetched.** USNO's one-day service names one `closestphase`, and it was not answering when this was built (`/api/sun-moon` on production answered "Upstream unavailable" on 2026-11-29). `src/lib/moonPhases.ts` is Meeus, Astronomical Algorithms chapter 49, with the principal terms. Meeus's worked example (the new moon of 1977 Feb 18) comes out 61 s off, and twelve phases of 2026 checked against NASA GSFC's table (Espenak, "Phases of the Moon: 2026 to 2030", UT to the minute) all fall within two minutes, so a time is good to a minute or two and is shown to the minute. The Now tab says when USNO is silent and still names the next phase. Rise and set are for the visitor's place if shared, else Greenwich, in the browser's own clock, and the tab says which.
- **Mars states the reading's age, because the feed's own stamp lies.** `/api/mars-weather` answers again (200, sol 4,995) but the newest sol is dated 2026-08-25, 96 days old on 2026-11-29, and its `updatedAt` is when the Function fetched it, so the panel's stamp said "24m ago". The tab leads with the sol, the Earth date, the age counted on the UTC calendar, and past three days "NASA's feed has nothing newer, so this is not today's weather"; with no answer it shows no numbers. Sunrise and sunset are Gale Crater's local solar time, labelled so and never parsed as a `Date`. Issue #267 describes the feed as broken (a WordPress error on 2026-11-19); it has recovered, stale.
- **Expand shows every list in full, with the real caps written down.** The console's twelve close approaches become the week's fifteen (all NeoWs sends for the days it asks), Sentry's eight become the Function's 50 (JPL's top 50 by Palermo, not its 2,000), fireballs' eight become the feed's 30. `AsteroidTable` and `FireballList` take an optional `all` (they are in `SkyConsoleRest`, a lazy chunk). `SentryPanel` is in the first load, so it is composed untouched and Expand draws its own full table in its place (`SentryAll`). The orrery's own close approaches (`orrery-neo`, JPL CAD placed by Horizons) are a second list under the table, closest first, six in the tab and all in Expand, each a button that flies to the object; the page hands them over (`DestinationAddressProps.approaches`, `nearStore`) so the preview does not fetch the feed itself.
- **Fireballs are drawn on Earth, on the Hazards and weather tab,** with events and alerts, through the globe's own `fireball` layer and the globe's sign mapping (`fireballMarkers`), and they are in the focusable list after the events. Not on every Earth tab: they are few and the list is in Near Earth. The classic layer store is untouched.
- **CNEOS times are UTC with no zone, and the new list reads them so.** `new Date("2026-10-04 03:14:45")` is local time, so a browser at UTC+13 showed 13 hours early. `src/lib/fireballTime.ts` reads them as UTC; `FireballList all` uses it. The console's list is unchanged on purpose (a classic page must not change) and still shifts.
- **The exoplanet count is in ink.** The console draws it in `--signal` (cyan, which is for spacecraft and telemetry); the tab redefines `--signal` for that panel.
- **Bundle (gzip, by gzipping each file in `dist/assets` after the final build, against `6443005`).** Entry (`index`, `vendor`, runtime) 155,148 to 155,217 (+69), all in `index.js` (50,626 to 50,695). Likely cause, not proved: the entry's trailing export clause names 137 bindings in the final build, and eight of them are imported only by preview chunks (three by the Moon tab, four by the Impact risk tab, one by `NextHome`). Their names were read from how the minified chunks call them (the Moon tab calls what looks like `isWaxing`, `moonLitPath` and `MOON_DISC_HEX`; the Impact risk tab what looks like `useSentry`, `SentryPanel` and the two formatters), not from a diff against a baseline build, and the baseline's own count was not taken. No file the entry loads was edited by this change (the edited files are in lazy chunks, the rest are new). Flagged, as in #283 to #285, not stopped for. `OrreryRenderer` 44,274 to 44,418 (+144, the arrival map and the frame check), under the 44,500 budget. New lazy chunks: `MoonNowTab`, `PhasesTab`, `WeatherTab`, `ApproachesTab`, `RiskTab`, `FireballsTab`, `ExoplanetsTab` and the shared `moonPhases`. Classic: `SkyConsoleRest` 8,917 to 9,184 (the `all` props and the re-exports), no file the classic site did not already fetch.
- **Found, not changed (classic site):** the console's `FireballList` shifts every fireball time by the browser's UTC offset (`TZ=Pacific/Auckland node -e "console.log(new Date('2026-10-04 03:14:45').toISOString())"` prints `2026-10-03T14:14:45.000Z`; filed as #302); `MarsWeatherPanel`'s age stamp and the `mars-weather` health age run from the fetch time, so a stale reading never trips it (filed as #303); `/api/sun-moon` and so the Sun & Moon panel depend on USNO, which was not answering.

## Addendum 2026-11-29 (later): the Today hub, the news pulse and the Deep Space Network lines (#287)

Decisions the build made, for the owner to overrule:

- **The hub is a stop in shape and not in `STOPS`.** `TODAY_HUB` has four tabs (Today, Launches, News, Picture of the day) that declare what they mount, so the coverage test reads them, but `matches` is never true: home is where it shows, not a place the orrery flies to. Its tab is the hub's own state, not in the address (`withDestination` ties `tab=` to a place). **`PENDING` is now empty and a test says so.** The ticker and the console voice line are not mounted: the feed reads their sources and writes their sentences, so both are exempt panels with that reason (the `GlobeHost` precedent), and go with the classic site at the flip (#292).
- **Where it sits (a departure from the stills).** The stills show the Today list in the left column at 1440 and a block under the orrery on a phone, with the new chrome (#288) not yet built. Today's orrery page has a control rail on the left, so at 900 px and wider the hub is over the left of the orrery's stage (under its Guide button, clear of the "New here?" chip and the time bar), drawn by `DestinationAddress` because that is rendered inside the stage; on a phone it is a block in the page's own flow under the orrery (`NextHome` hands the dock element over through `dockStore`; the hub portals into it), because a sheet over a stage of about 440 px would cover the solar system. It shows only while no object is chosen and the address names no place, so it is never beside a destination panel. #288 moves it into the real chrome.
- **The feed is ranked, not newest-first.** The ticker sorted by time, which put a fireball above a storm. `buildFeed` ranks by importance (a hazard, then what is coming up, then a watch, then the ambient lines), then newest, then id, and keeps eight. One source never fills it (a close approach takes two rows, EONET two, every other one). An item about a followed place ranks above every non-hazard item (75 plus a tenth of its own rank, in the gap between 70, the highest non-hazard rank, and 85, the lowest hazard) and never above a hazard (this is the "ordering followed objects first" `followStore` was waiting on). The model is pure and tested in two non-UTC zones.
- **Hazard red follows `severity.ts`, not the still.** The still draws M5.7 in red; `severity.ts` is the one set of thresholds (CLAUDE.md), and it calls M6 a hazard and M4.5 a watch. The hub follows it. The still's "Europa Clipper flies past Earth" row has no source in the feeds the issue lists, so it is not built.
- **Sources the issue named, and one left out.** Quakes, close approaches, re-entries, space weather (Kp and the wind), DONKI flares and CMEs, EONET, Sentry, fireballs and two voice sentences. NOAA's alerts (`swpc-alerts`) are not in the feed: `useSwpcAlerts` is imported by no first-load file, and importing it from the hub split it into a chunk the classic `/sun/` then fetched. The old ticker never showed them either.
- **Picking writes the address.** `pickItem` writes `place` and `tab` with `destinationHash` through `viewRoute`; the destination address already flies to whatever the address names, so the hub has no handle on the renderer, Back returns to home, and a pick is a link. A close approach the orrery cannot place (no Horizons samples) names Near Earth's approaches list, not an object it could not fly to.
- **Untrusted text.** Feed text (an event title, a place name) is cleaned of control, format and separator characters and clipped in the model, and rendered as a React text node. A unit test renders `<img onerror>` and finds no element.
- **One scene seam serves both the pulse and the lines.** `OrreryRenderer.setSceneLayer(layer)` adds the layer's object to the scene and removes it when cleared; the layer's `frame(f)` runs before each draw and answers whether it is animating, which the renderer ORs into `animating` and into the outer draw condition (still capped at `MIN_FRAME_MS`). The layer never requests a frame, so `schedule()` stays the only place (#91). `f` carries positions, the px scale, a body's drawn radius, `live`, `animate` and a `report` that writes `data-orrery-news` and `data-orrery-dsn`. The renderer clears it in `dispose`. The layer is on the renderer only while the hub shows.
- **The pulse is the only loop, and it is gentle.** One thin ring in ink (not cyan, not hazard red), 3.2 s a cycle, at most half strength, on each object with news (at most five; never a satellite). In reduced motion, in a hidden tab, over the opening sweep or on a date the visitor scrubbed to (`live` false) there is no ring and no request for a frame: news is about now, and the sweep runs over a clear stage. Its React side calls `invalidate()` when the tab is shown again. It costs frames: while it shows, the renderer draws at its 30 fps cap even when the drift has stopped (real-GPU Chromium on Metal, 1440 x 900, drift held with Shift: 29.6 draws a second with the pulse on, `data-orrery-animating` true; with reduced motion on, 1 a second, the 1x clock's own tick, and false), so it is on only while there is news and only at home. If the owner finds 30 fps at rest too dear, the layer can rest between rings (the renderer's one-second tick would wake it) at the price of a seam for waking it.
- **Found, not changed:** after Close or Back from a destination the camera stays where it was (filed as #304; frame check, 2026-11-29: `data-orrery-focus` is still `Earth` after Back, and home shows the hub over an Earth-sized view); the classic ticker still shows CNEOS fireball times as local (#302).
- **Bundle (gzip of each file in `dist/assets`, against `693a371` built from `git archive`).** Entry (`index`, `vendor`, runtime) 154,967 to 154,963 (-4; `index.js` raw +12 bytes). Cause, proved by diffing the entry's export clause and who imports it in both builds: the clause goes from 137 to 139 names, and the two new ones are `flareStatus` and `toFeed`, imported only by the hub's chunks (every other source the hub reads was already exported). `OrreryRenderer` 44,301 to 44,551 (+250, the scene seam), budget 44,500 to 45,000. `OrreryPage` +3. New lazy chunks: `TodayScene` 1,389, `TodayTab` 862, `NewsTab` 524, `PictureTab` 622; `NextHome` 10,321 to 14,771 (+4,450: the feed, the hub and the layer's glue, preview only). `SkyConsoleRest` +15 and `OrbitConsoleRest` +9 (the re-exports). No chunk the classic site fetches is new; e2e checks the five classic paths request none of the new files or `NextHome`.
- **The DSN lines are still, cyan and true now.** From the existing `useDsn` data (NASA's DSN Now, polled every 15 s, no new upstream): one line from Earth to each craft in contact that the orrery draws, in `ISS_HEX` (the palette's spacecraft colour), one `LineSegments` buffer written in place each drawn frame. They draw only when `live` (a line is a fact about now: at 1977's positions it would be false), stay in reduced motion (they are still), and never animate. React hands the layer a list of keys when the contact changes and nothing per frame.
- **No Expand on the hub, and the news list is the panel's seven.** The spec lists the hub with "each with Expand" and says the news list shows in full there. The hub is not a destination panel and has no Expand; News is `SpaceNewsPanel`, which cuts at seven, and production sends eight (checked 2026-11-29), so one article is not reachable from the hub. Left for #288, which builds the chrome Expand belongs to.
- **No dashes on screen.** A fireball with no energy shows its tag, not the dash `formatKt` answers.
- **Chunking.** Every hook the feed reads is in the first load, the news and picture tabs take `SpaceNewsPanel` and `ApodCard` from the classic consoles' own re-exports (as the Launches tab does), and `TodayScene` (the layer and its three.js objects) is its own lazy chunk. `EarthBoundary` gained an optional `label` so a failed scene layer logs its own name and leaves the orrery as it was.
