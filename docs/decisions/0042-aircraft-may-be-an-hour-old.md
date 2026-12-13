# 0042. Aircraft positions refresh every 15 minutes and may be an hour old in an outage, with their age shown

Status: Accepted · Date: 2026-12-13

## Context

The map's aircraft layer asks adsb.lol for eight regions. Without a key adsb.lol allows 500
requests a day per IP, and Cloudflare's egress IPs are shared with other Workers, so we never know
how much is left (#390). We refreshed every 60 seconds, up to 11,520 requests a day from one
Cloudflare location. Once over quota, every region answered 429, we stored the empty result as the
answer, and the map showed no aircraft.

A free key raises the limit to 1,000 a day. It needs the owner to apply for it, and does not by
itself make a 60-second refresh fit.

## Decision

The owner accepted older positions in exchange for a layer that is not empty (2026-12-13):

- **Refresh every 15 minutes**, about 768 requests a day at most from one Cloudflare location.
- **Stop at the first 429.** The first region is asked alone, so an exhausted quota costs one
  request. Then wait as many seconds as `Retry-After` says, 15 minutes if it gives none, an hour at
  most.
- **A refresh in which every region fails is an error, not an empty list.** The last good aircraft
  stay up for **an hour** from when they were fetched, then the answer is a 503.
- **The map says how old they are** ("Aircraft seen 12 min ago"), and the page drops them at an
  hour too, for a tab left open through an outage.

## Consequences

- A plane is drawn up to about 250 km from where it is now after 15 minutes at cruising speed, and
  further in an outage. The layer shows where traffic is, not where a given flight is.
- The cache is per Cloudflare location, so visitors in several places each cost their own
  refreshes, and visitors who arrive together as a refresh falls due can each start one. At today's
  traffic that is small; it could outgrow a 1,000-a-day key.
- A refresh refused part way keeps the regions that answered, marked degraded, for 15 minutes.
- Revisit when the owner's key arrives (a shorter refresh may fit), or if the layer is meant to
  follow single flights, which this cannot do.

## Evidence

- #390 (the quota, with adsb.lol's documentation quoted), #396 (the cap that hid Europe).
- `functions/api/aircraft.ts`, `maxStaleSeconds` and `maxNegativeSeconds` in
  `functions/api/_cache.ts`, `src/lib/aircraftAge.ts`,
  `src/components/world-map/AircraftStatus.tsx`.
- `tests/unit/functions/aircraft.test.ts`, `tests/unit/aircraft-age.test.tsx`,
  `tests/e2e/map-aircraft.spec.ts`.
