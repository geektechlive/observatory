# Observatory: live NASA, NOAA and JPL space data, a 3D orrery and an ISS tracker

Observatory is a free, real-time space dashboard in the browser, built around a 3D orrery you fly
through: the solar system on the whole page, with an ISS and satellite tracker, near-Earth
asteroids, space weather, tonight's sky, quakes, fires and natural events one click away. Pick a
planet, a spacecraft or a satellite and the camera flies there, and its live data opens beside it.

**Live at [observatory.geektechlive.com](https://observatory.geektechlive.com)**

![A stop on the home: Mars on the 3D orrery, with its panel of distance, light time and imagery credit beside it, the corner controls above and the time bar below](docs/screenshots/orrery.jpg)

## What it shows

The orrery opens with a short sweep from Voyager 1's launch to now, then stays on the whole page.
The Today panel lists what changed (flares, storms, launches, news, the picture of the day). Each
place you fly to opens its own panel with tabs:

- **Earth:** quakes (USGS, with aftershock odds), hazards and weather (EONET, GDACS, NASA FIRMS
  fires, OpenAQ, NWS alerts, NOAA buoys, aircraft, fireballs), the aurora oval from NOAA's
  OVATION model, tonight's sky (planets, the Moon, comets and asteroids bright enough to find, the
  sky view for one object), and climate (NASA EPIC and the global CO₂ trend). Expand opens a flat
  map. Night falls on the orrery's own Earth, with city lights.
- **Earth orbit:** about 19,500 tracked satellites as points and a haze, the ISS in real time (its
  position is propagated in the browser), launches, and a browser that lists satellites by kind,
  orbit, launch, size, owner and predicted re-entry.
- **The Sun:** the live Sun from NASA's Solar Dynamics Observatory at three wavelengths and as a
  magnetogram, SOHO's coronagraphs, and NOAA space weather: X-ray flux and flares, the R/S/G storm
  scales and their forecast, solar wind, the Kp and Dst indices, CME arrival forecasts, alerts,
  active regions and the solar cycle.
- **The Moon, Mars, Near Earth and Beyond:** the Moon's next phases, Mars, close approaches,
  Sentry's impact-risk list, recent fireballs, and exoplanet discoveries.
- **Every other object:** the planets, major moons, deep-space probes (Voyager 1 and 2, New
  Horizons, Parker Solar Probe, Juno, Europa Clipper, JWST, SOHO and more, as silhouettes and as
  NASA 3D models up close), comets, dwarf planets and any small body in JPL's database. The ones
  talking to the Deep Space Network right now are marked.

You can also run the orrery through time from 3000 BC to 3000 AD at up to a year a second, and a
built-in guide has hands-on lessons.

![The Sun stop: the live Sun from SDO beside the solar activity panel](docs/screenshots/sun.jpg)

Old links still work: `/sun/`, `/sky/`, `/orbit/`, `/orrery/#focus=Mars` and the older `#orrery?…`
forms are rewritten to the matching place on the home.

It works on phones too: the panels become sheets that rise from the bottom of the screen.

<img src="docs/screenshots/orrery-phone.jpg" width="320" alt="The Sun stop on a phone: the live Sun above, its panel rising from the bottom of the screen with the flare class and the NOAA scales">

## Data sources and credits

Everything on the site comes from public data. Each source is credited below with a link, in the
wording its terms ask for, where they give one.

### NASA

