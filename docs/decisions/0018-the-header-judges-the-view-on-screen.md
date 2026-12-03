# 0018. The header's status judges the view on screen, by that view's own feeds

Status: Accepted · Date: 2026-11-08

Amends [ADR 0004](0004-content-contracts-and-issue-per-source-alerts.md): the content contracts
stand; what the header's LIVE / DEGRADED / SYNCING pill judges changes.

## Context

Since 2026-09-07 (cb121d1) the pill judged seven "headline" sources: eonet, geomag, iss-tle,
launches, neo, quakes and solar wind. It read SYNCING until every one had reported. The rule
behind the list was that a headline source's hook always mounts (satellites was left out because
its layer starts off). The dial later split the page into views, and no view mounts all seven:
`useNeo` lives only on Sky and `useGeomag` only on Sun. Measured on production on 2026-11-08,
a cold load of each of the five views fetched between one and six of the seven, and every one
read SYNCING indefinitely (#178). The pill said nothing, so a broken site looked like a loading
one.

Three ways out were weighed:

- Ignore any source the page never asked for. Simple, but a hook that silently stopped mounting
  would drop out of the judgement unseen, which is the failure the contracts exist to prevent.
- Fetch all seven on every view. It undoes the orrery's lean first load (#167) and costs
  visitors feeds they don't see.
- Give each view its own list.

## Decision

Each view is judged by an explicit list of the headline sources it shows and always fetches
(`VIEW_HEADLINES` in `src/lib/health.ts`): Earth by EONET, quakes, the ISS TLE and solar wind;
the orrery by its bodies and close approaches; Sun by solar wind and geomag; Sky by NeoWs; Orbit
by the ISS TLE and launches. The pill reads SYNCING until all of the current view's sources have
reported, LIVE when all pass their contracts, DEGRADED otherwise. Failures in sources the view
doesn't show don't count against it. An e2e test checks that a cold load of each view really
asks for every source on its list.

## Consequences

- The pill settles on every view, so it means something again.
- A source that stops being fetched by its view fails the e2e test instead of quietly leaving
  the judgement.
- The pill no longer reports on the whole site: a Sky visitor isn't told the quake feed is down.
  Site-wide outages are what the scheduled health check and incident issues are for (ADR 0004).
- Adding a view, or moving a headline feed between views, means updating `VIEW_HEADLINES`; a new
  view that isn't listed fails the typecheck.
- Revisit if the header is ever meant to summarise the whole site again; that would need every
  view to fetch every listed feed.

## Evidence

- #178 (the per-view measurement is in its comments); cb121d1.
- `src/lib/health.ts` (`VIEW_HEADLINES`, `deriveLiveStatus`),
  `src/components/status-bar/HeaderPlate.tsx`, `tests/unit/health.test.ts`,
  `tests/e2e/view-headlines.spec.ts`.

## Addendum 2026-11-27: headlines per stop

With the views becoming stops in the orrery ([ADR 0040](0040-the-orrery-is-home-and-data-lives-at-destinations.md)), `VIEW_HEADLINES` becomes a headline list per stop, and the LIVE light judges the stop on screen (#288). The rule itself is unchanged: judge what the visitor is looking at, by its own sources.

## Addendum 2026-11-29: headlines per stop, as built (#288)

Behind the `?next=1` preview, the LIVE box in the corner chrome judges the stop on screen by that stop's own feeds. What the build decided, for the owner to overrule:

- **The lists are in the preview, not in `health.ts`.** `STOP_HEADLINES` (`src/next/chrome/stopHealth.ts`) is a `Record` over home and every stop in the registry, and a unit test fails when a stop has no list or a list names a feed that does not exist. `health.ts` is first-load code: putting the lists there would grow the default site's entry for a screen it does not show. `VIEW_HEADLINES` and `deriveLiveStatus` stay for the classic header until the flip (#292), which removes them with the header.
- **A feed is a headline only if the stop asks for it on every tab.** An address can land on any tab (`#place=earth&tab=climate`), so a feed that only the first tab mounts would hold the light on SYNCING for a visitor who never opened that tab: the #178 failure again. `tests/e2e/stop-headlines.spec.ts` cold-loads every stop at each of its tabs (the tab lists are `tests/e2e/stopTabs.ts`, pinned to the registry by a unit test) and fails when a listed feed is not asked for.
- **The lists** (the orrery's own bodies feed is on every one, because the scene draws from it): home, `orrery-bodies`, `orrery-neo` and `quakes` (the Today hub's lead); Earth, `orrery-bodies`, `quakes`, `iss-tle` and `eonet`; Earth orbit, `orrery-bodies` and `orrery-sats`; the Sun, `orrery-bodies` and `solar-wind`; Near Earth, `orrery-bodies` and `orrery-neo`; the Moon, Mars, Beyond and every other object, `orrery-bodies` alone. **The e2e overturned three first guesses:** the Earth orbit stop's `iss-tle` is asked only on its Now and Altitude tabs, the Moon's `sun-moon` only on Now (the next phases are worked out, not fetched), and Mars's `mars-weather` only on Weather. That is the rule doing its job, and its cost: a tab's own feed is not judged, so the Moon's Now tab can say the USNO service is silent under a LIVE light. Per-tab lists (a stop's always-feeds plus the active tab's) are the next step if the owner finds that too blunt; the registry already declares what each tab mounts.
- **LIVE is feed health, and only that.** The corner's clock says "Real time" or "Simulated" in its own words, so a visitor who scrubs the clock still sees a degraded feed. The light also differs in shape, not only in colour: a hollow dot and a dashed rule for SYNCING, a square for DEGRADED.

## Addendum 2026-11-30: the open tab's own feeds are judged too (#308)

The 2026-11-29 addendum left one cost open: a tab's own feed was not judged, so the Moon's Now tab read LIVE while the USNO service was down and `/api/sun-moon` answered 503. That broke the reason the light exists (ADR 0004: HTTP 200 is not evidence of data, and neither is a quiet light). It is settled the way that addendum said it would be.

- **The light judges the stop's list plus the open tab's.** `TAB_HEADLINES` (`src/next/chrome/stopHealth.ts`) sits beside `STOP_HEADLINES`: per stop, per tab id, the feeds only that tab asks for. `[]` is a valid entry. The stop's list still holds only feeds asked on every tab, so an address that lands on any tab never waits on a feed it will not ask for. The tab is the one on screen: the store's, or the stop's first when none is chosen, as the destination panel resolves it.
- **A unit test pins the lists to the registry:** every tab of every stop has an entry, so a new tab cannot skip the question, and every name is a real `SourceName`. `tests/e2e/stop-headlines.spec.ts` cold-loads each tab and fails when a feed on the stop's list or the tab's is not asked for, and loads the Moon's Now tab with `sun-moon` answering 503 (it must read Degraded) and answering (Live), and Mars's Weather tab with `mars-weather` at 503 or 96 days old (Degraded) and one day old (Live).
- **A feed can be listed only if its hook reports to `sourceHealth`.** One nobody reports stays `unknown` and holds the light on SYNCING, the failure of #178. `useSunMoon` and `useMarsWeather` were plain queries that reported nothing, so they now report through `useReportedHealth` (the content contract of ADR 0004, and an age where the answer can tell one: Mars passes the age of the reading's own Earth date, because its `updatedAt` is when the Function fetched the file and a reading months old, #267, would otherwise read fresh against the 7-day limit; Sun & Moon passes none, because it is fetched for one date and has nothing older to be). The tabs whose feeds do not report yet are `[]`, and not judged: Earth's Aurora and Climate, the Sun's Now, Near Earth's Risk and Fireballs, and Beyond's Exoplanets. Listing one takes its hook to the reporter first.
- **Home stays whole-stop.** The Today hub's feeds are one panel's, and the hub has no tabs in this sense.
- **The classic header is unchanged.** `VIEW_HEADLINES` and `deriveLiveStatus` in `health.ts` are not touched; `sun-moon` and `mars-weather` are not headline sources, so the new reports do not move the classic pill.

The 2026-11-29 bullet saying a tab's own feed is not judged is superseded by this addendum for the tabs listed in `TAB_HEADLINES`; it is left as written.

## Addendum 2026-12-01: Mars weather is retired from the lists (#267)

The note of 2026-11-30 above says `useMarsWeather` reported to `sourceHealth` and that `sun-moon` and `mars-weather` were not headline sources. `mars-weather` no longer exists (ADR 0040, addendum of 2026-12-01), so it is in no list and no longer a non-headline example; Mars is the generic planet card, whose list is `object`. Only `sun-moon` still reports through `useReportedHealth`. The text above is left as written.

## Addendum 2026-12-03: the view lists are gone (#292)

The decision text above (the header judges each view by `VIEW_HEADLINES`) describes a list that no longer exists. At the flip `VIEW_HEADLINES`, `HealthView` and `deriveLiveStatus` were deleted from `src/lib/health.ts`, with the classic header and `tests/e2e/view-headlines.spec.ts`. The decision itself stands, per stop: `STOP_HEADLINES` and `TAB_HEADLINES` in `src/next/chrome/stopHealth.ts` are the lists, pinned to the registry by `stop-health.test.ts` and cold-loaded by `stop-headlines.spec.ts`. The 2026-11-30 line "The classic header is unchanged" is history.

## Addendum 2026-12-03: the six unreported tab feeds report and are listed (#337 to #342)

The bullet of 2026-11-30 ending "The tabs whose feeds do not report yet are `[]`, and not judged: Earth's Aurora and Climate, the Sun's Now, Near Earth's Risk and Fireballs, and Beyond's Exoplanets" is no longer true. `useAurora`, `useCo2`, `useSolarActivity`, `useSentry`, `useFireball` and `useExoplanets` now report through `useReportedHealth`, and `aurora`, `co2`, `solar-activity`, `sentry`, `fireball` and `exoplanets` are on those tabs' `TAB_HEADLINES` entries. A tab with no data no longer reads LIVE there. A hook called disabled or from another tab reports nothing until it has an answer, and never overwrites a reported state with `unknown`, so it cannot hold a light on SYNCING. The text above is left as written.
