import { MARS_KEY } from '../destination/placeKeys'
import type { StopDef, TabDef } from '../destination/registry'
import { lazyTab } from '../lazyTab'

const Weather = lazyTab(() => import('./tabs/WeatherTab').then((m) => ({ default: m.WeatherTab })))

/**
 * The Mars stop (#286, ADR 0040): Weather (Curiosity's REMS reading with its own date and age, then
 * sunrise and sunset in Mars solar time), then "Now", the Inspector's card for the planet. Mars
 * arrives as Earth and the Sun do, a flight in to a body of the same size (`arrivals.ts`). `now` is
 * the registry's own Now tab, passed in so its feeds stay declared once.
 */
export function marsStop(now: TabDef): StopDef {
  return {
    id: 'mars',
    label: 'Mars',
    matches: (key) => key === MARS_KEY,
    tabs: [
      {
        id: 'weather',
        label: 'Weather',
        Content: Weather,
        mounts: {
          // MarsWeatherPanel (Curiosity REMS); the lead states the reading's age.
          sources: ['mars-weather'],
          panels: ['MarsWeatherPanel'],
        },
      },
      now,
    ],
  }
}