- **[APOD, Astronomy Picture of the Day](https://science.nasa.gov/apod/)**, read from NASA
  Science, with the [NASA APOD API](https://api.nasa.gov/) as a fallback.
- **[NeoWs](https://api.nasa.gov/)**: near-Earth asteroids this week.
- **[DONKI](https://ccmc.gsfc.nasa.gov/tools/DONKI/)**: space weather events, from the
  Community Coordinated Modeling Center. Solar flares
  come from [NOAA SWPC](https://www.swpc.noaa.gov/)'s GOES list.
- **[EONET](https://eonet.gsfc.nasa.gov/)**: natural events (storms, volcanoes, wildfires, ice).
- **[EPIC](https://epic.gsfc.nasa.gov/)**: full-disc Earth images from DSCOVR.
- **[FIRMS](https://firms.modaps.eosdis.nasa.gov/)**: active fires from MODIS and VIIRS.
- **[GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api)**:
  MODIS Terra true-colour map tiles, and the globe's Blue Marble and VIIRS Black Marble
  textures.
- **[Solar Dynamics Observatory](https://sdo.gsfc.nasa.gov/)**: AIA images and HMI
  magnetograms.
- **[SOHO LASCO](https://soho.nascom.nasa.gov/)** coronagraphs, from ESA and NASA's SOHO.
- **[Deep Space Network Now](https://eyes.nasa.gov/apps/dsn-now/)**: which spacecraft each dish
  is talking to.
- **[NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/)**: "This research has
  made use of the NASA Exoplanet Archive, which is operated by the California Institute of
  Technology, under contract with the National Aeronautics and Space Administration under the
  Exoplanet Exploration Program."
- **[NASA 3D Resources](https://science.nasa.gov/3d-resources/)**: the spacecraft models
  (Voyager, New Horizons, Parker Solar Probe, Juno, Europa Clipper, JWST, DSCOVR, ACE, SOHO,
  Wind), each credited in the site's inspector with the Source line of its model page.
- **Planet maps:** Mercury from MESSENGER MDIS (NASA/JHU APL/Carnegie Institution of
  Washington, mosaic by USGS Astrogeology); Mars from the Viking Orbiter MDIM 2.1 (NASA/JPL,
  mosaic by USGS Astrogeology); Jupiter from Cassini, PIA07782 (NASA/JPL/Space Science
  Institute); Earth from NASA Blue Marble.

NASA material is used as NASA's [media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)
ask: "NASA should be acknowledged as the source of the material." No NASA logos or insignia are
used.

### JPL Solar System Dynamics

- **[Horizons](https://ssd.jpl.nasa.gov/horizons/)**: positions of the planets, spacecraft,
  moons, asteroids and comets.
- **[Small-Body Database](https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html)**: search, comet
  orbits and elements.
- **[CAD, close-approach data](https://cneos.jpl.nasa.gov/ca/)**,
  **[Scout](https://cneos.jpl.nasa.gov/scout/)**, **[Sentry](https://cneos.jpl.nasa.gov/sentry/)**
  and **[Fireballs](https://cneos.jpl.nasa.gov/fireballs/)**, from the Center for Near Earth
  Object Studies.
- **[Approximate positions of the planets](https://ssd.jpl.nasa.gov/planets/approx_pos.html)**
  (E. M. Standish): the orrery's planet orbits.

### NOAA

- **[Space Weather Prediction Center](https://www.swpc.noaa.gov/)**: GOES X-ray flux and
  flares, GOES SUVI images of the Sun, solar wind, the planetary Kp index and its forecast, the
  Dst index (from the World Data Center for Geomagnetism, Kyoto), the NOAA space weather scales,
  alerts, the solar cycle, WSA-ENLIL CME forecasts and the OVATION aurora model.
- **[National Weather Service](https://www.weather.gov/)**: active weather alerts.
- **[National Data Buoy Center](https://www.ndbc.noaa.gov/)**: latest buoy observations.
- **[Global Monitoring Laboratory](https://gml.noaa.gov/ccgg/trends/)**: atmospheric CO₂. Lan,
  X., Tans, P. and K.W. Thoning: Trends in globally-averaged CO2 determined from NOAA Global
  Monitoring Laboratory measurements. https://doi.org/10.15138/9N0H-ZH07

### ESA

- **[NEO Coordination Centre](https://neo.ssa.esa.int/)**: the risk list and upcoming close
  approaches.
- **[DISCOSweb](https://discosweb.esoc.esa.int/)**: mass, size and operator of satellites and
  spacecraft.

### Satellites and launches

- **[Space-Track.org](https://www.space-track.org/)**: re-entry predictions, the satellite
  catalogue (owner, launch, radar size), the box score and orbit history. Data from
  Space-Track.org, provided by USSPACECOM.
- **[CelesTrak](https://celestrak.org/)**: orbital elements for the ISS and every satellite group.
- **[RocketLaunch.live](https://www.rocketlaunch.live/)**: the launch schedule. Data by
  RocketLaunch.Live.
- **[International Space Station APIs](https://github.com/corquaid/international-space-station-APIs)**
  by corquaid (MIT): who is in space.
- **[Spaceflight News API](https://spaceflightnewsapi.net/)**: space news.

### Earth and sky

- **[USGS Earthquake Hazards Program](https://earthquake.usgs.gov/)**: earthquakes and
  aftershock forecasts.
- **[GDACS](https://www.gdacs.org/)**: global disaster alerts.
- **[OpenAQ](https://openaq.org/)**: air quality, from OpenAQ and its contributing data
  providers.
- **[adsb.lol](https://adsb.lol/)**: live aircraft positions (ODbL).
- **[Open-Meteo](https://open-meteo.com/)**: tonight's cloud cover. Weather data by
  Open-Meteo.com, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **[US Naval Observatory](https://aa.usno.navy.mil/)**: sun and moon rise, set and phase.
- **[CARTO](https://carto.com/)** Dark Matter basemap: © [OpenStreetMap](https://www.openstreetmap.org/copyright)
  contributors, © [CARTO](https://carto.com/attribution/).

### Images and type

- **Saturn, its rings and Neptune:** maps created by Björn Jónsson. The orrery uses them only as
  downscaled textures wrapped on the planets inside the 3D scene; this site does not offer them
  as maps. For the full, current maps, go to
  [his planetary maps page](https://bjj.mmedia.is/data/planetary_maps.html).
- **Fonts**, self-hosted, all under the SIL Open Font License:
  [Archivo](https://fonts.google.com/specimen/Archivo),
  [Big Shoulders Display](https://fonts.google.com/specimen/Big+Shoulders+Display),
  [Fraunces](https://fonts.google.com/specimen/Fraunces),
  [IBM Plex Mono](https://fonts.google.com/specimen/IBM+Plex+Mono) and
  [Inter Tight](https://fonts.google.com/specimen/Inter+Tight).

## How it's built

- **Frontend:** Vite, React 19 and TypeScript. three.js draws the orrery, MapLibre
  GL the flat map, satellite.js runs SGP4 orbit propagation in the browser (in a Web Worker for
  the orrery's satellites), TanStack Query fetches, and Zod checks every response.
- **Hosting:** Cloudflare Pages, on the free plan by design. Pages Functions under `/api/*` call
  the upstream APIs, so API keys never reach the browser, and cache answers with the Cloudflare
  Cache API. An expired answer is served at once and refreshed in the background.
- **A scheduled refresh job** (GitHub Actions, every 6 hours) does the work that shouldn't happen on a request:
  it samples JPL Horizons and CAD, downloads the CelesTrak satellite groups, reads Space-Track
  and DISCOSweb with their accounts, and writes the results to Workers KV, which the Functions
  stream straight through.
- **One Durable Object** in its own Worker queues on-demand JPL searches, so visitors' lookups
  reach JPL one at a time, as its fair-use guidance asks.
- **Health checks:** every source has a content contract, so a feed that changes shape reads as
  an error, not as an empty "all clear". Outages open a GitHub issue per source and close it on
  recovery.

The details, and the decisions behind them, are in [docs/](docs/README.md): reference notes by
area and the [decision records](docs/decisions/README.md).

## Local development

Needs pnpm 12 (pinned in `package.json`) and Node 26, the version the refresh job runs on.

```bash
pnpm install

pnpm dev              # Vite dev server, without the Functions
pnpm build            # production build into dist/
pnpm pages:dev        # serves dist/ with the Pages Functions and KV (rebuild after edits)

pnpm lint             # ESLint (zero warnings) and stylelint
pnpm typecheck        # TypeScript
pnpm test:unit        # Vitest
pnpm test:e2e         # Playwright
pnpm verify           # the gate: all of the above, coverage, bundle budgets and pnpm audit
```

For the Functions, create `.dev.vars` (gitignored):

```
NASA_API_KEY=your_key_here
FIRMS_MAP_KEY=your_key_here
OPENAQ_API_KEY=your_key_here
```

More in [docs/operations/local-dev.md](docs/operations/local-dev.md), and how a change lands in
[docs/operations/landing.md](docs/operations/landing.md).

## Credits

Observatory began as a web port of **[cosmo-tui](https://github.com/irahulstomar/cosmo-tui)** by
[Rahul Tomar (@irahulstomar)](https://github.com/irahulstomar), a Python and Textual terminal
dashboard for NASA's open APIs. cosmo-tui showed that NASA's data could look good, and this site
takes that idea to the browser. It is a TypeScript rewrite, not a fork. No Python code was
copied. The credit also appears in the site's About popover and footer.

## License

MIT. See [LICENSE](LICENSE). cosmo-tui is also MIT licensed. Data, images and models belong to
their sources and are used under the terms credited above.
