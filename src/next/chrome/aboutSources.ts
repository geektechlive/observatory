import type { SourceName } from '@/lib/health'

/**
 * What About lists (#288): every data provider the site reads, with what it gives and any credit
 * its terms ask for. It is derived, not hand-typed as a flat list: `FEED_PROVIDER` names the
 * provider of each feed in `src/lib/health.ts` (a `Record` over `SourceName`, so a new feed fails
 * the typecheck until it has one), and `tests/unit/about-sources.test.ts` fails if a feed or an
 * orrery source (`src/lib/orrery/sources.ts`) has no entry, or if a credit string drifts.
 *
 * Imports `SourceName` as a type only: this file ships in the preview's lazy chunk, and a value
 * import from the entry's modules widens the entry's export clause (#283). The feed labels are
 * handed in by the panel instead.
 *
 * Credits that a source's terms require are licence terms. The strings here repeat the ones the
 * surfaces show (Space-Track.org in `sources.ts`, RocketLaunch.Live in `RocketLaunchCredit`, OpenAQ
 * and adsb.lol in the map's attribution) and the test pins them; the surfaces keep their own.
 * The classic globe's Blue Marble and Black Marble credit is `GlobeImageryCredit`, pinned by its
 * own tests, not by the strings here.
 */

export interface AboutProvider {
  readonly id: string
  readonly name: string
  /** The provider's own site, which the name links to. */
  readonly url: string
  /** What it gives the site, in one plain sentence. */
  readonly gives: string
  /** The credit the provider's terms require, where they require one. */
  readonly credit?: string
  /** The ids of its entries in the orrery's Data sources list (`src/lib/orrery/sources.ts`). */
  readonly orrery?: readonly string[]
}

