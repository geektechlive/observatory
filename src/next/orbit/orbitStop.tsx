import type { StopDef } from '../destination/registry'
import { lazyTab } from '../lazyTab'
import { isSatPlace } from './orbitPlace'

const Now = lazyTab(() => import('./tabs/OrbitNowTab').then((m) => ({ default: m.OrbitNowTab })))
const Satellites = lazyTab(() =>
  import('./tabs/SatellitesTab').then((m) => ({ default: m.SatellitesTab })),
)
// One tab for the Earth orbit stop and, in #287, the Today hub: nothing in it knows its stop.
const Launches = lazyTab(() =>
  import('../shared/LaunchesTab').then((m) => ({ default: m.LaunchesTab })),
)
const Altitude = lazyTab(() =>
  import('./tabs/AltitudeTab').then((m) => ({ default: m.AltitudeTab })),
)

/**
 * The Earth orbit stop (#284, ADR 0040): Now (the ISS plate and the crew, or a satellite's card),
 * Satellites (the browser, the Space-Track box score and re-entries), Launches (shared with the
 * Today hub) and Altitude (the weekly element sets since 2016). Each tab declares what it
 * presents, and `destination-coverage.test.ts` checks the declaration against every source and
 * panel; each line names the component that renders it.
 */
export function earthOrbitStop(): StopDef {
  return {
    id: 'earth-orbit',
    label: 'Earth orbit',
    matches: isSatPlace,
    tabs: [
      {
        id: 'now',
        label: 'Now',
        Content: Now,
        mounts: {
          // IssPlate (the ISS's height, speed and ground point), PeopleInSpacePanel and the
          // agency counts. The Inspector's card follows, as in every Now tab.
          sources: ['iss-tle', 'people-in-space', 'orrery-sats', 'discos'],
          panels: ['IssPlate', 'PeopleInSpacePanel'],
        },
      },
      {
        id: 'satellites',
        label: 'Satellites',
        Content: Satellites,
        mounts: {
          // SatBrowser (CelesTrak groups, Space-Track SATCAT); BoxScore and ReentryList
          // (spacetrack); TrackedSatellites (Hubble and Tiangong's positions).
          sources: ['satellites', 'spacetrack'],
          panels: ['SatBrowser'],
        },
      },
      {
        id: 'launches',
        label: 'Launches',
        Content: Launches,
        mounts: { sources: ['launches'], panels: ['LaunchPanel'] },
      },
      {
        id: 'altitude',
        label: 'Altitude',
        Content: Altitude,
        mounts: { sources: ['spacetrack-history'], panels: [] },
      },
    ],
  }
}
