# Design system, colours, the map and fonts

The site is look A (`src/next/look-a.css`, [the build spec](../design-history/orrery-home-2026-11/README.md),
[ADR 0040](../decisions/0040-the-orrery-is-home-and-data-lives-at-destinations.md)). It has been the
default since the flip on 2026-12-03 (#292). ROCI v2 "the Instrument"
([design-history/roci-retrofit-v2.md](../design-history/roci-retrofit-v2.md),
[ADR 0005](../decisions/0005-roci-v2-the-instrument.md)) is history: its dial, console columns, header
plate, ticker, footer, hull textures, starfield, SVG and WebGL globe and Special Elite are gone. Its
tokens in `src/styles/tokens.css` stay because the panels and the orrery page the stops reuse still
draw with them; the home re-points the ones that show.

## Colours have exactly two sources (#36)

- `src/styles/tokens.css` holds the CSS tokens.
- `src/lib/palette.ts` holds the data colours. It emits hex, because MapLibre's parser rejects
  `oklch()`.
- `src/styles/palette.css` is **generated** from `palette.ts`. A unit test fails on drift.
  Regenerate with `pnpm test:unit tests/unit/palette.test.ts -u`, and never hand-edit it.
- Severity thresholds live in `src/lib/severity.ts` only.
- `design-lint.json` decides where the colour-literal and 11px type-floor lint applies. Add a
  directory when its reskin lands. Both stylelint and ESLint read it.

## Layout, Expand and the globe

- **Layout** is the home's: the orrery fills the page, with the corner chrome, the Today hub and
  the destination panel over it. Rules and measurements: [orrery.md](orrery.md) ("The Today hub",
  the stop sections) and the build spec.
- **Expand** is a CSS full-screen lens, not the Fullscreen API (#89). The destination panel's Expand
  widens it over the stage (#301, `DestinationFrame.tsx`); the Earth stop's Expand opens the flat map
  (`WorldMap.tsx`). The classic lens, `useLensExpand` and `useLensSize` went at the flip.
- **There is no separate globe.** The Earth stop draws its markers on the orrery's own Earth
  (ADR 0040, option B, `src/next/earth/EarthMarkers.tsx`), built by `GlobeLayerObjects` in
  `src/components/globe/three/layers.ts`. The classic globe (`Globe`, `GlobeHost`, the SVG
  fallback, the bezel, `GlobeRenderer`, the bloom pass and its Earth and atmosphere shaders) was
  deleted at the flip; `layers.ts` and the aurora and Earth-grade shaders stay.
  [ADR 0021](../decisions/0021-the-detail-view-has-its-own-canvas.md) has the matching addendum.

## The map

- **maplibre-gl 6 needs `setWorkerUrl` wired by hand.** v6 is ESM-only and resolves its worker at
  runtime via `new URL('./maplibre-gl-worker.mjs', import.meta.url)`, a form no bundler detects
  statically, so Vite emits no worker asset and the request falls through to the SPA's
  `index.html`: **HTTP 200, no console error**. GeoJSON sources are parsed in that worker, so
  every vector layer (ISS, quakes, fires, EONET, NWS, aircraft, buoys, GDACS) goes silently dead
  while the raster basemap still draws. `WorldMap.tsx` imports the worker with `?worker&url` and
  passes it to `maplibregl.setWorkerUrl()`. `tests/e2e/map-health.spec.ts` guards it by asserting
  the worker URL is served as JavaScript, not as the SPA fallback; a status check alone cannot
  catch this.
- **The credit line is a licence term, so it stays open (#94, #179).** CARTO requires
  "© OpenStreetMap contributors, © CARTO" "Visible on the map, legible, in any corner. Not
  hidden, faded or behind a click" (carto.com/attributions, read 2026-11-08). The control is
  `AttributionControl({ compact: false })`: a compact one, or an unset one on a narrow map,
  folds behind a button after the first drag. Sources whose terms ask for credit carry it as
  the source's `attribution` (OpenAQ, adsb.lol), and MapLibre lists it while one of that
  source's layers is visible. `tests/e2e/map-credits.spec.ts` checks all of it. It serves
  a dated copy of CARTO's style (`tests/e2e/mapCredit.ts`) and refuses CARTO's network (#143):
  CARTO's own credit is in the style, so the line stays empty until the style arrives, and
  in one gate run it hadn't within 15 s. That was not a gap for visitors, because a map whose
  style is still pending draws nothing of CARTO's. The copy won't notice if CARTO changes its
  credit. The control has no `max-width`: on the home no plate sits over the Expand map, and the
  old rule that kept a long credit short of the classic page's ISS plate squeezed the GIBS
  acknowledgment into a column about 40px wide at 1024px (#384). The legend above it follows
  the credit's height (`WorldMap.tsx` sets `--map-credit-clearance` from the measured corner),
  so a long credit lifts the legend instead of sitting under it. Elsewhere on the
  site, the Launches panel says "Data by RocketLaunch.Live" and the Tonight panel "Weather data
  by Open-Meteo.com" beside the cloud cover, as those services ask.
- **CARTO dark-matter's `background` layer is the land; water is a fill on top of it.**
  `src/lib/basemap.ts` repaints those vector layers on `style.load`. Never grade the map with a
  CSS `filter`: it recolours every data layer. `tests/e2e/map-renders.spec.ts` guards this.
- **NASA GIBS layers (#211): Imagery, Night lights, Precipitation, all off by default.** Tiles
  come straight from `gibs.earthdata.nasa.gov` in the browser (no Function). Config lives in
  `src/lib/gibs.ts`; values are from GIBS's EPSG:3857 WMTS capabilities
  (`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/1.0.0/WMTSCapabilities.xml`, read
  2026-11-12):
  - **Imagery:** `MODIS_Terra_CorrectedReflectance_TrueColor`, `GoogleMapsCompatible_Level9`,
    yesterday (UTC).
  - **Night lights:** `VIIRS_Black_Marble`, `GoogleMapsCompatible_Level8`, PNG. It is an annual
    composite with only `2012-01-01` and `2016-01-01`, so it shows 2016, and the credit says so.
    The image is opaque (`raster-opacity: 0.9`) and hides the basemap's borders. It is not
    graded: ROCI v2 calls the city lights emissive, and emissive matter is never graded, so its
    dark navy sea stays as GIBS draws it (as MODIS's ocean does).
  - **Precipitation:** `IMERG_Precipitation_Rate` (the daily image; `_30min` has a sparse,
    gappy time domain), `GoogleMapsCompatible_Level6`, PNG, `raster-opacity: 0.7`. Dry areas are
    transparent in GIBS's colormap. It is a data scale, so it is never graded, and the credit
    states the day shown. GIBS's own colours put snow in cyan-blue and the heaviest rain in red,
    which overlaps the ROCI reservations (cyan for spacecraft, red for hazard); recolouring
    would break the scale's meaning, so it is left as GIBS draws it. There is no colour legend.
    The day is two days back from noon UTC and three before (`imergDate()`), a lag observed once
    (2026-11-12); GIBS publishes none. If that day is missing (a gap day, or NASA publishing
    late), its tiles 404 and the layer shows blank under a credit naming the day. Accepted,
    as the layer is off by default; nothing retries.
  - Each source's `maxzoom` matches its matrix set's deepest level, so deeper zooms overzoom
    rather than asking for tiles that 404.
  - All three sit above CARTO's layers and under every marker.
- **GIBS's acknowledgment is a licence term and shows once.** GIBS asks for "We acknowledge the
  use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of
  NASA's Earth Science Data and Information System (ESDIS)." (nasa-gibs.github.io/gibs-api-docs/,
  read 2026-11-12). MapLibre lists every distinct source credit, so the sentence is not repeated on
  each tile source: an empty GeoJSON source `gibs-credit` carries it, and its invisible
  `gibs-credit-anchor` layer is shown while any GIBS layer is on. Tile sources carry only the
  product and date. `tests/e2e/earth-map-layers.spec.ts` checks it shows once with the Rain layer
  on (the home's only GIBS map layer). Whether it stays clear of the legend is a known gap, #384.

## Fonts

- Fonts are self-hosted in `public/fonts/` (woff2 latin subset). Do not re-add Google Fonts CDN
  links; the `font-src 'self'` CSP depends on this.
- **Verify a downloaded font is actually a font**: `special-elite-latin.woff2` (since deleted, with
  its face and the `--font-paint` token, at the flip) shipped for months as a 1.6 KB Google 404 HTML
  page. Check the magic bytes are `wOF2`
  (`head -c 4 file | xxd -p` = `774f4632`).