export const PROVIDERS = {
  usgs: {
    id: 'usgs',
    name: 'USGS',
    url: 'https://earthquake.usgs.gov/',
    gives: 'Earthquakes and the aftershock forecasts.',
  },
  nws: {
    id: 'nws',
    name: 'NOAA National Weather Service',
    url: 'https://www.weather.gov/',
    gives: 'Weather alerts and their areas in the United States.',
  },
  usno: {
    id: 'usno',
    name: 'US Naval Observatory',
    url: 'https://aa.usno.navy.mil/data/api',
    gives: 'Sun and Moon rise, set and phase.',
  },
  'noaa-swpc': {
    id: 'noaa-swpc',
    name: 'NOAA Space Weather Prediction Center',
    url: 'https://www.spaceweather.gov/',
    gives:
      'Solar wind, Kp, flares, sunspot regions, the solar cycle, alerts, the aurora forecast, the WSA-ENLIL cloud forecast and the live GOES SUVI picture of the Sun.',
    orrery: ['suvi', 'solar-wind', 'enlil'],
  },
  'noaa-ndbc': {
    id: 'noaa-ndbc',
    name: 'NOAA National Data Buoy Center',
    url: 'https://www.ndbc.noaa.gov/',
    gives: 'Ocean buoy observations.',
  },
  'noaa-gml': {
    id: 'noaa-gml',
    name: 'NOAA Global Monitoring Laboratory',
    url: 'https://gml.noaa.gov/ccgg/trends/',
    gives:
      'The carbon dioxide trend: the average of its four baseline observatories (Barrow, Mauna Loa, American Samoa and the South Pole).',
  },
  'nasa-eonet': {
    id: 'nasa-eonet',
    name: 'NASA EONET',
    url: 'https://eonet.gsfc.nasa.gov/',
    gives: 'Natural events: storms, volcanoes, wildfires and more.',
  },
  'nasa-donki': {
    id: 'nasa-donki',
    name: 'NASA CCMC DONKI',
    url: 'https://ccmc.gsfc.nasa.gov/tools/DONKI/',
    gives: 'Space weather events: flares, coronal mass ejections and storms.',
  },
  'nasa-neows': {
    id: 'nasa-neows',
    name: 'NASA NeoWs',
    url: 'https://api.nasa.gov/',
    gives: 'Asteroids passing close to Earth this week.',
  },
  'nasa-apod': {
    id: 'nasa-apod',
    name: 'NASA Astronomy Picture of the Day',
    url: 'https://science.nasa.gov/apod/',
    gives: 'The day’s picture, with its credit and caption.',
  },
  'nasa-epic': {
    id: 'nasa-epic',
    name: 'NASA EPIC',
    url: 'https://epic.gsfc.nasa.gov/',
    gives: 'Earth as seen from about 1.5 million km away, from DSCOVR.',
  },
  'nasa-firms': {
    id: 'nasa-firms',
    name: 'NASA FIRMS',
    url: 'https://firms.modaps.eosdis.nasa.gov/',
    gives: 'Active fires seen from space.',
  },
  'nasa-exoplanets': {
    id: 'nasa-exoplanets',
    name: 'NASA Exoplanet Archive',
    url: 'https://exoplanetarchive.ipac.caltech.edu/',
    gives: 'Confirmed planets around other stars.',
  },
  'nasa-mars': {
    id: 'nasa-mars',
    name: 'NASA Curiosity weather (REMS)',
    url: 'https://science.nasa.gov/mission/msl-curiosity/science-instruments/',
    gives: 'The weather at Gale Crater on Mars.',
  },
  'nasa-dsn': {
    id: 'nasa-dsn',
    name: 'NASA Deep Space Network',
    url: 'https://eyes.nasa.gov/apps/dsn-now/dsn.html',
    gives: 'Which spacecraft the big dishes are talking to.',
    orrery: ['dsn'],
  },
  'sdo-soho': {
    id: 'sdo-soho',
    name: 'NASA SDO and ESA/NASA SOHO',
    url: 'https://sdo.gsfc.nasa.gov/',
    gives: 'The Sun’s disc in several wavelengths, its magnetic map and the corona.',
  },
  gibs: {
    id: 'gibs',
    name: 'NASA GIBS',
    url: 'https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api',
    gives: 'Satellite imagery of Earth under the flat map.',
  },
  'jpl-horizons': {
    id: 'jpl-horizons',
    name: 'JPL Horizons',
    url: 'https://ssd-api.jpl.nasa.gov/doc/horizons.html',
    gives:
      'Where the spacecraft, planets, the Moon and the other moons are, and the path of anything you look up.',
    orrery: ['horizons'],
  },
  'jpl-sbdb': {
    id: 'jpl-sbdb',
    name: 'JPL Small-Body Database',
    url: 'https://ssd-api.jpl.nasa.gov/doc/sbdb.html',
    gives: 'The asteroid or comet you look up, and which comets are bright enough to show.',
    orrery: ['sbdb'],
  },
  'jpl-cad': {
    id: 'jpl-cad',
    name: 'JPL Close Approach Data and Scout',
    url: 'https://ssd-api.jpl.nasa.gov/doc/cad.html',
    gives:
      'The asteroids passing Earth, with how close each one comes, and newly found objects whose orbits are still uncertain.',
    orrery: ['cad', 'scout'],
  },
  'jpl-sentry': {
    id: 'jpl-sentry',
    name: 'JPL Sentry and Fireball',
    url: 'https://cneos.jpl.nasa.gov/',
    gives: 'Asteroids with a chance of hitting Earth, and fireballs seen in the sky.',
  },
  'esa-neocc': {
    id: 'esa-neocc',
    name: 'ESA NEO Coordination Centre',
    url: 'https://neo.ssa.esa.int/en/computer-access',
    gives: 'ESA’s risk list: the asteroids with a small chance of hitting Earth.',
    orrery: ['neocc'],
  },
  'esa-discos': {
    id: 'esa-discos',
    name: 'ESA DISCOSweb',
    url: 'https://discosweb.esoc.esa.int/',
    gives: 'Mass, size and operator for the spacecraft and some satellites.',
    orrery: ['discosweb'],
  },
  celestrak: {
    id: 'celestrak',
    name: 'CelesTrak',
    url: 'https://celestrak.org/',
    gives:
      'The orbit data behind every satellite on the orrery. For Starlink it is CelesTrak’s supplemental data, fitted to the orbits SpaceX publishes, wherever CelesTrak has it.',
    orrery: ['celestrak'],
  },
  'space-track': {
    id: 'space-track',
    name: 'Space-Track.org',
    url: 'https://www.space-track.org/documentation',
    gives: 'Re-entry predictions, who owns a satellite, when it launched, and element-set history.',
    credit: 'Data from Space-Track.org',
    orrery: ['space-track'],
  },
  rocketlaunch: {
    id: 'rocketlaunch',
    name: 'RocketLaunch.Live',
    url: 'https://www.rocketlaunch.live/',
    gives: 'The next rocket launches.',
    credit: 'Data by RocketLaunch.Live',
  },
  snapi: {
    id: 'snapi',
    name: 'Spaceflight News API',
    url: 'https://api.spaceflightnewsapi.net/v4/docs/',
    gives: 'Space news headlines, linked to the outlets that wrote them.',
  },
  'people-in-space': {
    id: 'people-in-space',
    name: 'International Space Station APIs (corquaid)',
    url: 'https://github.com/corquaid/international-space-station-APIs',
    gives: 'Who is in space now, and their agencies.',
  },
  'open-meteo': {
    id: 'open-meteo',
    name: 'Open-Meteo',
    url: 'https://open-meteo.com/',
    gives:
      'Cloud cover for tonight, asked from your browser only after you share a place. Your approximate place is sent to Open-Meteo.',
    credit: 'Weather data by Open-Meteo.com',
  },
  openaq: {
    id: 'openaq',
    name: 'OpenAQ',
    url: 'https://openaq.org/',
    gives: 'Air quality readings.',
    credit: 'Air quality: OpenAQ and its data providers',
  },
  'adsb-lol': {
    id: 'adsb-lol',
    name: 'adsb.lol',
    url: 'https://adsb.lol/',
    gives: 'Aircraft near you, as they report themselves.',
    credit: 'Aircraft: adsb.lol (ODbL)',
  },
  gdacs: {
    id: 'gdacs',
    name: 'GDACS',
    url: 'https://www.gdacs.org/',
    gives: 'Disaster alerts from the Global Disaster Alert and Coordination System.',
  },
  carto: {
    id: 'carto',
    name: 'CARTO and OpenStreetMap contributors',
    url: 'https://carto.com/basemaps/',
    gives: 'The flat map’s base tiles.',
    credit: '© OpenStreetMap contributors, © CARTO',
  },
} as const satisfies Record<string, AboutProvider>

