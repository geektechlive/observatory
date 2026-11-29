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
