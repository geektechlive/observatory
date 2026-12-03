# The orrery home: build spec (#274, ADR 0040)

The owner approved the direction on 2026-11-26, after the combined journey, and the build plan on 2026-11-27. This file is the spec the build units (#276 to #292) build against. The stills here are frames from the prototype, which ran in the real orrery renderer with live production data on 26 Nov 2026. The prototype's code was never landed. The videos are not in the repo, on the owner's call.

## The idea

**The orrery is the vehicle and the data is the destination.** You are a ship with a camera, so every move is a flight. You fly to something, go into a slow orbit, and its data opens beside it. When you fly back out, you are in the solar system again.

What the owner asked for:

- the site should impress before a word is read;
- it should show the data the site was built for, with none of it lost;
- people coming back should see what changed and reach the things they follow;
- it should have one look throughout, dense and practical like the tools people actually use.

## The journey

| Stop                                                             | Still                                               |
| ---------------------------------------------------------------- | --------------------------------------------------- |
| Poster: static HTML in the shell; covers the load                | ![poster](journey-0-poster-1440.webp)               |
| Opening: the Voyager sweep, 1977 to now                          | ![sweep](journey-1-sweep-1440.webp)                 |
| Home at real-time drift, with the Today list                     | ![home](journey-2-home-1440.webp)                   |
| A minor object: Europa Clipper's card                            | ![clipper](journey-3-clipper-1440.webp)             |
| Earth: the Quakes tab                                            | ![quakes](journey-4-earth-quakes-1440.webp)         |
| Earth: the Satellites tab                                        | ![satellites](journey-5-earth-satellites-1440.webp) |
| Earth: the Tonight's sky tab                                     | ![tonight](journey-6-earth-tonight-1440.webp)       |
| Phone: home                                                      | ![home phone](journey-2-home-390.webp)              |
| Phone: Earth, as a bottom sheet with the tabs scrolling sideways | ![earth phone](journey-4-earth-quakes-390.webp)     |

## Motion

| Motion         | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Poster         | Static, with no animation. It paints from the shell before any script runs: 0.75 s on the prototype under Slow 4G, but **about the head stylesheet's end on the real site (1.55 s on a local build under the same profile, measured #332; the prototype had neither that stylesheet nor production's 0.68 s document)**. **During the preview (#280) it renders from the preview's lazy chunk instead (4.6 s there), because the shell is shared with default visitors; the build writes the shell version into `dist/index.html` at the flip (#292, built in #332), see "The opening as built".** The page removes it when the renderer is ready **or fails**, so it never covers the WebGL-failure message. |
| Opening sweep  | Plays on **every visit**, the same each time: September 1977 to now in about 14 s. Time follows `sweepClock` (a monotone Fritsch-Carlson ease that settles on the wall clock with zero speed). Voyager 1, Voyager 2 and New Horizons trails draw out as it runs. Captions come from data: the Jupiter, Saturn, Uranus and Neptune flybys, New Horizons' launch, and Voyager 1 leaving the heliosphere. It ends on LIVE. A **visible Skip button** for everyone, plus a tap or any key, cuts straight to LIVE.                                                                                                                                                                                                 |
| Ship flight    | Turn to face the target from where you are, then fly straight in. Never swing round the scene: the owner rejected a 108 to 180 degree swing on 2026-11-20. Labels hide during the flight. Flying out is the mirror image.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Arrival orbit  | A slow, continuous drift round the body, about 1.2 degrees a second. Any input pauses it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Home drift     | The same slow drift, with the clock at real time and LIVE. The clock never runs fast at rest.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Panel          | Slides in once the flight settles, while the body moves aside to make room (view inset).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Selected line  | Brightens once over 0.6 s and holds.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Fly-in ease    | 0.7 s, unchanged from ADR 0038.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| News pulse     | One gentle ring on objects with news. It is the **only** looping motion.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Reduced motion | Every motion cuts to its end state. Nothing loops. The sweep is skipped.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

On this site, motion means something real. Decorative motion, such as a pulse running along an orbit, would read as an object or a signal. That is why lines never animate.

## Look A

There is one dark look throughout. #277 turns these values into tokens, checks every text pair for contrast against its background (4.5:1 or better), and keeps the 11 px floor.

| Role         | Prototype value                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| Field        | Pure black, `#000`                                                                                       |
| Panel        | Black at 78 percent over the scene, with a 1 px rule at `#2a2a2a`. Square corners, no glass and no glow. |
| Ink          | `#f2f2f2` primary, `#bdbdbd` and `#9a9a9a` secondary. Source lines are 11 px.                            |
| Rules        | 1 px hairlines, `#1f1f1f` to `#3a3a3a`                                                                   |
| Selected tab | Underlined with a 2 px rule in the ink colour                                                            |
| Hazard       | Red, for hazard only (quakes M5 and above, tsunami flags)                                                |
| Spacecraft   | Cyan, for spacecraft and telemetry only                                                                  |
| LIVE         | A green dot and the word, in a hairline box                                                              |

**Type**

| Role                             | Face                                                                                |
| -------------------------------- | ----------------------------------------------------------------------------------- |
| Headlines, static numbers, names | **Big Shoulders**, weight 800, uppercase for names                                  |
| Live numbers and table columns   | **Archivo** with `font-variant-numeric: tabular-nums`                               |
| Body, labels, tables             | **Archivo**, weights 400 to 600. Labels are uppercase with 0.06 to 0.1 em tracking. |
| Floor                            | 11 px                                                                               |

Both faces are open-licence (OFL). #277 self-hosts Latin subsets in `public/fonts` with their licence files. The prototype's Archivo file was 90 kB, so it must be subset.

### Tokens and fonts as built (#277)

The tokens are in `src/next/look-a.css`, which only `NextHome.tsx` imports. They ship in the lazy preview chunk, so the default site's first load does not change, and no existing token was touched. Every name has a `--next-` prefix; the flip (#292) makes the file the site's tokens and drops the prefix. The file is listed in `design-lint.json`'s `exempt` like the other token sources. `tests/unit/look-a-tokens.test.ts` checks the values, the 4.5:1 contrast of every text pair, the 11 px floor, label tracking, the font files and their licences.

| Token                                                            | Value                                                                                           |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `--next-field`                                                   | `#000`                                                                                          |
| `--next-panel`                                                   | black at 78 percent (`rgb(0 0 0 / 0.78)`)                                                       |
| `--next-rule-faint`, `--next-rule`, `--next-rule-strong`         | `#1f1f1f`, `#2a2a2a` (the panel's rule), `#3a3a3a`                                              |
| `--next-ink`, `--next-ink-2`, `--next-ink-3`                     | `#f2f2f2`, `#bdbdbd`, `#9a9a9a`                                                                 |
| `--next-spacecraft`, `--next-hazard`, `--next-live`              | aliases of `--signal` (cyan), `--mcrn` (red) and `--terminal` (green): same meaning as ADR 0005 |
| `--next-font-headline`, `--next-font-number`, `--next-font-body` | Big Shoulders (headline and number), Archivo (body), each with a system fallback                |
| `--next-weight-headline`, `-body`, `-label`, `-strong`           | 800, 400, 500, 600                                                                              |
| `--next-text-source`, `-label`, `-body`, `-headline`, `-number`  | 11 px (the floor), 12 px, 14 px, then two fluid sizes                                           |
| `--next-track-label`, `--next-track-headline`                    | 0.08em (inside the 0.06 to 0.1em range), 0.02em                                                 |

**Contrast.** Every ink clears 4.5:1 on the field and on the panel over black. The panel is see-through, so the test also measures it over a mid-grey scene (`#808080`), where the dimmest ink (`#9a9a9a`) still clears. Over a pure white scene the panel lightens to about `#383838` and `#9a9a9a` falls to about 4.2:1 on it. Nothing in the scene is that bright behind a panel today; a surface that puts a panel over the Sun's disc or a bright texture checks that case itself.

**Fonts.** Latin subsets, the same unicode range as the other self-hosted fonts, made with fontTools from the variable OFL files in `google/fonts` on GitHub (`ofl/bigshoulders`, `ofl/archivo`), not from the Google Fonts CSS. The font-instancing step pinned the axes the design does not use.

| File                                         | Made from                                                               | Size         |
| -------------------------------------------- | ----------------------------------------------------------------------- | ------------ |
| `public/fonts/big-shoulders-800-latin.woff2` | `BigShoulders[opsz,wght].ttf`, weight 800, optical size 72              | 13,448 bytes |
| `public/fonts/archivo-latin.woff2`           | `Archivo[wdth,wght].ttf`, width 100, weight 400 to 600 (still variable) | 21,748 bytes |

Licences are `public/fonts/OFL-big-shoulders.txt` and `public/fonts/OFL-archivo.txt`, copied from the same directories.

- **No preload.** Only the preview uses these fonts, and the preview is lazy, so a `<link rel="preload">` in `index.html` would make every default visitor fetch about 35 kB they never draw. The face loads when the preview's CSS first uses it, with `font-display: swap`. Revisit at the flip (#292): then Big Shoulders 800 (the headline) is the one to preload, and the sweep's poster in the shell needs the same face or none.
- **Big Shoulders has no tabular figures.** Its digits are proportional (in the 800 instance `1` is 526 units wide and `4` is 984), and the font has no `tnum` feature, so `font-variant-numeric: tabular-nums` does nothing on it. Archivo does carry `tnum`. A number that changes in place or sits in a column should be set in Archivo with `tnum`, or given a fixed-width box; the spec's "tabular figures" for Big Shoulders cannot be met by the font alone (checked with fontTools, 2026-11-27).
- **Decision (owner, 2026-11-28):** Big Shoulders is for headline numbers and names that stay put. A number that changes in place, and every table column, is set in Archivo with `font-variant-numeric: tabular-nums`.

## A1 orbit lines

The orbit lines look like a neon tube crossed with a beam of light: a bright core that glows from inside, soft edges and no hard edge anywhere. The owner chose A1, the subtle strength.

| A, A1, A2 on the inner planets           | Saturn on arrival                          |
| ---------------------------------------- | ------------------------------------------ |
| ![inner](lines-compare2-inner-1440.webp) | ![saturn](lines-compare2-saturn-1440.webp) |

- **Width:** about 4 px, mostly core. Lines are combined so the brightest wins, which stops overlaps from beading.
- **Fade:** each orbit is brightest at its body and fades along the trail behind it. Spacecraft trails brighten towards the craft. Faded tails are see-through, so stars show behind them.
- **Depth:** a gentle taper, from 1.3 times wider nearer than the focus to 0.75 times farther away, in screen pixels. There are no ribbons or bands; the owner rejected them on 2026-11-26.
- **Selection:** the selected object's line is brightest. The others are quieter versions of the same treatment.
- **Clearance:** while you are at a body, its own orbit fades out round it on screen, so Saturn's orbit no longer crosses the planet.
- **Colour:** planet orbits are blended halfway to a warm neutral, because Mars's orbit read as hazard red. Spacecraft trails stay cyan.
- **Unchanged:** the asteroid and comet swarms, the dashed heliopause ring and the ecliptic drop lines stay 1 px.

## No data is lost

Every current panel, lens layer and ticker source moves to a tab at a stop. A **coverage test** (#281) fails if a source in `src/lib/health.ts` SourceNames, or a panel component, is mounted by no stop. As built (#281): each tab in `src/next/destination/registry.ts` declares what it mounts, and `tests/unit/destination-coverage.test.ts` holds a `PENDING` map naming #283 to #287 for everything not yet mounted. `PENDING` must be empty before the flip (#292): **it has been empty since #287**, which mounted the last two sources (the space news and the Picture of the day) and folded the ticker and the voice line into the Today feed (both are exempt, with that reason). The table below is the plan; the test's map was what each issue had to clear.

| Stop                                  | Tabs, each with Expand                                                                                                                                                                                                                                                                                                                                                                                                                                                   | From today's                               |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| **Home: Today hub**                   | **Today:** a feed from quakes, close approaches, re-entries, space weather, EONET, DONKI flares and CMEs, Sentry and fireballs (the old ticker sources), plus sentences in the style of today's voice line. **Launches:** LaunchPanel. **News:** SpaceNewsPanel. **Picture of the day:** ApodCard.                                                                                                                                                                       | Ticker, ConsoleVoice, Orbit and Sky panels |
| **Earth**                             | **Quakes:** SeismicPanel and aftershocks, plus depth, tsunami, link and one-day odds. **Hazards and weather:** NWS alerts and polygons, EONET, GDACS, fires, buoys, air quality, aircraft. **Aurora and Kp:** GeomagKpPanel and aurora. **Climate:** CO₂ and EPIC with its full caption. **Tonight's sky:** PlanetsPanel, SunMoonPanel (plus transit and civil end), TonightPanel, CometsTonight, SkyViewPanel and the SkyStage chart. **Deep Space Network:** DsnPanel. | Earth panels, Sky lead panels, map layers  |
| **Earth orbit**                       | **Now:** the ISS plate and people in space (plus agency). **Satellites:** the satellite browser, the Space-Track box score and re-entries. **Launches:** shared with home. **ISS altitude:** a new chart from GP_HISTORY.                                                                                                                                                                                                                                                | Orbit view, IssPlate                       |
| **Sun**                               | **Now:** the SunStage disc, wavelengths, region marks and X-ray (plus current flux). **Wind and storms:** solar wind, geomag, CME, Kp. **Forecast:** solar regions (plus spot class and the C, X and proton odds), SWPC alerts, the solar cycle, DONKI. **Imagery:** HMI, LASCO C2 and C3.                                                                                                                                                                               | Sun panels                                 |
| **Moon**                              | Phase, rise and set, next phases, its orbit                                                                                                                                                                                                                                                                                                                                                                                                                              | Sky lead panels                            |
| **Mars**                              | Weather, plus sunrise and sunset (the feed is broken: #267)                                                                                                                                                                                                                                                                                                                                                                                                              | Sky panels                                 |
| **Near Earth** (the Earth-Moon frame) | **Close approaches:** AsteroidTable and the orrery's close approaches. **Impact risk:** Sentry. **Fireballs:** fireballs, also drawn on the Earth globe.                                                                                                                                                                                                                                                                                                                 | Sky panels, orrery                         |
| **Beyond** (the heliopause)           | Exoplanets, Voyager facts                                                                                                                                                                                                                                                                                                                                                                                                                                                | Sky panels                                 |
| **Every other body or craft**         | A card of live numbers, with Follow                                                                                                                                                                                                                                                                                                                                                                                                                                      | Inspector                                  |

Lists that panels cut short today show in full in Expand. Today's limits are NEO 12, Sentry 8, fireballs 8, SWPC alerts 6, news 7, NWS alerts 4 and quakes 4. About lists every source, where today it lists 8.

## The panel, Expand and the phone sheet

- **Panel.** It sits beside the body, about 440 px wide on desktop. It holds the name (Big Shoulders), one line of context, the tabs, then for each tab: big numbers on top, one sentence, then a table or chart, with the source line at the foot. It also has Follow and "Back out to the solar system". Tabs use roving tabindex with full arrow, Home and End keys.
- **Expand.** It widens the panel over most of the screen, with the body kept at the edge. It shows full tables with sorting and filters, longer histories, and the MapLibre flat map with every layer and its credits. Back returns to the short tab.
- **Phone, under 600 px.** The panel is a bottom sheet over the body. The tab row scrolls sideways inside it and is never cut off. Expand fills the screen.
- **Address.** The stop and tab live in the address through `src/lib/viewRoute.ts`, for example `/#place=earth&tab=quakes` (#289).
- **Following.** A star on any object, kept in localStorage. Followed objects show first on the next visit.

## The preview switch (#276)

- `?next=1` turns the new home on at `/` and remembers it in this browser. `?next=0` turns it off and forgets it. Storage access is guarded, so a blocked store still follows the address for that load. The code is in `src/lib/previewFlag.ts`.
- Only `/` changes. Every other path is the default site while the preview is on. The switch is stored or cleared on any path, on purpose: `/sun/?next=1` turns it on for the next visit to `/`.
- **Limits until the flip routes every path (#292; #289 built the route map, below).** The switch is read once per page load, so moving between the preview and the default site is a full page load:
  - in the preview, anything that moves the address off `/` (the orrery's Sky view link, or Back) loads that address in full, and the default site draws it. An old address that is _read_ at `/` is routed to its stop (`#sun`, `#orrery?focus=Mars`, `#layers=quakes`), but a move to `/sky/` is not: the flip's `ALL_VIEWS_ARE_HOME` is what routes it;
  - on the default site with the switch on, going back to Earth (the dial, or Back) loads `/` in full and shows the preview;
  - at `/` the orrery does not write its shareable link to the address, because the link writer only works on `/orrery/`.
- The switch adds 363 bytes gzip to the first load, which goes away at the flip.
- For now the new home (`src/next/NextHome.tsx`) is the orrery on the whole page with a Preview badge. Each build unit grows it. The flip (#292) makes it the default and removes the switch.

## The opening as built (#280)

What landed behind `?next=1`: the poster and the sweep, both drawn by `NextHome` (the preview's lazy chunk), with a visible Skip button for everyone, a tap or any key as well, and reduced motion cutting it. The details and the files are in [`docs/reference/orrery.md`](../../reference/orrery.md) ("The opening").

**Poster in the shell: built in #332, written by the build at the flip (#292).** The spec wants the poster as static HTML in the `/` shell, painted before any script runs. During the preview that cannot be done: the shell is shared with default visitors, and the CSP forbids inline script, so the shell cannot read the preview flag. A poster in `index.html` would show to everyone, and so would a script in the entry to hide it, which grows the first load. So until the flip the poster is drawn from `NextHome`, after the entry and that chunk have loaded (4.6 s on a local build, Slow 4G + 4x). The alternative, a small inline script that reveals a hidden poster when the flag is set, needs a hash in `script-src` (`public/_headers`): rejected, since a CSP change is the owner's call and the flip makes it unnecessary.

What #332 built (the markup is not moved into `index.html` by hand, because source `index.html` must stay poster-free for the classic `/`): `src/next/opening/shellPoster.ts` holds the poster as HTML with self-contained inline CSS (hex values pinned to the tokens by a test); `renderHome` in `scripts/view-shells.mjs` writes it first in `<body>` of `dist/index.html`, between the poster markers, **only when `ALL_VIEWS_ARE_HOME` is true**; `renderShell` strips it from the other four shells; `OpeningLayer` adopts the node and `useOpening`'s phase lifts and removes it (no second poster). It also carries a `<noscript>` rule (a fixed poster would cover the no-JavaScript message) and a CSS-only last-resort fade at 40 s, counted from parse and so kept 15 s past the hook's 25 s, which counts from its mount (a failed entry script never reaches `useOpening`'s failsafe). Measured: first paint 1.55 s on a local build under Slow 4G + 4x, against 4.63 s for the lazy poster and 2.68 s for the classic home, all local ([bundle-and-loading.md](../../reference/bundle-and-loading.md), "The poster in the `/` shell"). **The 0.75 s target is wrong for the real site:** the head stylesheet blocks the first paint (about 1.5 s here, 1.71 s on production), so the floor is that stylesheet's end plus about 80 ms (73 to 84 ms in the three runs); production is expected near 1.8 s (not yet measured, a flip-checklist item).

The original plan, for the record (steps 1 to 3 are done by the above, in a different place):

1. Move the markup (`Poster` in `src/next/opening/OpeningLayer.tsx`) into `index.html`, which is the `/` shell (verified: `scripts/view-shells.mjs` writes `dist/orrery/`, `dist/sun/`, `dist/sky/` and `dist/orbit/` _from_ `dist/index.html`, so `/` is Vite's own page). Two consequences: its CSS goes in a `<style>` in the shell (the CSP allows it: `public/_headers` has `style-src 'self' 'unsafe-inline'`, while `script-src` has no inline), and `renderShell` must strip the poster from the other four views' shells (its unit test pins what each shell replaces), or `/orrery/` would show a home poster. No font and no image: the wordmark falls back to the system face until Big Shoulders loads, or preload that one face (see Tokens and fonts, "No preload").
2. Lift it from `useOpening` (`poster` becomes: remove the shell node), on the same conditions as now: the sweep starts, the renderer failed or was lost, the code did not load, or motion is reduced, plus the 25 s failsafe.
3. Keep `tests/e2e/opening-sweep.spec.ts`'s poster and failure cases, pointing at the shell node. Measure first paint on Slow 4G, cold cache (#290). (Done in `tests/e2e/shell-poster.spec.ts`, which serves the real home with the flip's poster written in; the target is the head stylesheet's end, not 0.75 s.)
4. `check-bundle`'s entry budget does not move: the markup is in the HTML, not the entry script.

## The destination panel as built (#281)

What landed behind `?next=1`: today's Inspector grown into a title, a Follow star, a row of tabs and Expand, with one tab ("Now") for every object until the stops arrive. A bottom sheet under 900 px; the place and tab in the address (`#place=earth&tab=now`); Follow kept in localStorage. Details, files and the hooks are in [`docs/reference/orrery.md`](../../reference/orrery.md) ("The destination panel"), and the decisions in ADR 0040's addendum.

For the units that build the stops:

- Add a row to `STOPS` in `src/next/destination/registry.ts`; each tab lists the `SourceName`s and panel file names it mounts. Remove those names from `PENDING_SOURCES` and `PENDING_PANELS` in `tests/unit/destination-coverage.test.ts` in the same commit.
- A tab's `Content` gets the Inspector card as `children` and may ignore it. The `id`s are lower-case words, because they are in the address.
- Placing choices the plan's table did not make (so a unit may move them): `weather` and `aircraft` (Earth, Hazards and weather); `GlobeHost` and `SubsolarPlate` (Earth); `SpaceWeatherStrip` (Sun); `eonet` (Earth, though the Today feed uses it too); `sun-moon` (Earth's Tonight's sky, though Moon uses it).
- The guide says nothing about the preview's panel (it is shared with the classic page); the guide rewrite (#291) documents the redesign's controls. At the flip, add `viewport-fit=cover` to `index.html` so the phone sheet's `env(safe-area-inset-bottom)` does something.

## The Earth stop as built (#283)

What landed behind `?next=1`: Earth's own stop with six tabs (Quakes, Hazards and weather, Aurora and Kp, Climate, Tonight's sky, Deep Space Network) and Now last, each with Expand; its quake, fire, ISS and satellite markers (and, on two tabs, events, alerts and the aurora) drawn on the orrery's own Earth with a focusable list over them. Details, files and the seam are in [`docs/reference/orrery.md`](../../reference/orrery.md) ("The Earth stop") and the decisions in ADR 0040's last addendum. Differences from the plan above: a seventh tab, Now, holds the planet's Inspector card; `GlobeHost` is exempt rather than mounted (option B draws no globe); `SubsolarPlate` is in Climate; `weather` (cloud cover) is mounted by Tonight's sky, where it is used; Kp is `solar-wind`, which stays with the Sun stop (#285). Expand's map keeps the classic warm grade for now.

## The Earth orbit stop as built (#284)

Behind `?next=1`: every satellite opens it (`#place=earth-orbit` is the ISS), with Now (the ISS plate, the crew and their agencies), Satellites (Box Score, re-entries, the browser), Launches (one tab shared with the Today hub) and Altitude (a chart of the ISS, Hubble and Tiangong from Space-Track's weekly element sets since 2016, up to the last completed month, then the latest live element set the site already fetches as the newest point, joined across the unfinished month; the lead says "now" only for that live point; figures are "about", a mean from the mean motion; a satellite the history does not cover shows the ISS chart with a note saying which are charted). Details and the bundle numbers are in [`docs/reference/orrery.md`](../../reference/orrery.md) ("The Earth orbit stop") and ADR 0040's last addendum.

## The Sun stop as built (#285)

Behind `?next=1`: choosing the Sun opens Now (the flare class and flux, the disc with its wavelengths and region marks, the NOAA scales, then the Sun's card), Wind and storms, Forecast and Imagery, each with Expand. Details, files and bundle numbers are in [`docs/reference/orrery.md`](../../reference/orrery.md) ("The Sun stop") and the decisions in ADR 0040's last addendum. Differences from the plan above: Now is first, not last; `SpaceWeatherStrip` is DONKI, so it sits in Forecast; `GeomagKpPanel` stays at Earth and the Wind tab's Kp is `SolarWindPanel`'s, with the recent-readings table shared.

## The Moon, Mars, Near Earth and Beyond stops as built (#286)

Behind `?next=1`: the Moon (Now, Next phases), Mars (Weather, then Now), Near Earth (Now, Close approaches, Impact risk, Fireballs) and Beyond (Now, Exoplanets), and the card of live numbers with Follow for every other object, each tab with Expand showing its lists in full. Details and the bundle numbers are in [`docs/reference/orrery.md`](../../reference/orrery.md) and ADR 0040's addendum of 2026-11-29. Differences from the plan above: the Moon and Beyond arrive at a frame (the Earth-Moon frame, the heliosphere), not at the object, and one per-object arrival setting replaced the Earth and Sun seams; Near Earth and Beyond are reached by keys (L1 and a close approach; the three deep-space craft) with `near-earth`, `beyond` and `heliopause` as address words; Mars's lead states the reading's age because the feed's own stamp is the fetch time; fireballs are drawn on Earth's Hazards and weather tab.

## The Today hub, the news pulse and the DSN lines as built (#287)

Behind `?next=1`: home gets the Today hub (Today, Launches, News, Picture of the day), a ranked list of what changed that flies to what you pick; one gentle ring on the objects the list has news about (the only looping motion, off in reduced motion and a hidden tab); and a still cyan line from Earth to each craft the Deep Space Network is talking to. Details and files are in [`docs/reference/orrery.md`](../../reference/orrery.md) ("The Today hub") and the decisions in ADR 0040's last addendum. Differences from the plan above: the hub is over the left of the orrery's stage on a wide screen (under the corner block since #288, which took the control rail away) and, on a phone, a block under the orrery (a handle and a sheet since #288); the list is ranked by importance, not newest first; a quake is red from M6 (`severity.ts`), not M5; there is no "Europa Clipper flies past" row (no source), no NOAA alerts (they would split a chunk), no Expand on the hub, and the ticker and the voice line are folded into the feed rather than mounted.

## The chrome as built (#288)

Behind `?next=1`: the stage fills the viewport, and the classic page's frame is gone round it (the header sentence and source line, the control rail beside the stage, the stage's border and rounded corners). Details, files and the bundle numbers are in [`docs/reference/orrery.md`](../../reference/orrery.md) ("The chrome") and ADR 0040's last addendum; the per-stop LIVE light is ADR 0018's addendum. Differences from the plan above:

- **The corners.** Top left: the wordmark, and under it the LIVE box with the date and time (smaller than the stills' date, in Archivo with tabular figures). Top right: Find (the orrery's own search box, not a second one), Following, Controls, Guide and About. The 1440 still has Find and Following there and the phone still has only Following; Controls, Guide and About had to live somewhere. On a phone the same pieces sit in three rows.
- **Controls.** The rail's presets, scale, layer groups and Go to date stay, as a panel behind a Controls button (the rail itself, in look A), because that keeps every control with its tests and the guide's explanations. Find and Learn are in the corner, so the panel leaves them out.
- **LIVE.** The LIVE box is feed health for the stop on screen (ADR 0018's addendum), apart from the clock's own "Real time" or "Simulated" word: a visitor who scrubs the clock still sees a degraded feed.
- **About and the footer.** About lists every provider, derived from `src/lib/health.ts` and the orrery's Data sources list, with any credit a source's terms ask for; the footer says what the classic one says.
- **The phone.** The stage is the whole screen, so the destination sheet can rise over most of it and Expand takes all of it (the corner block steps aside). The Today hub is a "Today" handle at the foot of the stage, above the time bar: a tap, a key or a drag up raises it as a sheet over most of the screen, and a tap, a drag down or Escape lowers it (the first build left it one scroll below the stage; the review fixed that).
- **Look A reaches the rail, the time bar, the guide and the "New here?" note,** by re-pointing the tokens they draw with (the stop tabs' method), so choice controls are ink. The guide's drawer and bar also start under the corner block. **Left as it was:** the stage's labels, notices and scale badge keep the classic faces, and so do the guide's lesson titles and its title (italic serif); they are the orrery page's own, and the design review is #291. Expand at 1440 used to cut the destination body off; it now refits the stop to the stage that is left (#301, see `docs/reference/orrery.md`).

## Routing, SEO and the share card as built (#289)

Canonicals, the sitemap, `llms.txt`, the shells' meta tags and the share cards are static: search engines and link unfurlers read them, and they cannot sit behind the `?next=1` flag. So this unit built what can run inside the preview, and wrote down the rest for the flip (next section). Nothing a default visitor, crawler or unfurler reads changed.

- **The route map** (`src/lib/routeMap.ts`, erasable syntax; its one import is the import-free `src/lib/linkKeys.ts`, which the parsers share): every old view and hash key to a stop and tab. `/orrery/#focus=Mars` is `#place=mars`; `/sun/` is `#place=sun`; `/sky/#target=sbc:…&t=…` is `#sky=…&skyat=…&place=earth&tab=tonight`; `/orbit/#layers=satellites` is `#place=earth-orbit&tab=satellites`; the Earth console's `/#layers=quakes` is `#place=earth&tab=quakes` (`LAYER_STOPS` says which tab each layer opens, first match in table order). A home address maps to itself, in the order it was written. A prototype key or an unknown view name maps to home, and an overlong value or a bad escape is dropped, so none can throw; a hostile value that passes the caps (`place=constructor`) is carried as inert text and the destination finds no stop for it. `t`, `preset` and `detail` are carried but the preview's home ignores them today (the orrery link only applies on `/orrery/`).
- **Wired through `viewRoute`.** `legacyTarget` asks the map when the switch is on and the path is `/` (`homeTarget`), so the rewrite runs where every old-form address already was rewritten: before any reader. `peekPreviewFlag` answers the switch without writing it, because the store reads the address when its module loads, before `main.tsx` reads the switch. Without the switch the default site is as it was (`/#sun` is the Sun console).
- **What the preview still does not route:** a move to another path. The orrery's own Sky view button navigates to `/sky/`, and the preview loads that in full as the classic site, as before. Routing it needs `ALL_VIEWS_ARE_HOME`.
- **The flip is one constant,** `ALL_VIEWS_ARE_HOME` in `routeMap.ts` (false). True routes every path through the map and flips `renderShell`. Both states are unit-tested (`tests/unit/route-map.test.ts`, `view-route-home.test.ts`, `view-shells.test.ts`). Setting it true makes 64 unit tests fail (run with the constant flipped, 2026-11-30, `pnpm test:unit` after #332: twelve files, `hash-view`, `view-route`, `preview-flag`, `view-route-home`, `route-map`, `view-shells`, `earth-tonight-sky-address`, `orrery-detail-link`, `orrery-dwarf-ui`, `orrery-link-playback`, `orrery-small-body-link` and `sky-view-panel`; it was 31 in six files on 2026-11-29; the other six files fail today and the cause of the growth was not traced; one of the 64 is #332's: `view-shells.test.ts` "leaves the home exactly as it is while the constant is false", which becomes "has the poster"). They describe today's default site (an old hash goes to its console, `/orrery/` canonicals to itself, the sitemap lists five pages), so each is rewritten for the home or deleted with the classic site in the flip's commit. Read that list as the flip's to-do. The e2e `shell-poster.spec.ts` follows the constant, so at the flip it demands the poster in the built `/` and in no other shell.
- **Drift test.** `route-map.test.ts` fails if a console gains an own hash param (`OWN_PARAMS` in `useHashView.ts`), a layer key or a preset the map does not handle, if a file starts reading the address that the test does not list, or if a stop or tab the map names is not in the registry.
- **Shells.** `renderShell(html, view, flipped)`: flipped, `/orrery/` puts its canonical, `og:url` and app URL on `/` and drops its own card; the other shells are unchanged. `stripPoster` removes the text between `<!-- poster:start -->` and `<!-- poster:end -->` from every shell (a no-op while the html it is given has none: source `index.html` never has one, and `renderHome` writes it into `dist/index.html` at the flip, #332).
- **The new card:** `public/og-next.png` (look A), made by `node scripts/og-image.mjs <base> next` ([share-card.md](../../operations/share-card.md)). No file references it.

## #292 flip: what is left to do (#289)

Do these in the flip's own commit. The unit tests named here fail until they are done, on purpose.

1. **Set the switch.** `src/lib/routeMap.ts`: `export const ALL_VIEWS_ARE_HOME = true`. Then every address read, at any path, goes through the map: `/sun/` loads the shell, the app rewrites it in place to `/#place=sun` and shows the home. Update `tests/unit/route-map.test.ts` ("is off for every path") and `view-shells.test.ts` ("renders every shell as today by default") for the new default, and drop the preview-only cases of `view-route-home.test.ts`.
2. **Remove the switch.** Delete `src/lib/previewFlag.ts`, `tests/unit/preview-flag.test.ts`, `tests/e2e/preview-flag.spec.ts`; in `main.tsx` drop `readPreviewFlag`/`showsPreview` (the view is always home after routing, so it renders `NextHome`); in `viewRoute.ts` drop `peekPreviewFlag` and the `previewOn` argument of `routesToHome`/`homeTarget`; in `NextHome.tsx` drop the `assign` step. The orrery's Sky view button then reaches Tonight's sky by itself.
3. **`public/sitemap.xml`:** remove `/orrery/` (it canonicals to `/`).
   ```diff
     <url><loc>https://observatory.geektechlive.com/</loc></url>
   - <url><loc>https://observatory.geektechlive.com/orrery/</loc></url>
     <url><loc>https://observatory.geektechlive.com/sun/</loc></url>
   ```
4. **`public/llms.txt`:** one Home line in place of Earth and Orrery (the test requires the link list to equal `indexablePaths()`), and the other three described as stops:
   ```diff
   - - [Earth](https://observatory.geektechlive.com/): a 3D globe or flat map with the ISS live, earthquakes, fires, natural events, weather alerts and the aurora oval.
   - - [Orrery](https://observatory.geektechlive.com/orrery/): a full-page 3D solar system with the planets, major moons, spacecraft, passing asteroids and tracked satellites, which you can run through time.
   + - [Observatory](https://observatory.geektechlive.com/): a full-page 3D solar system you fly through, with the planets, major moons, spacecraft, passing asteroids and tracked satellites. Each place opens its live data: Earth (quakes, fires, weather alerts, the aurora, tonight's sky), Earth orbit (the ISS and satellites), the Sun, the Moon, Mars, Near Earth and Beyond.
   ```
   Reword the Sun, Sky and Orbit lines as the pages that open the orrery at that stop, and the intro's "a 3D orrery of the solar system" as the main view.
5. **`src/lib/viewMeta.ts`** (copy for the owner to confirm; the title keeps the terms `share-meta.test.ts` pins and fits 60 characters):
   ```diff
     earth: {
       path: '/',
   -   title: 'Observatory: live ISS tracker, 3D orrery and space weather',
   -   subtitle: 'Earth watch, live NASA and NOAA feeds',
   +   title: 'Observatory: live 3D orrery, ISS tracker and space weather',
   +   subtitle: 'The solar system, with live NASA and NOAA data',
     },
     orrery: {
       path: '/orrery/',
   -   title: 'Orrery: 3D solar system with live spacecraft · Observatory',
   +   title: 'Observatory: live 3D orrery, ISS tracker and space weather',
   ```
   `index.html`'s `<title>` is pinned to `earth.title` by a test; change both. The "five distinct titles and subtitles" test becomes four. `/orrery/` keeps the earth title so a result for it does not compete with `/`.
6. **`index.html`:** description, og and twitter text say "Five views on one instrument"; rewrite them for the home as the orrery with places to fly to (`og:description` and `twitter:description` must stay equal; the shells copy the home's tags only where `renderShell` does not replace them). Share card:
   ```diff
   - <meta property="og:image" content="https://observatory.geektechlive.com/og-image.png" />
   + <meta property="og:image" content="https://observatory.geektechlive.com/og-next.png" />
   - <meta property="og:image:alt" content="Observatory: a copper globe lit by the Sun, with city lights on its night side" />
   + <meta property="og:image:alt" content="Observatory: the solar system's orbits around the live Sun, beside the name and a LIVE light" />
   ```
   and the same two lines for `twitter:image` and `twitter:image:alt`. A new file name, so link previews that cache by URL refresh. (Done at the flip, with one change, 2026-12-03: `public/og-image.png` and `public/og-orrery.png` are **kept as byte copies of the new card**, because no published share URL may 404.) Then delete the earth and orrery cards in `scripts/og-image.mjs` (make `next` the default and capture `/`), `SHELL_COPY.orrery.image`, and update `share-meta.test.ts` and the "orrery shell's share card" tests in `view-shells.test.ts`. The `/sun/`, `/sky/` and `/orbit/` shells inherit the home card.
7. **Canonicals** need no edit: `/orrery/` canonicals to `/` through the flag. Check the built shells: `grep -h 'rel="canonical"' dist/index.html dist/orrery/index.html dist/sun/index.html dist/sky/index.html dist/orbit/index.html` should print `/`, `/`, `/sun/`, `/sky/`, `/orbit/`.
8. **The poster.** Nothing to move by hand (#332): setting the switch (step 1) makes `pnpm build` write the poster into `dist/index.html` (`renderHome` in `scripts/view-shells.mjs`) and `renderShell` strip it from the other four shells. At the flip: rewrite the `renderHome` default-state unit test; check `grep -c data-next-poster dist/index.html dist/sun/index.html` prints 1 then 0 (the e2e `shell-poster.spec.ts` checks the same); then **keep the lazy `Poster` in `OpeningLayer.tsx`**: the other four shells do not carry the poster, and a visitor who lands on `/sun/` is rewritten to `/#place=sun` and `NextHome` still draws its own poster over that load (UNVERIFIED at the flip: no flipped build has been run on those paths). Consider preloading Big Shoulders 800, the poster's wordmark face (see "Tokens and fonts", "No preload"); until then the wordmark is set in Arial Narrow and swaps. The rest of the poster plan is in "The opening as built".
9. **Owner's call: a redirect for `/orrery/`.** The shell stays, so old links and bookmarks work and the app rewrites them. A `public/_redirects` line `/orrery/ / 301` would consolidate the signal harder, but UNVERIFIED here is whether Pages' 301 keeps a `#focus=…` fragment (browsers carry a fragment through a redirect whose Location has none, per RFC 9110, but it was not tried on a Pages deployment). Try it on a preview deployment before adding it.
10. **Open decision: the address after `/sun/`.** `/sun/` keeps `canonical=/sun/`, but the app rewrites its address to `/#place=sun` (the same for `/sky/` and `/orbit/`), so a link copied from the address bar is the home's and loses the Sun's own share card and title (an unfurler reads `/`). Options: (a) accept it; (b) keep the path in the address (`/sun/#tab=wind`) for the three views that have a path, so the address and the canonical agree (the map would turn round for them: the path is the place, the hash only the tab, and every other stop keeps `#place=`; two address forms to maintain); (c) point all three shells' canonicals at `/` and leave them out of the sitemap, so only the home is indexed (consistent, but gives up three landing pages). **Recommendation: (a) for the flip.** A crawler indexes the URL it fetched and the canonical, not the address after the app's `replaceState`; a copied `/#place=sun` link opens the Sun correctly; the cost is only the preview card of a shared link, and (b) is a real redesign of the address that can be done later without breaking any link (old `/sun/` links keep working either way). UNVERIFIED: that Google keeps indexing `/sun/` as its own page after the client rewrite; check Search Console a few weeks after the flip.
11. **After the flip:** `pnpm verify`, then the canonical check above, then check the home card and the orrery card in a link-preview tool (Discord, iMessage; X and LinkedIn have inspectors). **Then re-measure `/` on production** with `node scripts/perf-home.mjs slow4g 5` (#332 measured only local builds: expect first paint near 1.8 s, the head stylesheet's end plus about 80 ms, and record it in `bundle-and-loading.md`). The probe's "poster painted" mark is the DOMContentLoaded frame for a poster that is in the HTML, so read first contentful paint instead.

## Measured on the prototype

All runs at phone size with the CPU slowed 4x, on a desktop GPU. A real phone is still to be measured (#290).

- **Frame rate:** 59 to 60 fps through the whole journey, including with every layer on. The slowest single frame was 83 ms, once, during a flight.
- **Slow 4G, cold cache, iPhone 13 emulation (the prototype, not the site: the real `/` cannot paint before its head stylesheet ends, see "The opening as built"):** the poster appeared at 0.75 s, the orrery's first frame at 5.6 s, and the sweep began at 8.0 s, once the spacecraft data arrived.
- **Bundle:** the A1 lines added about 5 kB gzip to the orrery's lazy chunks. The first load grew about 25 bytes, from naming the fat-line chunk the globe and the orrery share. The fonts are 127 kB before subsetting.

## Returning home as built (#304)

Behind `?next=1`, leaving a stop for home (Back out to the solar system, Back, Esc, a click on empty space) flies the camera back out to the home view, `DEFAULT_PRESET` (the heliosphere frame); under reduced motion it is a cut. The classic `/orrery/` is as it was: its Close leaves the camera where it was (#265).

- **Where it is triggered.** `DestinationAddress` sees the chosen object go from something to nothing and calls the page's `home` prop, which is the preset chip's own path (`onPreset`), so the page's preset state, the one camera animator and `applyPreset`'s own reduced-motion cut are all reused. Nothing new draws a frame. The call waits a microtask: the page's view-inset effect refits a pristine preset at once when the panel goes, and would cut the flight short.
- **When it does not fly.** Not while an address still waits to be applied (a pick on its way). Not over a view the visitor chose (or a link applied) since the pick: the page's `preset` is null from a pick, so a non-null one means a choice, except `orbit` when the Earth orbit stop applied it itself (`openOrbit` records it as the store's `stopPreset`): that is no choice, so the camera still goes home. A chip, a link or a guide lesson that sets a preset clears the record, so its view stays.
- **Beyond** arrives at the heliosphere frame, which is home's, so its return moves nothing.
