# Decisions

Architecture decision records: what was decided, why, and when to revisit it. They are the source
of truth for decisions; `CLAUDE.md` and the reference docs point here. They are public
([0016](0016-decisions-are-public.md)): no secrets, account or zone IDs, email addresses or
personal details. Start a new one from [0000-template.md](0000-template.md), in the same change
that makes the decision.

| ADR                                                               | Decision                                                                                                      | Issues         |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------- |
| [0001](0001-no-ci-no-prs.md)                                      | No CI and no PRs: `pnpm verify` is the gate                                                                   | #33            |
| [0002](0002-stay-on-the-cloudflare-free-plan.md)                  | Stay on the Cloudflare free plan, and design to its limits                                                    |                |
| [0003](0003-kv-first-feeds-for-blocked-upstreams.md)              | Upstreams that block Workers are served KV-first from the refresh job                                         | #30, #72       |
| [0004](0004-content-contracts-and-issue-per-source-alerts.md)     | Content contracts, and one GitHub issue per source for alerts                                                 | #21, #71, #120 |
| [0005](0005-roci-v2-the-instrument.md)                            | The visual direction is ROCI Retrofit v2, "the Instrument" (superseded by 0040 at the flip)                   | #35, #36       |
| [0006](0006-two-typescripts-side-by-side.md)                      | Two TypeScripts side by side: 7 compiles, 6 lints                                                             | #97            |
| [0007](0007-upgrade-dont-pin.md)                                  | Upgrade, don't pin; lazy bundle budgets are tripwires                                                         | #96, #97, #103 |
| [0008](0008-the-orrery-is-a-whole-page.md)                        | The orrery is a whole page, not a lens (superseded by 0040 at the flip)                                       | #91            |
| [0009](0009-horizons-sampled-in-the-refresh-job.md)               | Ephemerides are sampled in the refresh job; the client only interpolates                                      | #88, #93       |
| [0010](0010-on-demand-jpl-through-one-durable-object.md)          | On-demand JPL lookups go through one Durable Object queue                                                     | #100, #223     |
| [0011](0011-sgp4-runs-in-javascript-under-the-csp.md)             | Production propagates satellites in JavaScript; the CSP allows no WebAssembly                                 | #98            |
| [0012](0012-satellites-live-in-the-earth-frame.md)                | Satellites live in the orrery's Earth frame, from points to haze                                              | #98            |
| [0013](0013-space-track-and-discosweb-on-their-terms.md)          | Space-Track and DISCOSweb are read on their own terms, in the refresh job only                                | #101           |
| [0014](0014-the-guide-teaches-through-links.md)                   | The orrery's guide teaches by doing, through shareable links                                                  | #159           |
| [0015](0015-claude-md-holds-rules-docs-hold-the-rest.md)          | CLAUDE.md holds rules and pointers; history and measurements live in docs/                                    | #170           |
| [0016](0016-decisions-are-public.md)                              | This repository's ADRs are public                                                                             | #170           |
| [0017](0017-load-performance-floor.md)                            | Load performance has reached its floor                                                                        | #177           |
| [0018](0018-the-header-judges-the-view-on-screen.md)              | The header's status judges the view on screen, by that view's own feeds                                       | #178           |
| [0019](0019-jonsson-maps-as-in-scene-textures.md)                 | Björn Jónsson's maps stay, as downscaled in-scene textures, credited and linked                               | #180           |
| [0020](0020-models-ship-through-a-gate.md)                        | A 3D model ships only through the asset gate: licence evidence, a logo check and a budget                     | #202           |
| [0021](0021-the-detail-view-has-its-own-canvas.md)                | The close-up model view has a canvas and renderer of its own, and the orrery steps aside                      | #203           |
| [0022](0022-visitors-see-only-the-sources-the-orrery-uses.md)     | Visitors see only the sources the orrery uses; the full registry lives in docs                                | #207           |
| [0023](0023-optional-orrery-data-has-its-own-key.md)              | Optional orrery data gets its own key, so only the visitors who ask for it pay                                | #99            |
| [0024](0024-starlink-elements-from-supgp.md)                      | Starlink's elements come from CelesTrak SupGP, fetched once a run on the strictest terms                      | #209           |
| [0025](0025-tonight-comets-are-a-slice.md)                        | The Tonight panel's comets are a slice the refresh job cuts, under a key of their own                         | #135           |
| [0026](0026-charon-is-a-window-drawn-to-plutos-scale.md)          | Charon ships as a window around each refresh, drawn to Pluto's own scale                                      | #99            |
| [0027](0027-one-test-run-at-a-time.md)                            | One test run at a time on this machine, enforced by a lock with a cool-down                                   | #224           |
| [0028](0028-stand-in-models-by-name-and-group.md)                 | Satellites with no model get a labelled stand-in, picked by name and group                                    | #194           |
| [0029](0029-jpl-feeds-built-by-the-job.md)                        | Planets, Sentry and fireball are built by the refresh job; visitors never call JPL                            | #146           |
| [0030](0030-chosen-satellite-model-in-the-scene.md)               | The chosen satellite draws as its model at a fixed on-screen size, labelled not to scale                      | #194           |
| [0031](0031-reentry-objects-elements-from-space-track.md)         | The elements of re-entry objects come from Space-Track, stored in the catalogue body                          | #154           |
| [0032](0032-bright-asteroids-ride-the-tonight-slice.md)           | The bright asteroids ride the Tonight slice (v2), and use nautical dark                                       | #99            |
| [0033](0033-sky-view-address-is-the-state.md)                     | The sky view's state is the address (`#sky?target=…&t=…`); it draws only Horizons samples                     | #99            |
| [0034](0034-noaa-flares-and-donki-through-api-nasa-gov.md)        | Flares come from NOAA SWPC; CME, storms and SEPs from DONKI through api.nasa.gov                              | #65            |
| [0035](0035-close-passes-get-ten-minute-samples.md)               | Close passes get 10-minute samples, found from the daily samples themselves                                   | #230           |
| [0036](0036-views-are-paths.md)                                   | Views are paths (`/orrery/`, …); a view’s own state stays in the hash                                         | #232           |
| [0037](0037-spacecraft-close-up-is-a-true-scale-fly-in.md)        | A spacecraft's close-up is a true-scale fly-in; the orrery keeps exaggerated sizes                            | #260, #261     |
| [0038](0038-the-fly-in-happens-in-the-orrery.md)                  | The fly-in happens in the orrery itself: an ease to true scale, then one flight                               | #268           |
| [0039](0039-the-control-rail-folds-its-layer-groups.md)           | The control rail folds its layer groups, and each switch hint is one line                                     | #273           |
| [0040](0040-the-orrery-is-home-and-data-lives-at-destinations.md) | The orrery is the home page; the data lives at destinations inside it, behind a preview switch until the flip | #274, #276     |
| [0041](0041-sun-and-moon-times-fall-back-to-the-browser.md)       | Sun and Moon times fall back to the browser when USNO is down; the endpoint still answers 503                 | #381, #307     |
| [0042](0042-aircraft-may-be-an-hour-old.md)                       | Aircraft refresh every 15 minutes and may be an hour old in an outage, with their age shown                   | #390, #396     |
| [0043](0043-browser-tests-draw-on-the-gpu.md)                     | Browser tests draw the 3D pages on the GPU, with the default worker count                                     | #398           |
