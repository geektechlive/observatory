import type { StopDef, TabDef } from '../destination/registry'
import { lazyTab } from '../lazyTab'

const Now = lazyTab(() => import('./tabs/SunNowTab').then((m) => ({ default: m.SunNowTab })))
const Wind = lazyTab(() => import('./tabs/WindTab').then((m) => ({ default: m.WindTab })))
const Forecast = lazyTab(() =>
  import('./tabs/ForecastTab').then((m) => ({ default: m.ForecastTab })),
)
const Imagery = lazyTab(() => import('./tabs/ImageryTab').then((m) => ({ default: m.ImageryTab })))

/**
 * The Sun stop (#285, ADR 0040): Now (the disc, the flare class and flux, the NOAA scales, then the
 * Inspector's card), Wind and storms, Forecast and Imagery, each with Expand. Each tab declares
 * what it presents, and `destination-coverage.test.ts` checks the declaration against every source
 * and panel; each line names the component that renders it.
 *
 * `now` is the registry's own Now tab (its feeds are the Inspector's); the Sun's Now tab is its own
 * component, which draws that card last, so the Inspector's sources stay declared by `now`'s owner.
 */
export function sunStop(now: TabDef): StopDef {
  return {
    id: 'sun',
    label: 'Sun',
    matches: (key) => key === 'Sun',
    tabs: [
      {
        id: now.id,
        label: now.label,
        Content: Now,
        mounts: {
          // SunStage (the disc, SDO's times, SWPC's region marks) is in Expand only (#350: the
          // orrery already draws the Sun behind the short panel); SolarActivityPanel (GOES X-ray
          // and the NOAA scales) is always there; SunLead shows the current flux from the same feed.
          sources: ['solar-activity', ...now.mounts.sources],
          panels: ['SunStage', 'SolarActivityPanel'],
        },
      },
      {
        id: 'wind',
        label: 'Wind and storms',
        Content: Wind,
        mounts: {
          // SolarWindPanel (wind, Bz, Kp), GeomagPanel (Dst, Bz), CmePanel (WSA-ENLIL).
          sources: ['solar-wind', 'geomag', 'cme'],
          panels: ['SolarWindPanel', 'GeomagPanel', 'CmePanel'],
        },
      },
      {
        id: 'forecast',
        label: 'Forecast',
        Content: Forecast,
        mounts: {
          // SolarRegionsPanel (flare odds and regions), SwpcAlertsPanel, SolarCyclePanel and
          // SpaceWeatherStrip (DONKI's flares, CMEs, storms and particle events).
          sources: ['solar-regions', 'swpc-alerts', 'solar-cycle', 'donki'],
          panels: ['SolarRegionsPanel', 'SwpcAlertsPanel', 'SolarCyclePanel', 'SpaceWeatherStrip'],
        },
      },
      {
        id: 'imagery',
        label: 'Imagery',
        Content: Imagery,
        mounts: { sources: [], panels: ['SunImageryPanel'] },
      },
    ],
  }
}
