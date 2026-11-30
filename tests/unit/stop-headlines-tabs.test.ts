/**
 * `tests/e2e/stopTabs.ts` is what the per-stop LIVE e2e cold-loads (#288). It must list every stop
 * in the registry and every tab each has, so a new stop or tab is checked rather than assumed.
 */
import { describe, expect, it } from 'vitest'

import { STOPS } from '@/next/destination/registry'

import { STOP_ROUTES } from '../e2e/stopTabs'

describe('the e2e stop list', () => {
  it('has a route for every stop in the registry, and no other', () => {
    expect(STOP_ROUTES.map((r) => r.stop).sort()).toEqual(STOPS.map((s) => s.id).sort())
  })

  it('lists every tab of every stop, in the registry’s order', () => {
    for (const stop of STOPS) {
      const route = STOP_ROUTES.find((r) => r.stop === stop.id)
      expect(route?.tabs, stop.id).toEqual(stop.tabs.map((t) => t.id))
    }
  })
})