export type ProviderId = keyof typeof PROVIDERS

/** The provider behind each feed in `health.ts`. */
export const FEED_PROVIDER: Readonly<Record<SourceName, ProviderId>> = {
  aftershocks: 'usgs',
  aircraft: 'adsb-lol',
  'air-quality': 'openaq',
  apod: 'nasa-apod',
  aurora: 'noaa-swpc',
  buoys: 'noaa-ndbc',
  cme: 'noaa-swpc',
  'comets-tonight': 'jpl-sbdb',
  discos: 'esa-discos',
  co2: 'noaa-gml',
  donki: 'nasa-donki',
  eonet: 'nasa-eonet',
  epic: 'nasa-epic',
  exoplanets: 'nasa-exoplanets',
  fireball: 'jpl-sentry',
  fires: 'nasa-firms',
  gdacs: 'gdacs',
  geomag: 'noaa-swpc',
  'iss-tle': 'celestrak',
  'jpl-lookup': 'jpl-sbdb',
  'jpl-trajectory': 'jpl-horizons',
  launches: 'rocketlaunch',
  'mars-weather': 'nasa-mars',
  neo: 'nasa-neows',
  nws: 'nws',
  'orrery-bodies': 'jpl-horizons',
  'orrery-dwarfs': 'jpl-horizons',
  'orrery-neo': 'jpl-cad',
  'orrery-sats': 'celestrak',
  'orrery-smallbodies': 'jpl-sbdb',
  'people-in-space': 'people-in-space',
  planets: 'jpl-horizons',
  quakes: 'usgs',
  satellites: 'celestrak',
  sentry: 'jpl-sentry',
  'solar-activity': 'noaa-swpc',
  'solar-cycle': 'noaa-swpc',
  'solar-regions': 'noaa-swpc',
  'solar-wind': 'noaa-swpc',
  'space-news': 'snapi',
  spacetrack: 'space-track',
  'spacetrack-history': 'space-track',
  'sun-moon': 'usno',
  'swpc-alerts': 'noaa-swpc',
  weather: 'open-meteo',
}

/** Providers the site reads that no feed in `health.ts` stands for (imagery, the DSN, map tiles). */
const IMAGERY_PROVIDERS: readonly ProviderId[] = [
  'sdo-soho',
  'gibs',
  'carto',
  'nasa-dsn',
  'esa-neocc',
]

export interface AboutEntry extends AboutProvider {
  /** The feeds (health.ts names) this provider supplies. */
  readonly feeds: readonly SourceName[]
}

/** The feeds with no provider; empty while the typed record is complete. */
export function missingFromAbout(names: readonly string[]): string[] {
  return names.filter((n) => !Object.hasOwn(FEED_PROVIDER, n))
}

/**
 * Every provider once, with the feeds it supplies, in the order the first of its feeds appears
 * in `names` and then the providers that no feed stands for.
 */
export function aboutEntries(names: readonly SourceName[]): AboutEntry[] {
  const feeds = new Map<ProviderId, SourceName[]>()
  for (const name of names) {
    const id = FEED_PROVIDER[name]
    feeds.set(id, [...(feeds.get(id) ?? []), name])
  }
  for (const id of IMAGERY_PROVIDERS) if (!feeds.has(id)) feeds.set(id, [])
  return [...feeds].map(([id, list]) => ({ ...PROVIDERS[id], feeds: list }))
}
