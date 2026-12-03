# Orrery data: craft, moons, close approaches, comets, on-demand JPL

Where the orrery's bodies come from, how they are sampled, stored and drawn, and the
measurements behind each choice. The page itself (renderer, presets, labels, links, guide,
imagery) is in [orrery.md](orrery.md); satellites are in [satellites.md](satellites.md).
Decisions: [ADR 0009](../decisions/0009-horizons-sampled-in-the-refresh-job.md),
[ADR 0010](../decisions/0010-on-demand-jpl-through-one-durable-object.md).

## Spacecraft, Earth and Moon (#93)

They come from JPL Horizons, sampled by the refresh job, never on the request path.

- **The job:** `scripts/orrery-bodies.mjs`, called from `refresh-data.mjs`, asks Horizons for
  heliocentric ecliptic J2000 vectors, one request at a time with a 1 s pause and a 4-minute
  budget. Measured 2026-11-14: 32 requests in about 40 s, or 58 on the run that refetches the
  whole-mission spans.
  - It covers the 17 bodies in `src/lib/orrery/craft.ts`.
  - Each body gets a fine span, 30 days either side of now, position and velocity.
  - Each craft also gets a whole-mission span, positions only, refetched once a day. Fast
    loopers cap its step with `maxCoarseStepDays`: Parker every 3 days, because its 88-day orbit
    drew as a jagged polygon at 25-day steps.
  - A span past the ephemeris is clamped to Horizons' "No ephemeris … after/prior to" limit and
    asked again.
  - A reply naming the wrong target is rejected. **A body or moon that fails keeps the last
    payload's copy while its fine or coarse samples still cover now (#231)**: it is listed in
    `carried` with the days since its last good fetch (a server-side field; the client schema
    drops it), and the step is a warning. One with nothing to carry goes into `missing`, and
    one carried over 2 days (`CARRY_ALERT_DAYS`) is failing for good: either fails the step as
    `upstream`, so an incident opens after `UPSTREAM_THRESHOLD` runs in a row (about 3 days
    into a lasting failure), and the rest still ship. Before #231 a slow Horizons run dropped the body outright, and losing Earth
    closed the Earth frame (the Moon, L1, close approaches and every satellite) with health
    green.
  - The content contract (`src/lib/health.ts`, `scripts/check-health.mjs`) requires Earth and
    the Moon among the bodies.
  - **A reply with no data and no limit keeps Horizons' message as its reason (#150).**
    `horizonsReason` (`orrery-bodies.mjs`) drops the asterisk banners and a header line stamped
    with the answer's time, joins the rest into one line and caps it at 400 characters, keeping
    the start and the last 150. The old 160-character cut kept only the banner and header, so
    the reason 2026 VO5 failed was lost (#149; Horizons had most likely not indexed the new
    object yet, and its wording was never captured), and the time in the header changed the
    incident line every run. The no-match fixture is the answer to a made-up `DES=2099 ZZ999;`. Every Horizons step (bodies, close approaches, comets, dwarf
    planets) goes through `fetchSpan`, so all get it.
