# 0041. Sun and Moon times fall back to the browser when USNO is down, and the endpoint still fails

Status: Accepted · Date: 2026-12-02

## Context

`/api/sun-moon` has one source, USNO's `rstt/oneday` service. When it was down for about three
hours on 2026-11-29 (#307) every rise, set and twilight time on the site went blank. The times are
pure astronomy, so the browser can work them out. The owner approved a fallback on 2026-12-02
(#381).

Two things constrain it. The Sun & Moon panel is in the first load, so the compute code cannot
ride in the entry bundle (ADR 0007). And the health probe watches `/api/sun-moon`: if the Function
answered with computed data during an outage, nothing would page (ADR 0004).

## Decision

The fallback lives in the client data layer (`fetchSunMoon`), so every consumer gets it and it
survives the flip (#292). On a 429, a 5xx or a thrown fetch it loads `src/lib/sunMoonCompute.ts`
by dynamic import and answers in the endpoint's own shape with `computed: true`. A 4xx other than
429 is our own bad request and is not papered over. The Function is unchanged: during an outage it
still answers 503 with `X-Error-Kind`, so the health check still reports it.

While the data is computed the hook reports the feed `degraded` (the header and the Moon's light
read DEGRADED, not live), re-asks USNO every two minutes (past the 60 s negative cache and both
rate limits), and the panel and the Moon's Now tab say the times were computed in the browser, not
by USNO, instead of crediting USNO. If the compute cannot load either, the original failure shows.
If it throws, the real error goes to `console.warn` and the original failure is still the one
surfaced, so the visitor sees the service-unavailable copy, not an internal error.

The compute is Meeus (Astronomical Algorithms, 2nd ed.): chapter 25 for the Sun, chapter 47 cut to
its larger terms for the Moon, altitude crossings found by sampling the local day and bisecting.
No dependency: `astronomy-engine` is 1.8 MB unpacked and was not needed.

The phase name follows a fitted rule, because USNO does not publish its own: the illuminated
percentage at local noon, rounded; 0 is "New Moon", 100 is "Full Moon", 50 is "First Quarter"
(waxing) or "Third Quarter" (waning, USNO's `curphase` word, while its `closestphase` says "Last
Quarter"), otherwise Crescent below 50 and Gibbous above it, Waxing or Waning by elongation.

## Consequences

- An outage shows times good to about two minutes, not blanks. The first load grows by the import
  call only; the compute is one lazy chunk.
- The Moon series is truncated, so a time can be a minute or two off USNO's. The note says the
  times are computed, which is the honest label.
- The phase rule is fitted to the 15 pinned USNO answers (`tests/unit/fixtures/usno-*.json`), not
  derived, and every one is asserted. Its limit: a one-point illumination error at 0, 50 or 100
  flips the name to the neighbouring one.
  Revisit if a new USNO answer disagrees: add it as a fixture, then change the rule.
- Revisit if USNO gets a second source on the server (the fallback would then move there), or if
  the first-load budget changes so the code could ship eagerly.

## Evidence

- #381 (the issue), #307 (the outage that raised it).
- `src/lib/sunMoonCompute.ts`, `src/lib/api/sunMoon.ts`, `src/hooks/useSunMoon.ts`.
- `tests/unit/sun-moon-compute.test.ts` (against pinned USNO responses),
  `tests/unit/sun-moon-fetch-fallback.test.ts`, and the 503 case in
  `tests/unit/functions/endpoints.test.ts`.
- [data-feeds-and-monitoring.md](../reference/data-feeds-and-monitoring.md), "The Sun and Moon
  browser fallback".
