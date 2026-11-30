import { MOON_KEY } from '../destination/placeKeys'
import type { StopDef, TabDef } from '../destination/registry'
import { lazyTab } from '../lazyTab'

const Now = lazyTab(() => import('./tabs/MoonNowTab').then((m) => ({ default: m.MoonNowTab })))
const Phases = lazyTab(() => import('./tabs/PhasesTab').then((m) => ({ default: m.PhasesTab })))

/**
 * The Moon stop (#286, ADR 0040): Now (the phase, the rise and set, then the Inspector's card) and
 * the next phases. The orrery shows the Moon in the Earth-Moon frame, which is where a pick arrives
 * (`arrivals.ts`): at its true distance it is a speck, and the frame is what shows it beside Earth.
 * `now` is the registry's own Now tab, passed in so its feeds stay declared once.
 */
export function moonStop(now: TabDef): StopDef {
  return {
    id: 'moon',
    label: 'Moon',
    matches: (key) => key === MOON_KEY,
    tabs: [
      {
        id: now.id,
        label: now.label,
        Content: Now,
        mounts: {
          // USNO's phase and rise and set through /api/sun-moon (useSunMoon).
          sources: ['sun-moon', ...now.mounts.sources],
          panels: [],
        },
      },
      {
        id: 'phases',
        label: 'Next phases',
        Content: Phases,
        mounts: { sources: [], panels: [] },
      },
    ],
  }
}