- **One KV write, value and metadata together** (`kvPutInit`'s multipart form): key
  `horizons:bodies:v1`, 419 KB (160 KB gzip) on 2026-11-14 before close passes (+~35 KB each),
  about 4 writes a day.
- **The Function streams that body through without parsing it** (10 ms of CPU).
  `/api/orrery-bodies` gets its age from the metadata via `getWithMetadata`.
  - Up to 72 h old: fresh.
  - Older or undated: degraded with `X-Error-Kind: upstream`.
  - Missing: our 503.
- **`src/lib/horizons.ts` and `src/lib/orrery/craft.ts` have no imports and use erasable syntax
  only,** because the `.mjs` job imports them under Node's type stripping (Node 26). Keep them
  that way.
- **Close passes get 10-minute samples (#230, ADR 0035).** A flyby or perijove lasts hours, and
  Hermite on daily samples misses it by thousands of km: Europa Clipper's 3 Dec 2026 Earth flyby
  drew ~660 km under the surface (Horizons: 9,609 km from the centre).
  - `src/lib/orrery/encounters.ts` finds such stretches from the samples alone: rebuild each
    sample from its two neighbours and compare. Cruising craft miss by under 80 km, passes by
    80,000–400,000 km; above 1,000 km the stretch is rough.
  - After every body and moon, the job asks for 3 days at 10 minutes (433 samples) around the
    worst sample of each rough run of 10 days or less, at most 4 a run, and ships them as the
    track's `dense` spans. Best-effort: a failure is logged ("close pass not sampled"), never
    `missing`, and the previous run's span over the same pass is kept. Overlapping windows
    from one pass (Parker at 12 h) are asked for once.
  - A longer rough run is an orbiter circling its planet every few hours (BepiColombo at
    Mercury): no dense span; the daily samples answer.
  - `stateAt` tries the dense spans first. The inspector names the 10-minute samples, and where
    only daily samples cover a rough run it drops confidence to medium and says the path may be
    off by thousands of km.
- **The client interpolates; it never extrapolates** (`src/lib/orrery/ephemeris.ts`).
  - Hermite on the fine span reproduces Horizons' own 12 h samples to within 1–15 km, away from
    close passes (above).
  - On the coarse span (marked coarse), a step that turns more than 1° round the Sun follows
    the two-body arc through both samples (Lambert, then Kepler; `keplerArc.ts`, #262). Other
    steps use Catmull-Rom. The whole-mission line adds points along any arc that turns more
    than 4°.
  - Why: near perihelion Parker sweeps up to ~137° of its orbit a day. A 3-day chord came
    within 0.4 solar radii of the Sun's centre, and Catmull-Rom put the marker 5 million km
    off. Measured against each craft's own fine span on the 2026-11-17 payload, arcs are
    better or equal for 13 of 15 craft:
    - Parker: 5.1 million km becomes 24,000 km;
    - the L1 craft, on 31–68-day steps: up to 18 million km becomes under 600,000 km;
    - Juno and Psyche are off two-body orbits (Jupiter's pull, continuous thrust). Psyche
      goes from 12,000 to 20,000 km, still invisible.
    - Parker's drawn path now comes no closer than 9.8 solar radii.
  - Outside both: "no data for this date". The craft is hidden but stays in search.
- **Earth is drawn from the same Horizons answer when it covers the date,** so the L1 craft sit
  where they should; outside it, Earth is Kepler, and the inspector says so.
- **The L1 & L2 group is off by default:** at the solar-system scale those craft sit on Earth's
  marker. The Earth frame (below) separates them, with Earth's Moon (drawn since #107), as you
  near Earth; the Earth–Moon preset turns the group on.
- **DSN `spacecraftID` is the NAIF id.** `dsnContactsById` gives the ring on a craft in contact
  and the "Only in DSN contact" filter.
- **Deep-space craft outside the view become rim markers** (`rimPoint`, `spreadRim`), kept clear
  of the time bar and of each other.
- **Heliosphere with craft is its own view (`frameView` in `three/framing.ts`):**
  - Low, 20° above the ecliptic, so north and south of the plane read as up and down.
  - Aimed at the centre of Neptune's orbit plus the deep-space craft, not at the Sun.
  - At the azimuth (of 24 tried) that puts the craft farthest from the Sun on screen relative to
    Neptune's orbit.
  - At the distance that keeps them all in view and above the time bar; the page passes the
    bar's height through `setFrameReserve`.
  - Why: from 30° up, aimed at the Sun, Voyager 1 (99 au north) projected right beside the Sun
    and read as "near the Sun". Before that, Voyager 2 (90 au south) fell below a ring-only
    frame.
  - It refits when craft arrive, when the filter changes, and when the sim date moves 180 days,
    as long as the camera hasn't been moved. With no craft data it falls back to the Sun-centred
    200 au ring.
  - Rim markers are left only for craft genuinely out of view.
- **Stalks** (`craftLayer.ts`): a craft more than 1 au off the ecliptic gets a thin line to the
  plane (dashed when south) and a cross where it lands. The classic orrery cue. They follow the
  Orbits switch.
- **Heliopause.** The ring is a faint dashed circle at 121.6 au, labelled "approx.".
  - Source: NASA/JPL date Voyager 1's crossing to Aug. 25, 2012 (2013-09-12 release), and JPL
    Horizons puts it 121.60 au from the Sun that day (`HELIOPAUSE_V1_AU`).
  - The label hides on stages under 600 px, where it ran across the planets.
- **Craft labels get priority:** craft in DSN contact and the deep-space ones rank just after the
  voice line's subject (`labelOrder`'s `boosted`). On a phone, Voyager 1's label used to lose to
  Juno's.
- **Checked against Horizons' own observer quantities on 2026-11-07:**

  | Craft     | Horizons                           | Inspector                                  |
  | --------- | ---------------------------------- | ------------------------------------------ |
  | Voyager 1 | 172.953 au, 29.75 km/s, 1438.4 min | 172.96 au, 29.8 km/s receding, 23 h 58 min |
  | Parker    | 0.9544 au, 0.16 km/s               | 0.954 au, 0.2 km/s                         |

## Major moons (#107)

They ride in the same job and payload, relative to their planets.

- The catalogue is `src/lib/orrery/moons.ts`: 14 moons of Mars, Jupiter, Saturn, Uranus and
  Neptune. It has no imports, like `craft.ts`. Each id was checked live on 2026-11-07, and period
  and semi-major axis come from Horizons' physical-data header. Charon is not in it: it travels
  with the dwarf planets (see [Charon](#charon-99)).
- The job asks `CENTER='500@<planet>'` at the coarsest step that gives 14 samples per orbit
  (`moonStepDays`): Phobos every 30 min (`stepSize` writes minutes), Io every 3 h, Enceladus,
  Miranda and Deimos every 2 h, Titan daily. Hermite stays within 100 km of Horizons for Io.
- The window is ±15 days (`MOON_WINDOW_DAYS`), shrunk for a fast moon to stay under
  `MOON_MAX_SAMPLES` (400): Phobos gets ±4 days (`moonWindowDays`).
- The moons go in a separate `moons` array (`OrreryMoonSchema`, `center` and `parent` on each),
  never in `bodies`. Zod strips unknown keys, so a client that predates moons drops them, and its
  heliocentric code never sees planet-centred vectors. That's why the key stayed
  `horizons:bodies:v1`. An old KV copy parses with `moons: []`.
- A moon that fails goes into `missing`. The health contract still requires only `bodies`.
- Cost, measured in a full dry run on 2026-11-07 with Phobos and Deimos: 58 requests in 80 s,
  and a payload of 419 KB (160 KB gzip), up from 242 KB before moons. Steady-state runs reuse
  the whole-mission spans.
- Placement is `moonScenePosition` (`src/lib/orrery/moonPlacement.ts`): an exaggerated log scale
  in planet radii as drawn, `R·(1.6 + 1.2·log10(1 + d/100,000 km))`, with `place3d`'s axes. Not
  to scale; the inspector says so (`MoonFacts.tsx`). Saturn's moons start outside its rings
  (`moonClearance`), or Enceladus would sit inside them.
- **Earth's Moon is drawn too, from data already fetched:** Moon minus Earth, both heliocentric
  from the same DE441 answer (`src/lib/orrery/moonState.ts`), placed by the Earth frame's scale
  rather than `moonScenePosition` (#92), so it shares one scale with the L1 craft and the close
  approaches. Only fine spans are used for any moon: never coarse, never extrapolated.
- **When moons show** (`moonsShown` in `three/moonLayer.ts`): with a planet focused, only its own
  moons; with none focused, a planet's once it is in view and drawn at least `MOON_SHOW_PX` (36)
  in radius. Measured on the 1440 px stage: presets draw planets at 26 px at most, a focused
  planet at 42, and focusing Mars still draws Jupiter at 42, which is why a size rule alone would
  not do. Choosing a moon in search focuses its planet. The canvas's `data-orrery-moons` and
  `data-orrery-sizes` let e2e check this.
- Craft and moon labels step off planets' drawn discs (`layoutLabels`' `discs`; #105's
  Juno-on-Jupiter nit).
- **Moon orbit lines** (`src/lib/orrery/moonOrbit.ts`): one period of the moon's own samples
  around the date, on a grid through the date so the moon is a vertex; when the window is shorter
  than a period (Iapetus), the osculating ellipse from the state now, with μ from Kepler's third
  law and Horizons' period and semi-major axis. The inspector says which. The layer writes each
  loop at unit radius into a fixed buffer and scales the line by the planet's drawn radius
  (`moonScenePosition` is linear in it), so the dot stays on its line with no geometry churn.
  Shown only with their moons, under the Orbits switch. The canvas's `data-orrery-moon-orbits`
  counts them.

## Close approaches (#92, data half)

They come from JPL CAD, placed with Horizons, plus JPL Scout and ESA NEOCC, in
`horizons:neo:v1`. `scripts/orrery-neo.mjs` runs in the refresh job right after the craft step,
so the two never ask JPL at once; CAD, Scout and Horizons share one paced queue (1 s, 2-minute
budget).

- CAD is asked for 0.05 au over now ±30 days (#136; ±10 before) with full names, then again with
  `pha=true` to mark hazardous objects (one request, no SBDB lookups). Pass explicit `YYYY-MM-DD`
  dates: `date-min=now-10` is a 400.
- **40 objects, one row each (its closest approach)** (`selectApproachesAround`): up to 25 from
  within ±10 days of now, then the rest of the month fills the other 15, each part PHAs first,
  then the closest. CAD lists about 200 objects over ±30 days (199 on 2026-11-07), so ranking the
  month alone would skip most of this week's.
- **Each object costs one Horizons request at 3 h over ±30 days, stored as two Hermite spans**
  (`splitApproachSpans`): `fine` keeps every 8th sample (daily, 61), `close` every sample within
  ±3 days of CAD's closest approach (up to 49). Why: re-interpolating the live 3 h samples, a
  daily step stays at the 1.5 km rounding floor away from the pass, but near a pass inside a
  lunar distance Earth bends the path and a 12 h step was off by up to 2,000 km (2026 VL5 at
  0.14 LD); daily-only was off by 33,000 km for 2026 TP128. A uniform 3 h step over ±30 days
  would be about 35 KB per object. `asteroidState` uses `close` where it covers the date, else
  `fine`; `approachPathTimes` draws the chosen pass from both. Copies written before #136 parse
  with `close: null`.
- **A pass inside 0.001 au gets a third span, `closest` (#142):** 10-minute samples over ±6 h of
  CAD's closest approach (73), one more Horizons request each, made after every object is placed
  so a spent budget never costs a placement (a failure is a `missing` warning). Such a pass lasts
  minutes. Measured on 2026 TP128 (7,490 km from Earth's centre, CAD) against Horizons' 1-minute
  geocentric vectors over ±3 h: the 3 h span drew its closest at 6,982 km
  (`closestApproachFromSamples`, −6.8%) and up to 3,855 km off (17% of the distance, worst just
  before closest approach); the 10-minute span draws 7,490.0 km at closest and at most 17 km
  off (0.19%). A 15-minute step was 52 km (0.5%). The 1-minute vectors' own minimum, 7,502 km,
  is a grid row 21 s before CAD's time; at 21.5 km/s that miss adds about 14 km, so
  Horizons and CAD agree. Eight passes in the 2026-11-12 payload were inside 0.001 au, so about
  eight more requests a run. `asteroidState`, `approachPathTimes` and
  `closestApproachFromSamples` use the finest span that covers the date (`orrery-closest-span.test.ts`,
  on a recorded TP128 fixture). The KV key stays `horizons:neo:v1`: the field is added, and
  copies written before #142 parse with `closest: null`.
- **Naming a small body (`src/lib/orrery/closeApproach.ts`):** a numbered asteroid is `'433;'`, a
  provisional one `'DES=2026 UE2;'`. `DES=433;` returns 248370 (2005 QN173), checked live
  2026-11-07, so `targetMatchesDesignation` checks every answer's target name; a mismatch goes
  into `missing`. `fetchSpan` in `orrery-bodies.mjs` takes the command and that check.
- **ESA NEOCC** flat files (`neo.ssa.esa.int/PSDB-portlet/download?file=esa_risk_list` and
  `esa_upcoming_close_app`) are pipe tables; NEOCC writes `2026VZ3` where JPL writes `2026 VZ3`
  (`neoccDesignation`). The payload keeps the risk list's top 50 by Palermo scale plus any placed
  object on it (`riskListed`), and all upcoming approaches.
- A CAD failure fails the step, judged by the KV copy's age (36 h). Scout, NEOCC, the PHA filter
  or a single asteroid failing ships as a warning listed in `missing`.
- Measured in a live dry run on 2026-11-07 (#136): 43 JPL requests in 67 s, 39 of 40 placed
  (2026 VO5 failed; most likely Horizons had not indexed it yet, see #149), 414 KB
  (139 KB gzip). Before #136: 28 requests, 38 s, 25 objects, 391 KB (132 KB gzip).
- `/api/orrery-neo` streams it through like `/api/orrery-bodies` (both use
  `functions/api/_kvBody.ts`), degraded past 36 h. `useOrreryNeo` fetches it, through
  `useNearEarth` on the orrery page.

## The Earth frame (#92, renderer half)

An inset around Earth (`src/lib/orrery/earthFrame.ts`, `three/earthNeighbourhood.ts`). At
`place3d`'s scale a 0.05 au pass sits on Earth's dot, so near Earth distances use their own
scale, in Earth radii: true out to GEO (6.6, for the satellites of #98), then
`GEO + 4·log10(d/GEO)` beyond. The Moon lands near 10.5, L1 and L2 near 12.8, a 0.05 au pass
near 15.6. Direction is kept; not to scale beyond GEO, and the inspector says so.

- **Once open, Earth is drawn at the frame's unit** (`EARTH_FRAME_UNIT`, 0.0085 scene units per
  Earth radius) and the other bodies shrink to their px floor. The first version drew the frame
  at Earth's exaggerated radius (0.048): a 0.05 au pass then landed beyond Venus, which was drawn
  huge beside it. Now the whole neighbourhood (0.1 au is 0.145 units) stays inside half the way
  to Venus at its closest (0.31).
- **When it opens** (`earthFrameBlend`): by the camera's distance to Earth in frame units,
  log-linear from 620 (closed) to 110 (open), times the target's distance (open within 18 units,
  closed past 30). Focusing Mars or Venus never opens it. The camera range matches Earth's
  exaggerated radius over the unit, so Earth keeps its px size while it opens. The Inner preset
  sits near 965 (closed). Closed in the proportional mode and whenever Horizons' Earth doesn't
  cover the date (the Kepler Earth is the Earth–Moon barycentre, about 4,700 km off).
- **What lives in it:** Earth's Moon (`moonLayer`'s `placementFor`), any craft within 0.1 au of
  Earth (`CraftLayer.placeNear`: the L1/L2 ones, Europa Clipper on its flyby), the close
  approaches (`AsteroidLayer`: amber, red for PHAs, the chosen one's sampled pass), the Sun–Earth
  line and an L1 marker. One scale for all of them, so Moon < L1 < a 0.05 au pass holds on
  screen.
- **Asteroids** are Hermite on their Horizons samples minus Horizons' Earth
  (`src/lib/orrery/asteroids.ts`), never extrapolated. On the live payload of 2026-11-07 the
  samples find CAD's closest approach within 30 minutes and 2% for all four objects tested, and
  the range rate flips sign at it (`orrery-asteroids.test.ts`). On the #136 dry-run payload (39
  objects) the time was within 0.7 min for all, and the distance within 1% for all but 2026
  TP128, which passed 7,490 km from Earth's centre (about 1,100 km up): 6.8% off, because that
  pass takes minutes and the samples are 3 h apart. Since #142 such passes carry a 10-minute
  span and draw within 0.2% (see the close approaches above).
- **The Earth–Moon/L1 preset** (`earthPresetView`) aims at Earth from beside the Sun–Earth line,
  so L1 and L2 sit to either side, 13.5 frame units held above the time bar, and follows Earth.
  Focusing Earth uses its distance; a close approach, L1 or an L1/L2 craft is focused from 40
  frame units, with the frame forced open for the flight's target (`placeEarthFrame(true)`).
- **Controls** (`NeoControls.tsx`): closest approach within a day, a week or 30 days (#136; the
  default, and everything at today's date, since the payload covers ±30 days; scrubbed away from
  today it still means 30 days of the date shown), hazardous only, ESA risk list only, each
  explained in place; JPL Scout's unconfirmed objects with NEO score and sky uncertainty (no
  position: too new for an orbit); and the Space weather switch for the Sun–Earth line and L1.
- **Inspector** (`NearFacts.tsx`): an approach's CAD distance with its 3-sigma range, where it is
  now, size (from H for albedo 0.25–0.05 when JPL has no diameter), ESA's view, and spec Part
  12's four terms kept apart (passes near Earth, potentially hazardous, modelled impact chance as
  a model output, confirmed impact: always no). L1: the solar wind from `useSolarWind`, the
  transit time from L1 at that speed, and the next CME's ETA from `useCme` (an arrival time
  only: ENLIL gives no position).
- Canvas data for e2e: `data-orrery-earth-frame` (0 to 1), `-asteroids`, `-asteroid-path`,
  `-l1`. `e2e/orrery-earth-frame.spec.ts` mocks the payload along `moonPayload.ts`'s Earth
  (`neoPayload.ts`); the soak (`e2e/orrery-soak.spec.ts`, run by hand) cycles through the Earth–Moon
  preset.

## Comets and interstellar objects (#99, data half)

They are `horizons:smallbodies:v1`. `scripts/orrery-smallbodies.mjs` runs in the refresh job
after the close-approach step, through the same kind of paced JPL queue (1 s, 90 s budget).

- **Which comets:** SBDB Query for comets within a year of perihelion, inside 5 au, at full
  precision (`sbdbCometQueryUrl`), then the twelve JPL's own magnitude law makes brightest
  tonight, T = M1 + 5 log Δ + K1 log r, down to 18 (`selectComets`). A cut at 15 left two comets
  on 2026-11-07. Split-comet fragments (`240P-B`) and the interstellar objects are left out.
- **The interstellar objects** are `INTERSTELLAR` in `src/lib/orrery/smallBodies.ts`: 1I
  (`A/2017 U1`, filed as an asteroid), 2I (`C/2019 Q4`), 3I (`C/2025 N1`). Each also gets a long
  span from three years before perihelion to five years ahead, positions only, reused for a day.
  The steps (5, 10 and 5 days) keep Catmull-Rom within 0.0028 au of the path at 1I's perihelion,
  under 1,000 km for 2I and 3I.
- **Naming them to Horizons (checked live 2026-11-07):** a bare SPK-ID is refused ("out of
  bounds"); `DES=<SPK-ID>;` lists every apparition of a periodic comet instead of answering;
  `DES=<SPK-ID>;CAP;NOFRAG` works for comets but searches comets only, so 1I is asked
  `DES=50788063;`. Every answer's target name is checked (`targetMatchesSmallBody`).
- **Elements and provenance come from the same answer's header** (`parseSmallBodyHeader` in
  `horizons.ts`): osculating elements, M1/k1 (or 1I's H), the solution and its data arc. Outside
  the arc the path is extrapolated. When Horizons fails, a comet keeps SBDB's elements
  (`elementsSource`).
- **Two-body is only a fallback.** `src/lib/orrery/conic.ts` holds the one Kepler solver for
  every shape (#99 item 1): elliptic by Newton from E₀ = M below e = 0.8, else π; hyperbolic
  (M = e sinh H − H); Barker's equation for e = 1 exactly. It has no imports, so the job uses
  it too, and `kepler.ts` re-exports it for the planets. Near e = 1 the equations and positions
  are written so nothing cancels, so an orbit on e = 1 ± δ slides into the parabola in
  proportion to δ down to δ = 1e-12 (`orrery-kepler-solvers.test.ts`); the old 1e-9 parabolic
  band was off by up to 26 km at its edge for q = 0.5 au, and 234 km for q = 5 au 55 years
  from perihelion.
- **How far two-body holds** (`orrery-smallbodies-horizons.test.ts`, on the production payload
  of 2026-11-12, against its own Horizons samples, from each object's osculating elements):
  1I within 10,000 km over ±30 days of its epoch (worst 5,697 km), 2I 2,500 km over ±60 days
  (1,621), 3I 5,000 km over ±60 days (3,275), and the periodic comet P/2026 T1 2,500 km over
  its whole fine span, −6 to +54 days (1,412). A year from the epoch all three visitors are over 100,000 km
  off, and 161P, whose elements are from 2021, was 5.2 million km off. So the conic draws
  lines and cross-checks the samples; it never places a marker outside the spans.
- **v∞ is for the visitors only:** 26.4, 32.3 and 58.0 km/s. A comet's osculating e can be just
  over 1 (C/2024 T5, 1.0022) while it is still bound.
- Measured in a live dry run on 2026-11-07: 19 JPL requests in 26 s, all 15 placed, 164 KB (72
  KB gzip). One KV write a run.
- `/api/orrery-smallbodies` streams it through `_kvBody.ts`, degraded past 72 h. Health requires
  a non-empty `interstellar` list, since comets can be few. `useOrrerySmallBodies` fetches it
  for the orrery (below); the Tonight panel reads its own slice, `/api/comets-tonight` (below).
  Two KV writes a run since #135: the body and that slice.
- **In the orrery (#99, drawing half):**
  - **Switches:** "Comets & interstellar" in the controls (`SmallBodyControls.tsx`), Comets and
    Interstellar objects, both off at first. The payload (72 KB gzip) is fetched only once a
    switch or a link asks (`useOrrerySmallBodies({ enabled })`, `useSmallBodies.ts`), so a plain
    visit to the orrery fetches nothing new. Once loaded, the objects are in the Find box.
  - **Marker from the samples only** (`smallBodyState` in `smallBodyView.ts`): the fine span
    (±30 days, `FINE_WINDOW_DAYS`), then for 1I/2I/3I the coarse span. Outside them the marker
    and its line are hidden; the conic never places a position.
  - **Lines** (`smallBodyLayer.ts`): an interstellar object's coarse positions, every one (1I
    has about 1,300). A comet's orbit from its elements (`conicPath` in `conic.ts`), sampled in
    true anomaly, closed for an ellipse whose aphelion is inside the cut, else the arc inside
    it. The cut is max(8 au, 2q, 1.25 × the farthest fine sample) (`pathCutAu`). Elements years
    from their epoch (161P's are from 2021) can leave the line visibly off the marker.
  - **Size:** 3 px floor, `PX_CEILING.smallBody` 5 px, under the Sun's 10 px floor (#195).
  - **Colours:** comets in the hydro lane's pale blue, interstellar objects in the "Space
    objects" violet that a looked-up object also uses.
  - **Inspector** (`SmallBodyFacts.tsx`): only what the payload carries. Eccentricity for all;
    "hyperbolic", v∞ and the discovery date for 1I/2I/3I only. The solution, and whether the
    date shown lies inside the data arc it is fitted to (`solutionAt`, whole UTC days).
  - **Keys and links:** `sbc:<SPK-ID>` (`smallBodyKey`), not the payload's `sb:` id: close
    approaches are `sb:<designation or number>` (`scripts/orrery-neo.mjs`) and the renderer
    looks them up first, so a shared prefix could hide a comet. A link to an `sbc:` key the
    catalog lacks asks for the payload, waits for it, switches the object's group on and
    opens it (`useOrreryLink.ts`); no other key triggers that fetch.
  - **Drawn once:** a JPL lookup of the same object (`lookup:<SPK-ID>`, #145) hides its own
    marker, line and label while the payload's copy is drawn, and its key follows that copy.
    A close approach of the same object does the same (#216, below).
- **"Comets tonight" in the Tonight panel (#99)** is our stand-in for JPL's missing sb_obs
  (`CometsTonight.tsx`, `src/lib/sky/`). It is fetched only once the user shares a location,
  from our own API, so the location goes nowhere new.
  - **Its own slice (#135, [ADR 0025](../decisions/0025-tonight-comets-are-a-slice.md)):**
    `scripts/comets-tonight.mjs` cuts it from the comet body in the same refresh step, so it costs
    no JPL request: only the bodies with a magnitude law, each span cut to a day before the refresh
    through a week after (bracketing samples kept; coarse samples only where the fine span does not
    cover the week). KV `horizons:comets-tonight:v2` (v1 before #99 item 4), written only with the body it came from;
    `functions/api/comets-tonight.ts` streams it through `_kvBody.ts`, degraded past 72 h. Health
    contract `comets-tonight` (a non-empty list, not a headline source) and a probe in
    `scripts/check-health.mjs`. Measured on the production payload of 2026-11-12: 12,690 bytes
    (5,083 gzip) against the full body's 164,424 (71,878 gzip), 14 bodies with 10 daily samples
    each. A unit test checks the panel's answers from the slice equal those from the full body
    for every night from the refresh to four days on; `tests/e2e/orrery-dwarfs.spec.ts` checks the
    panel never asks for `/api/orrery-smallbodies`. If refreshes fail for days and tonight's dark
    ends past the slice's `window.toJd`, the panel says the comet data is out of date instead of
    "no comet is up".
  - `topocentric.ts`: the Hermite span minus JPL Table 1's Earth–Moon barycentre, corrected for
    light time, turned to the equator of J2000, precessed to the date (IAU 1976), turned with
    Earth by mean sidereal time, then seen from the observer on WGS84 through east-north-up, so
    parallax is exact. Nutation, aberration and refraction are left out. Against Horizons'
    observer table for C/2024 T5 from Kitt Peak (`fixtures/tonight/`): RA/Dec within 0.001°,
    altitude and azimuth within 0.008°.
  - `cometsTonight.ts` samples the dark window from now (Sun below −18°, `darkWindow`) every 10
    minutes, keeps each object's highest point above 10°, and rates JPL's law there: naked eye to
    6, binoculars to 9, small telescope to 12, an 8-inch to 14 (`FAINTEST_LISTED`). Those limits
    are an observers' rule of thumb, set a magnitude or two brighter than for stars because a
    comet's light is spread out. Fainter comets aren't listed; the brightest of them is named in
    the empty state.
    1I has no magnitude law (only H) and is skipped.
  - On 2026-11-07 the brightest were C/2024 T5 (13.3) and C/2026 A2 (13.9), both 8-inch objects:
    a quiet month.

## Bright asteroids (#99 item 4, [ADR 0032](../decisions/0032-bright-asteroids-ride-the-tonight-slice.md))

The Tonight list is "Comets and asteroids tonight", and the orrery has a "Bright asteroids"
switch (off at first). Owner's decisions, 2026-11-12: forecast V 11 or brighter, at most 10
listed; nautical dark (Sun below -12°) for asteroids; no near-Earth flybys; the note says
only that brightness is an estimate from JPL's H and G, with G = 0.15 where JPL has none.

- **Job:** the last part of the comets step (`buildAsteroids` in `scripts/orrery-smallbodies.mjs`),
  after 1I-3I in the same one-at-a-time JPL queue, so a spent budget cuts asteroids and never
  comets. One SBDB query (`sb-kind=a`, `H<8`, `a<5.5`, 129 rows on 2026-11-12), ranked by the
  H,G law (`asteroidMagnitude` in `smallBodies.ts`, IAU system, Bowell et al. 1989; matches
  Horizons' APmag for Vesta, 6.927 on 2026-11-12, to 0.01), V 11.5 or brighter on the refresh
  day, at most 14 (`MAX_ASTEROIDS`, all 14 were used). Each gets one Horizons request, daily
  ±30 days with velocities, target name asserted (`4 Vesta (A807 FA)`). A failure of any kind
  goes into `missing`; the step still ships.
- **Where they live:** only in the Tonight slice, `asteroids` (id, SPK-ID, name, H, G,
  `gAssumed`, elements, a week of fine samples). Not in `horizons:smallbodies:v1` (ADR 0023).
  Health contract `comets-tonight` also needs a non-empty `asteroids`; so does the probe.
- **Measured live, 2026-11-12:** 15 JPL requests (1 query, 14 Horizons) in about 22.5 s,
  one at a time; the whole step 44.7 s (31 requests) with the interstellar long spans reused,
  as in production. A cold dry run (no previous copy) took 49 s and 34 requests. KV writes:
  still two a run (the same two keys). Slice 27,391 bytes, 11,138 gzip (asteroids 14,689 raw);
  it was about 5 KB gzip. Entry gzip unchanged at 152.9 kB; `OrreryPage` 34.1 to 34.3 kB gzip.
- **Panel:** `src/lib/sky/asteroidsTonight.ts`: 10-minute samples inside the nautical window;
  "above 10° from X to Y" is the first and last sample of the stretch above 10° (refraction
  ignored, no rise or set claimed); magnitude at the highest sample from H, G and the phase
  angle (`topocentric` now returns `earthSun`). Point-source reach limits: 6.5, 10, 13. The
  comets use the -18° window and the asteroids the -12° one, separately, so a night with no
  astronomical dark still lists asteroids.
- **Orrery:** group `asteroids` (orange, the thermal lane; the geophysical gold was too close to the close approaches' amber), keys `sbc:<SPK-ID>`, markers on
  the slice's daily samples only (hidden outside the week), orbit line from the elements.
  Ceres is left out of the group: the dwarf planets draw it under the same key. The inspector
  adds H and, once the visitor has shared a real location in the Sky view, "From your location
  tonight: above 10° 21:40–04:10, highest 52° S" (real time, not the orrery clock; no line if
  the samples do not reach tonight).

## Sky view for one object (#99 item 5, [ADR 0033](../decisions/0033-sky-view-address-is-the-state.md))

An alt-az dome for one comet or bright asteroid: `SkyViewPanel` at the top of `SkyConsoleRest`
(below the fold, so in the lazy Sky chunk). It renders nothing until the address names a target.

- **Link:** `/sky/#target=sbc:<SPK-ID>[&t=<ISO UTC>]` (ADR 0036; the old `#sky?target=…` is rewritten), parsed and written by
  `src/lib/sky/skyLink.ts`. `target` is the orrery's key (`sbc:`; the Tonight slice's own ids
  are `sb:<SPK-ID>`, and `sb:` in the orrery means a close approach). `t` is a moment; no `t`
  means live. `useHashView` keeps exactly these two params while the Sky console is open
  (`OWN_PARAMS`), as it does the orrery's. The panel reads the address (`useSkyLink`), so a
  Tonight row (a plain `<a href>`), the orrery's inspector button and a pasted link all work.
- **Time:** from a Tonight row, real time. From the orrery's "See it in your sky", the orrery
  clock's moment at the press, in `t` (omitted when the clock runs at real time,
  `clockIsLive`); the view is then fixed at that moment and says "the sky at the orrery's
  clock". Its **Now** button drops `t`; it does not move the orrery clock.
- **Opened from the orrery:** the button calls `openSkyView`, which pushes the address with
  `history.state = { skyFrom: 'orrery' }` and sends `hashchange` by hand (`pushState` sends
  none). The heading then says "the sky at the orrery's time when you opened this", in local
  time and UTC; a pasted link with `t` (no mark) says "the sky at <time>", and a live view
  "the sky now". The button shows only for an object the Tonight slice holds (the slice is
  fetched, about 11 kB, once a small body is selected); otherwise the inspector says why.
- **Focus:** opening moves focus to the view's heading; Close returns it to the link that opened
  it if that still exists, else to the selected console tab.
- **Coverage rule:** one rule for the track, the hour rows and the marker: `topocentric` places
  the object (the fine span, then the coarse one, as `stateAt` does) or it does not. The track
  is sampled every 10 minutes over the night and is "partial" if any sample has no position.
- **Data:** the Tonight slice only (`useCometsTonight`, about 11 kB gzip), so a target not in it
  (a close approach, a planet, anything past the slice's week) is reported, not drawn. Samples
  are the fine span (the coarse one where there is no fine); a night they do not cover draws
  nothing and says "never extrapolated", a night they cover in part is drawn for that part.
- **Location:** the visitor's shared real location (`!isFallback`); without it the panel
  explains and offers "Use my location". The view itself calls nothing with it, but the Tonight panel on the same console sends a shared
  location to Open-Meteo for cloud cover, and the ask says so.
- **Drawing:** zenith at the centre, horizon on the rim, **north up, east on the left**
  (owner, 2026-11-12). `domePoint` is the one projection. The TickRing is only the bezel; its
  clockwise angles are never used to place anything. Labels are HTML in percent (the SVG draws
  shapes only), so the 11 px floor holds. The track is the object above the horizon at
  10-minute samples, with hour marks. The twilight band is the night from sunset to sunrise in
  civil, nautical, astronomical and dark stretches, as luminance. The track is the thermal lane
  (asteroid) or the space lane (comet); the marker is bone, never cyan or red.
- **Text equivalent:** the image's `aria-label`, the "Above 10° …, highest …" line, the
  moment's altitude, and an "Hour by hour" list (time, altitude and compass point or "below
  the horizon", darkness).
- **Code:** `src/lib/sky/track.ts` has no satellite.js. `collectRuns` is the segmentation
  loop `lib/orbit/passes.ts` used to hold inline; `passes.ts` and `skyRun` both use it, with
  `iss-passes.test.ts` and `sky-asteroids-tonight.test.ts` as regression gates. Orrery code
  never imports `passes.ts`.
- **Measured (2026-11-12):** first load +53 B gzip (152,907 to 152,960; the `OWN_PARAMS` change in
  `useHashView`); `SkyConsoleRest` 5.2 to 8.3 kB gzip (JS), its CSS 2.0 to 2.7 kB; the shared
  `track` chunk 6.2 kB and `skyLink` 1.4 kB gzip, loaded with the lazy Sky and orrery chunks;
  `OrreryPage` +68 B.

## Dwarf planets (#99 item 8)

Pluto, Ceres, Eris, Makemake and Haumea, in `horizons:dwarfs:v1` (`/api/orrery-dwarfs`), a key
of their own. Owner's call, 2026-11-12: a "Dwarf planets" switch, off at first, and never in
`/api/orrery-bodies`, which every orrery visit loads.

- **Why a key of their own** ([ADR 0023](../decisions/0023-optional-orrery-data-has-its-own-key.md)):
  the first build put them in the comets' `/api/orrery-smallbodies`, which the Tonight panel
  then also loaded every 30 minutes once a location was shared (it reads its own slice since
  #135). That would have taken every Tonight
  visitor from 71.9 KB to 129.7 KB gzip. Measured in dry runs on 2026-11-12 after the split: the
  comets' payload is 164,428 bytes (71,885 gzip) with no `dwarfs`, the dwarf planets' 131,265
  (58,775 gzip). `tests/e2e/orrery-dwarfs.spec.ts` checks the Tonight panel never asks for them
  and the switch never asks for the comets.
- **Served** like the other orrery bodies: `functions/api/orrery-dwarfs.ts` streams the KV body
  through `_kvBody.ts` unparsed, degraded (`X-Data-Source: kv-backup`, `X-Error-Kind`) past 72 h,
  503 until the first write. Health contract `orrery-dwarfs` (a non-empty list, not a headline
  source: no view always fetches it, ADR 0018) and a probe in `scripts/check-health.mjs`.
- **Asking Horizons** (`src/lib/orrery/dwarfs.ts`, no imports, so the job uses it): `'9'` for
  Pluto's system barycentre (DE441, "Pluto Barycenter (9)"), `'1;'`, `'136199;'`, `'136472;'` and
  `'136108;'` for the others; never `DES=`. Every answer's target name is asserted exactly.
  Positions only, at 6 decimals (`toSpan`'s `decimals`).
- **Coverage, checked live 2026-11-12:** '9' covers 3000 BC to 3000 AD, so Pluto's span is asked
  from 3005 BC to 3006 AD, past both ends of the clock. Ceres, Eris, Makemake and Haumea answer
  "No ephemeris ... prior to A.D. 1599-DEC-11" and "after A.D. 2501-JAN-01", so they are asked
  for 1600-01-01 to 2500-12-31. Outside that their marker hides, their orbit stays, and the stage
  says so (`dwarfNotice`, with the years read from the span itself, rounded to decades: Ceres's
  last sample is 2500-11-18, the others' 2499-11-23).
- **Steps:** 1826 days; 120 for Ceres. Catmull-Rom against Horizons' own positions halfway
  between samples, around each body's perihelion (`tests/unit/fixtures/dwarfs/`): worst
  0.0046 au for Pluto, 0.0047 Ceres, 0.0037 Eris, 0.0037 Makemake, 0.0041 Haumea (limit 0.01).
- **Measured** in a local dry run (`--only=orrery-dwarfs --dwarfs-out=…`), one
  request at a time, 2026-11-12: 5 requests in 11 s; Pluto 1,203 rows, Ceres 2,743, the other
  three 181 each; 131,315 bytes, 58,813 gzip.
- **In the refresh job:** their own step (`scripts/orrery-dwarfs.mjs`, 60 s budget within the job's
  deadline), after the comet step and never beside it. Spans are reused for a day (`coarseFetchedAt`), decided per
  body, so the first run after this landed fetched them. A body that fails keeps its last span and
  is listed in `missing`, and the next run asks for it again rather than a day later. Until that first production run the key is empty, the endpoint answers
  503, and the switch says there is no dwarf-planet data yet.
- **The line** is the closed two-body orbit from SBDB's osculating elements (`conicPath`,
  `full-prec=1`, fetched 2026-11-12; Pluto's are orbit 1 at 2016-07-19, the rest 2026-06-09). It
  holds the shape, not the position along it: measured on the real spans, the worst gap from a
  sample to its line is 0.63 au for Pluto (2836 BC), 0.37 Eris, 0.22 Makemake, 0.21 Haumea, 0.07
  Ceres, and even within a century of the epoch the outer four reach 0.16 to 0.24 au
  (likely cause, not checked: heliocentric osculating elements of a distant body wobble with
  Jupiter). The marker always comes from the span. The design's estimate of 0.16 au for Pluto did not hold.
- **Drawing** (`dwarfView.ts`, `smallBodyLayer.ts` as a third group): 4 px floor,
  `PX_CEILING.dwarf` 6 px, under the Sun's 10 px; pale rose `--dwarf` (`oklch(0.8 0.09 345)`,
  `DWARF_HEX`), neither spacecraft cyan nor hazard red. Real-GPU shots at 1920x1080 with the
  real spans: all five drawn at 4 px against a Sun of 10 px (whole system) to 16 px (Pluto
  selected).
- **Pluto is the barycentre**, 2,131 km from Pluto's centre on 2026-01-01 (Horizons, 999 from
  500@9): far below a pixel. The inspector says so.
- **Keys and links:** `sbc:<SBDB SPK-ID>` like the comets (Pluto 20134340, Ceres 20000001), so a
  JPL lookup of one is drawn once. A link to one, or `focus=pluto` (any of the five names), asks
  for `/api/orrery-dwarfs` alone (`isDwarfFocus`) and waits for it.
- **Charon** has its own section below.

## Charon (#99)

Pluto's moon, in the dwarf planets' payload (`charon` in `horizons:dwarfs:v1`), under the same
switch. Not in the moon layer: that types a parent as a planet and sizes a moon from the
planet's drawn radius, while Pluto is a px-clamped small-body marker; and moon spans ship in
`/api/orrery-bodies`, which every visit loads.

- **Asked** as `'901'` with `CENTER='500@9'`, the Pluto system's barycentre, because Pluto's
  marker is that barycentre: Charon's drawn place is the marker plus this vector, with no other
  term. From Pluto (999) it would need Pluto's own 2,131 km offset as well. The target name is
  asserted exactly ("Charon (901)"); a wrong answer goes in `missing` and never fails the step.
- **Coverage, checked live 2026-11-12:** plu060 answers "No ephemeris ... prior to A.D.
  1800-JAN-03" and has data to 2199-12-29 (`CHARON.ephemerisFrom`/`To` in `dwarfs.ts`).
- **Only a window around each refresh ships**, not 1800 to 2199: the moons' window and step
  (`moonWindowDays`, `moonStepDays`: ±15 days at 6 h, 25 samples an orbit of 6.387 days), with
  velocities for the Hermite interpolation. The whole window at 6 h is about 584,000 rows;
  asked directly, Horizons refuses it: "Output length exceeded, 337180 times requested, max. is
  90000" (its own count, which does not match the rows; not explained). Positions-only at 14 samples an orbit would still be about 320,000 rows, several MB.
  Outside the window Charon is hidden, never extrapolated, and the stage and inspector give
  the sample days and JPL's 1800 to 2199.
- **Reused** with the dwarf planets' spans for a day (so the window sits around the last daily
  fetch, at worst about 14 days ahead), but refetched inside the day once fewer than 7 days of
  samples remain ahead (`CHARON_MIN_DAYS_AHEAD`); one that fails keeps its last copy.
- **The notice** names Charon only with Pluto or Charon chosen, when it would otherwise show.
- **Measured** in a local dry run, 2026-11-12: 6 requests in 11 s; Charon 121 rows (2026-10-28 to
  2026-11-27), 9,127 bytes, 17,461 to 17,467 km from the barycentre; the payload 140,402 bytes
  (62,008 gzip), up from 131,315 (58,813).
- **Drawn** (`smallBodyLayer.placeMoons`, after the dwarfs' px clamp) only with the switch on, a
  sample covering the date, and Pluto or Charon focused (`dwarfMoonShown`). At the scene's
  scale it is sub-pixel from Pluto at any zoom, so the pair is drawn to Pluto's own scale
  (`toScaleMoonPosition`, linear): Charon about 14.7 of Pluto's radii (1,188.3 km) from the
  marker, sized 606/1188.3 of it, then clamped to 3-5 px (`DWARF_MOON_MIN_PX`,
  `PX_CEILING.dwarfMoon`), under the dwarf planets' 6 and the Sun's 10. With Pluto at 4 to 6 px
  that is 59 to 88 px out. Not the moons' log scale: one moon needs no compression, and linear
  keeps the true ratio. No orbit loop. The inspector says the pair is magnified and that
  Pluto itself sits about 2,100 km from the marker.
- **Focus:** the camera frames the barycentre (`position` answers Pluto's marker), so it does
  not chase Charon round a 6-day orbit and can fly there before Charon shows.
- **Key:** `sbc:901` (its SPK ID), or `focus=charon`; `isDwarfFocus` claims both. Numbered
  asteroids' SPK-IDs are 20000000 + n, so asteroid 901 Brunsia is `sbc:20000901`.

## On-demand JPL (#100)

A visitor's search goes through one Durable Object, `JplQueue`, in its own Worker
(`workers/jpl-queue/`, deployed as `observatory-jpl-queue`). It reaches JPL only through it, one
request at a time, as JPL's Fair Use asks ("only one API request at a time"). `/api/planets`,
`/api/sentry` and `/api/fireball` never call JPL: the refresh job builds them into KV (#146,
[ADR 0029](../decisions/0029-jpl-feeds-built-by-the-job.md)).

- **Why a separate Worker:** Pages can't host one. "You cannot create and deploy a Durable Object
  within a Pages project", and a Pages binding "require[s] the `script_name` key"
  (developers.cloudflare.com/pages/functions/wrangler-configuration, read 2026-11-07).
- **Free plan:** "Durable Objects are available both on Workers Free and Workers Paid plans", but
  on Free "Only Durable Objects with SQLite storage backend" (durable-objects/platform/pricing),
  hence `new_sqlite_classes`. Limits: 100,000 requests a day and 13,000 GB-s a day; duration is
  wall time at 128 MB, "shared across all requests active on an Object at once". One instance
  (`idFromName('jpl')`) awake all day is 11,059 GB-s, so it can't run out of duration.
- **The queue** (`queue.ts`): an explicit promise chain, because a Durable Object takes the next
  request while one awaits its fetch. 1 s between starts, 8 waiting at most (then 503 with
  `Retry-After`, `X-Queue: full`), 2,000 JPL requests a UTC day in two shares, 1,400 for lookups
  and 600 for trajectories (`budget.ts`, one storage row a UTC day per share, the lookup row
  `budget:<day>` and the trajectory row `budget:trajectory:<day>`. The first take after a start
  lists the share's rows and deletes every earlier day, since an eviction forgets yesterday's key
  (#225); this is best-effort, so a storage error there never fails the request. A spent share
  is 503 until midnight with `X-Queue: budget` and `X-Queue-Share`). `fetchJpl` allows only `ssd.jpl.nasa.gov` and
  `ssd-api.jpl.nasa.gov`, gives each attempt 15 s, and retries 503/429 twice (2 s, 5 s, or a
  `Retry-After` up to 10 s). `workers_dev` and preview URLs are off: only a binding reaches it.
  The DO answers 200 with JPL's status in `X-Jpl-Status`.
- **`/api/lookup?q=`** reads SBDB (`sstr=`): one object, a list (HTTP 300), or "not found".
  `parseLookupQuery` normalises the text (it is the cache key) and allows one trailing `*` after
  three characters. **`/api/trajectory?id=sb:<SPK-ID>&start=&end=&step=`** (`step` is `<n>m`,
  `<n>h` or `<n>d`, at least `10m` since #215) looks the SPK-ID up
  in SBDB (cached a week), asks Horizons for vectors (`DES=<SPK-ID>;` for an asteroid,
  `DES=<SPK-ID>;CAP;NOFRAG` for a comet, checked live 2026-11-07 on Eros, Apophis and 3I), checks
  the target name and the sample count, and caps a span at 600 samples between 1900 and 2100.
  Both cache a day with the Cache API.
- **Only the orrery's own spans (#223).** Each new (SPK-ID, start, end, step) is a cache miss and
  a Horizons request against the 2,000 a day, so `/api/trajectory` answers 400 to any span but a
  2-day span `lookupSpan` builds or a dense 10-minute span from an interior 2-day sample
  (`isLookupSpan` in `src/lib/orrery/lookupSpan.ts`, which builds both for the orrery too), and to
  an SPK-ID with a leading zero. Per object that is 608 grid spans and 37,059 dense ones across
  1900–2100 (`jpl-trajectory-span.test.ts`), where any start, end and step was a key before (over
  40 million with whole-day steps alone). It does not close the budget: the dense spans and the
  open-ended SPK-IDs (and `/api/lookup`'s free text, a key per spelling by design) still allow
  more than 2,000 misses a day. The Function's in-isolate limit is 60 `/api/` requests a minute per IP
  (`functions/_middleware.ts`; the zone's Rate Limiting rule is the real boundary); against a queue that serves one a second, one IP at that limit
  spends the 2,000 in about 33 minutes, which is why trajectories have their own share (below).
- **Shares of the day (#223, ADR 0010 addendum).** `askJpl(ns, url, share)` puts `share` in the
  queue body: `lookup` from `/api/lookup`, `trajectory` from `/api/trajectory` for its Horizons
  request and for the SBDB read it makes first. Only a Function reaches the queue, so a visitor
  never picks. No `share` counts as a lookup (so the Worker may be deployed before Pages); an
  unknown one is a 400. A spent share reaches the client as `upstreamError`: 503 with
  `X-Upstream-Status`, `X-Error-Kind: upstream`. Trajectories can never use the 1,400. The 600 is
  an estimate (about 40 requests for a heavy session, so some 15 of them with every cache cold),
  not a measurement; if either share is reached on an ordinary day, move 100 or 200 across
  (`LOOKUP_DAILY_LIMIT` is the total minus `TRAJECTORY_DAILY_LIMIT`) and redeploy the Worker (it is not part of the Pages deploy):
  `pnpm exec wrangler deploy --config workers/jpl-queue/wrangler.toml`. Either order is safe (the old Worker ignores `share`);
  the new one accepts the old Functions' bodies. Counts live in storage, so a deploy does not reset them.
- **The binding** is in `wrangler.toml` (`[[durable_objects.bindings]] name = "JPL_QUEUE"`,
  `class_name = "JplQueue"`, `script_name = "observatory-jpl-queue"`; the Worker was deployed
  first, 2026-11-07). Top-level bindings apply to previews and production alike. Without it both
  endpoints answer 503 `X-Error-Kind: upstream` plus `X-Not-Configured: jpl-queue`; the search
  card says lookup isn't available yet, and the health probe (a fixed 2-day span of Eros
  around 2026-01-15, 2025-01-07 to 2027-01-07, cached, so most runs never reach JPL) only warns (`notConfiguredWarns`).
- **The search** (`SearchBox.tsx`): with no match among what the orrery carries, it offers
  "Search JPL for …". The card (`JplLookup.tsx`, its own lazy chunk) shows SBDB's answer and
  the distance from the Sun and Earth (Earth from the planet tables) and the speed at the sim
  date, Hermite on the same two-year span the orrery draws (`useLookupSpan`, one query key for
  both, #152). "Show in orrery" then asks JPL for nothing more: one queue request per lookup,
  not two (the card used to ask for three daily samples of its own), or two for a span that
  passes within 0.001 au of Earth (the dense span below, #215). The card waits for the
  clock to settle in a new span as the orrery does (`useSettledSpan`, `LOOKUP_SETTLE_MS`), so a
  scrub with the card open asks once, not once per 120-day step.
- **"Show in orrery" (#145) draws the object.** The card puts it in `lookupStore.ts`;
  `useLookupTrack.ts` asks `/api/trajectory` for two years around the sim date at 2-day steps
  (366 samples of the 600 allowed, `lookupSpan` in `src/lib/orrery/lookupTrack.ts`).
  - The span's centre moves on a 120-day grid, so the date is always ≥ 305 days from an end,
    everyone looking that season shares one cached answer, and a scrub of months asks for
    nothing. Past the span, the next one is asked for only once the clock has rested 1.2 s
    (`LOOKUP_SETTLE_MS`): a scrub across years sends one request, not one per span. The last span
    keeps drawing meanwhile (react-query `placeholderData`); the marker hides wherever no sample
    covers the date.
  - A busy queue's `Retry-After` is said in words ("Trying again in 20 s.") and honoured, 5–120 s
    (`lookupRetryMs`). A 429 from the site's `/api/` rate limit is busy too (#141), and a busy
    answer replayed from the 60 s negative cache (`X-Cache: NEG`) waits 61 s at least, not the
    15 s default, which only met the same replay again.
  - **The queue's own headers reach the visitor (#237).** Until then `askJpl` and the negative
    cache dropped `Retry-After` and `X-Queue`, so the "honoured" wait above never arrived.
    `askJpl` copies both onto its 503, and `storeNegative` keeps them for the replay.
    `X-Queue: budget` reads as `spent`: "Today's JPL allowance is spent. Lookups start again
    at midnight UTC." It is never retried (it used to retry 5 times, then say "try again in a
    minute").
    Five retries at most per span (`LOOKUP_MAX_RETRIES`); then the card and the inspector say
    "JPL is still busy" and offer "Try again", so an open card never polls a busy JPL for good.
    Nothing else is retried. 404 reads "JPL has no object with this id".
  - `three/lookupLayer.ts`: one marker on the samples (Hermite, never extrapolated) in the Space
    objects lane colour (`LANES.space.emit`), apart from the amber approaches and cyan craft,
    joining the Earth frame within 0.1 au like the craft. The marker is a point, 3.5 to 5 px
    whatever the camera's distance (`lookupMarkerRadius`, `PX_CEILING.smallBody`, #153): a
    fixed scene size drew Apophis bigger than Venus once the camera framed it close. Its line is the osculating ellipse
    through the state at the span's centre (`osculatingLoop`, shared with the moons, about the
    Sun's GM), so Halley shows its whole orbit from two sampled years; an unbound object
    (3I/ATLAS) draws its sampled path. The line is rebuilt only when the object or scale mode
    changes, and sits under the Orbits switch.
  - Near Earth with the frame open (#151), the line joins the frame too: the stretch of its
    samples within 0.1 au of Horizons' Earth is drawn as a pass, each point placed against
    Earth at its own date (`EarthNeighbourhood.placeNearAt`), as the close approaches' paths
    are. `lookupNearTimes` picks up to 240 dates, a minute apart at closest approach and
    spreading geometrically to the 0.1 au edges; the date shown is one of the points, so the
    dot is on the line, not on a chord. The loop's points within 0.1 au of Earth are left out
    while the pass is drawn (the longest run that is left), so there is no second, true-scale
    line through the frame. Earth's samples cover only ±30 days of the refresh, so for a date
    outside them (Apophis on 13 April 2029, seen today) the frame stays closed and the object
    and its loop stay at their true places. `data-orrery-lookup-near-path` counts the pass's
    points.
  - **A close pass gets a dense span (#215).** The 2-day samples are too coarse for a pass of
    hours: 2026 VQ11 (31,453 km, CAD; 31,453.4 km from Horizons' 1-minute vectors) drew at
    19,241 km at its closest (−39%). When the 2-day samples come within 0.001 au of Earth
    (`lookupClosestSpan`, against JPL's approximate Earth, which is enough to decide), the
    orrery asks `/api/trajectory` once more, through the same queue and its daily budget:
    10-minute samples over the two 2-day steps either side of the sample nearest the pass
    (4 days, 577 samples), cached a day like the main span. Not #142's ±6 h: the 2-day
    Hermite is still 8,600 km off 6 h from VQ11's closest approach (12,000 km at 15 h), so
    the line would jump at the dense span's edges; these edges are lookup samples, so the
    hand-over is at a shared Horizons state. Measured on VQ11 (`orrery-lookup-closest.test.ts`,
    fixture `jpl-lookup/vq11-pass.json`): drawn closest 31,453.2 km, and within 6.5 km of the
    1-minute vectors from −2 to +2 days. `lookupState` uses the dense span where it covers
    the date, else the 2-day one, never past either. The query is asked once (no retry, no
    refetch, no `placeholderData`), reports no health and shows nothing while loading or
    failed: the 2-day line stays. It is not asked when a close approach of the same object
    (`sb:<designation>`) has samples at that pass, since the approach layer draws it from
    its own (#216); if the filters then hide that approach, the lookup draws its 2-day copy.
    Nothing is asked until the approaches have answered or failed (`approachesSettled`): a
    link's lookup may answer first, and a request once sent can't be taken back.
    The inspector says when the dense samples are in use. The search card still reads the
    2-day span.
  - **Drawn once (#216):** while a close approach of the same object is drawn, the lookup hides
    its marker, line and label, as it does for a comet twin (#99). The approaches are keyed
    `sb:<des>`, CAD's designation, so the match is SBDB's primary designation (the number once
    numbered, else the provisional one), not the SPK-ID. The approaches are placed after the
    lookup, so the renderer asks `AsteroidLayer.drawsAt(key, jd)` (the filter, or chosen, and a
    sample covering the date) rather than last frame's meshes. The lookup's key follows the
    approach: the camera frames it, and choosing the lookup chooses the approach, which draws its
    3 h pass and is labelled even with the frame closed. The page ranks that label as chosen
    (`chosen` on the projected item, `labelRankKey`) at every width. When the filters leave the
    approach out and nothing chooses it, the lookup draws its own copy again.
  - The inspector opens at once (`LookupFacts.tsx`: kind, orbit class, NEO/PHA, distances, light
    time, range rate, the samples' span and step, which line is drawn); the camera flies there
    once the samples cover the date. "Remove from orrery", on the card or in the inspector,
    clears it and closes its inspector.
  - Its key is `lookup:<SPK-ID>` in the scene, search ("Looked up at JPL") and links:
    `/orrery/#focus=lookup:20099942` asks JPL on load and applies once the samples cover the
    link's date (or JPL says no for good). The canvas's `data-orrery-lookup` and `-lookup-path`
    let e2e check it (`e2e/orrery-lookup.spec.ts`).
- **No zod unions in client schemas.** `LookupResultSchema` is flat and narrowed by
  `readLookupResult`: a `z.discriminatedUnion`, the app's first, pulled zod's union code into the
  shared first-load chunk (150.3 kB against 149.8 kB).
- **Local run:** see [local-dev.md](../operations/local-dev.md#the-jpl-queue-locally).

## Provider registry (#91, #207)

Every provider the orrery spec named (#91, Part 1 and Phase 2), with where this repo stands with
it. Until #207 this table was `src/lib/orrery/sources.ts` and visitors saw all of it in the
orrery's Data sources list. Now that list shows only what the orrery fetches, with a plain
sentence and any credit the terms require
([ADR 0022](../decisions/0022-visitors-see-only-the-sources-the-orrery-uses.md)), and the
registry lives here. Terms and limits are from the 2026-11-06 fact-check unless dated otherwise.

**Status:** _registered_ known, not used; _implemented_ code exists but needs configuration;
_configured_ implemented with credentials set; _operational_ the site uses it; _unavailable_ the
documented endpoint does not exist. **Visitor list:** whether the orrery's Data sources list
shows it, and under which id.

| id          | Name                             | Org                    | Docs                                                          | API base                                            | Auth    | Provides                                                        | Status      | Terms                                                                             | Note                                                                                                                                                                                                                                            | Issue | Optional | Visitor list |
| ----------- | -------------------------------- | ---------------------- | ------------------------------------------------------------- | --------------------------------------------------- | ------- | --------------------------------------------------------------- | ----------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | -------- | ------------ |
| horizons    | JPL Horizons                     | NASA JPL               | https://ssd-api.jpl.nasa.gov/doc/horizons.html                | https://ssd.jpl.nasa.gov/api/horizons.api           | none    | Ephemerides: planets, moons, small bodies, spacecraft           | operational | JPL Fair Use: one request at a time, cache results                                | Sky tab planets; the orrery's 15 spacecraft, Earth and Moon (#93), sampled every 6 h by the refresh job; asteroid tracks in #92                                                                                                                 |       |          | horizons     |
| celestrak   | CelesTrak GP                     | CelesTrak              | https://celestrak.org/NORAD/documentation/gp-data-formats.php | https://celestrak.org/NORAD/elements/gp.php         | none    | Satellite orbital elements (OMM/TLE)                            | operational |                                                                                   | ISS and satellites via the refresh job. No TLE for catalogue numbers 100000+ since 2026-07-11: OMM JSON for the catalogue (#98)                                                                                                                 |       |          | celestrak    |
| space-track | Space-Track.org                  | US Space Force         | https://www.space-track.org/documentation                     | https://www.space-track.org/basicspacedata/query    | account | Catalogue, element history, decay and launch data               | operational | 30 requests/min, 300/h; redistribution of basic SSA data with citation            | The refresh job reads re-entry predictions and, in the same session, the current elements of the objects listed (one GP list query) every 6 h, and SATCAT, the Box Score and decays daily, with the owner's account, for /api/spacetrack (#101) |       |          | space-track  |
| sbdb        | JPL Small-Body Database          | NASA JPL               | https://ssd-api.jpl.nasa.gov/doc/sbdb.html                    | https://ssd-api.jpl.nasa.gov/sbdb.api               | none    | Asteroid and comet orbits and physical data                     | operational |                                                                                   | On-demand search (/api/lookup, /api/trajectory) through the jpl-queue Worker. Was "implemented, waits on the Worker" until #207; production /api/lookup answered with `jpl-sbdb` data on 2026-11-11                                             | 100   |          | sbdb         |
| cad         | JPL Close Approach Data          | NASA JPL               | https://ssd-api.jpl.nasa.gov/doc/cad.html                     | https://ssd-api.jpl.nasa.gov/cad.api                | none    | Close approaches with 3-sigma distance range                    | operational |                                                                                   | The refresh job asks it every 6 h for /api/orrery-neo                                                                                                                                                                                           | 92    |          | cad          |
| neows       | NASA NeoWs                       | NASA                   | https://api.nasa.gov/                                         | https://api.nasa.gov/neo/rest/v1/feed               | key     | Near-Earth objects: size, hazard flag, approaches               | operational |                                                                                   | Used elsewhere on the site (/api/neo), not by the orrery                                                                                                                                                                                        |       |          | no           |
| scout       | JPL Scout                        | NASA JPL               | https://ssd-api.jpl.nasa.gov/doc/scout.html                   | https://ssd-api.jpl.nasa.gov/scout.api              | none    | Newly found objects with preliminary, uncertain orbits          | operational |                                                                                   | The refresh job asks it every 6 h for /api/orrery-neo                                                                                                                                                                                           | 92    |          | scout        |
| sentry      | JPL Sentry                       | NASA JPL               | https://ssd-api.jpl.nasa.gov/doc/sentry.html                  | https://ssd-api.jpl.nasa.gov/sentry.api             | none    | Modelled impact probabilities (a model, not a prediction)       | operational |                                                                                   | Used elsewhere on the site (/api/sentry), not by the orrery                                                                                                                                                                                     |       |          | no           |
| neocc       | ESA NEO Coordination Centre      | ESA                    | https://neo.ssa.esa.int/en/computer-access                    | https://neo.ssa.esa.int/                            | none    | Risk list and close approaches (flat files)                     | operational |                                                                                   | The refresh job reads it every 6 h for /api/orrery-neo; ESA says the interface may change without notice                                                                                                                                        | 92    |          | neocc        |
| n2yo        | N2YO                             | N2YO                   | https://www.n2yo.com/api/                                     | https://api.n2yo.com/rest/v1/satellite/             | key     | Satellite positions and passes                                  | registered  | Per hour: positions 1,000, visual passes 100                                      | Not a live source: positions are computed locally; a one-off validation check only                                                                                                                                                              |       |          | no           |
| keeptrack   | KeepTrack API v4                 | KeepTrack              | https://api.keeptrack.space/v4/docs                           | https://api.keeptrack.space/v4                      | key     | Satellite catalogue and positions                               | registered  | CC BY-NC 4.0; 500/h, 5,000/day, 50/day for position calculations; scraping banned | Not a live source: positions are computed locally                                                                                                                                                                                               |       |          | no           |
| sscweb      | NASA SSCWeb                      | NASA GSFC              | https://sscweb.gsfc.nasa.gov/WebServices/REST/                | https://sscweb.gsfc.nasa.gov/WS/sscr/2/             | none    | Science spacecraft trajectories (incl. DSCOVR, ACE, SOHO, Wind) | registered  |                                                                                   | Horizons covers the same craft; a cross-check at most                                                                                                                                                                                           |       |          | no           |
| spice       | NASA NAIF SPICE                  | NASA JPL               | https://naif.jpl.nasa.gov/naif/data.html                      | https://naif.jpl.nasa.gov/pub/naif/generic_kernels/ | none    | Ephemeris kernels and toolkit                                   | registered  |                                                                                   | Horizons serves the same SPICE data, so the app uses Horizons                                                                                                                                                                                   |       |          | no           |
| discosweb   | ESA DISCOSweb                    | ESA                    | https://discosweb.esoc.esa.int/                               | https://discosweb.esoc.esa.int/api/                 | account | Object metadata: mass, size, launch, re-entry                   | operational | 100 requests per minute per token (its X-RateLimit headers, 2026-11-07)           | The refresh job reads mass, size and operator for the orrery craft and some satellites weekly, with the owner's token, for /api/discos (#101)                                                                                                   |       |          | discosweb    |
| mpc-orb     | Minor Planet Center orbits       | IAU MPC                | https://docs.minorplanetcenter.net/mpc-ops-docs/apis/get-orb  | https://data.minorplanetcenter.net/api/get-orb      | none    | Asteroid and comet orbits with uncertainty                      | registered  |                                                                                   | GET with a JSON body (a query string returns 501); refresh job only                                                                                                                                                                             |       |          | no           |
| mpc-obs     | Minor Planet Center observations | IAU MPC                | https://docs.minorplanetcenter.net/mpc-ops-docs/apis/get-obs/ | https://data.minorplanetcenter.net/api/get-obs      | none    | Original astrometric observations                               | registered  |                                                                                   | GET with a JSON body; observations, never calculated positions                                                                                                                                                                                  |       |          | no           |
| sb_ident    | JPL Small-Body Identification    | NASA JPL               | https://ssd-api.jpl.nasa.gov/doc/sb_ident.html                | https://ssd-api.jpl.nasa.gov/sb_ident.api           | none    | Known small bodies in a field of view                           | registered  |                                                                                   |                                                                                                                                                                                                                                                 | 100   |          | no           |
| sb_obs      | JPL Small-Body Observability     | NASA JPL               | https://ssd-api.jpl.nasa.gov/doc/sb_obs.html                  | https://ssd-api.jpl.nasa.gov/sb_obs.api             | none    | Observable small bodies (as the spec described it)              | unavailable |                                                                                   | Does not exist: docs and API both 404 (checked 2026-11-06). Computed in-house instead (#99)                                                                                                                                                     |       |          | no           |
| sbdb_query  | JPL SBDB Query                   | NASA JPL               | https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html              | https://ssd-api.jpl.nasa.gov/sbdb_query.api         | none    | Catalogue-wide small-body search                                | operational |                                                                                   | The refresh job picks the brightest comets with it every 6 h for /api/orrery-smallbodies                                                                                                                                                        | 99    |          | sbdb         |
| fireball    | JPL Fireball Data                | NASA JPL               | https://ssd-api.jpl.nasa.gov/doc/fireball.html                | https://ssd-api.jpl.nasa.gov/fireball.api           | none    | Historical atmospheric fireballs (events, not orbits)           | operational |                                                                                   | Used elsewhere on the site (/api/fireball), not by the orrery                                                                                                                                                                                   |       |          | no           |
| satnogs     | SatNOGS DB                       | Libre Space Foundation | https://db.satnogs.org/api/schema/docs/                       | https://db.satnogs.org/api/                         | none    | Satellite identity and radio transmitters                       | registered  | CC BY-SA 4.0                                                                      |                                                                                                                                                                                                                                                 |       | yes      | no           |
| ll2         | Launch Library 2                 | The Space Devs         | https://thespacedevs.com/llapi                                | https://ll.thespacedevs.com/2.3.0/                  | none    | Launches, vehicles, missions                                    | registered  | 15 unauthenticated requests/hour                                                  | The spec named 2.2.0; 2.3.0 is current. Launches here come from RocketLaunch.live                                                                                                                                                               |       | yes      | no           |

The visitor list also names four providers the spec's registry never held, all of them fetched by
the orrery (checked in #207):

| Visitor id | Name                    | What the orrery fetches                                       | Where in the code                                         |
| ---------- | ----------------------- | ------------------------------------------------------------- | --------------------------------------------------------- |
| suvi       | NOAA GOES SUVI          | The newest frame of the Sun, every 10 minutes                 | `src/components/orrery/three/sunImage.ts`                 |
| solar-wind | NOAA solar wind         | Solar wind speed at L1, through /api/solar-wind               | `useSolarWind` in `src/components/orrery/useNearEarth.ts` |
| enlil      | NOAA WSA-ENLIL          | The model's next Earth-directed CME arrival, through /api/cme | `useCme` in `src/components/orrery/useNearEarth.ts`       |
| dsn        | NASA Deep Space Network | Which craft the dishes are talking to, from eyes.nasa.gov     | `src/hooks/useDsn.ts`                                     |

**Credits on the list.** Space-Track's terms require "Space-Track.org" (ADR 0013), so the list
shows it. NOAA's data is public domain, per the #207 review's reading of
https://www.weather.gov/disclaimer. ESA's licence terms for NEOCC and DISCOSweb await ESA's reply
(#207). The attribution terms of JPL, CelesTrak and the DSN have not been checked. Add a credit
here and in `src/lib/orrery/sources.ts` when a provider's terms are found to require one.
