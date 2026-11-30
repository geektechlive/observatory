/**
 * Fireballs on the Earth stop's markers (#286): the same mapping the classic globe uses (south and
 * west are negative, an unplaced or unreadable fireball is left out), the Hazards and weather tab
 * turns them on, and they are in the focusable list so a keyboard visitor reaches them.
 */
import { describe, expect, it } from 'vitest'

import { planLayers } from '@/lib/globeLayers'
import { focusablesOf } from '@/next/earth/earthMarkerLayer'
import { fireballMarkers } from '@/next/earth/fireballMarkers'
import { switchesFor } from '@/next/earth/useEarthLayerInput'
import type { Fireball } from '@/schemas/fireball'

const fb = (over: Partial<Fireball>): Fireball => ({
  date: '2026-10-04 03:14:45',
  energy: '5.4',
  impactE: '0.18',
  lat: '41.8',
  latDir: 'S',
  lon: '173.1',
  lonDir: 'W',
  alt: '26.9',
  vel: '13.8',
  ...over,
})

const resp = (data: Fireball[]) => ({ count: String(data.length), data })

describe('fireballMarkers', () => {
  it('makes south and west negative, as the globe does', () => {
    expect(fireballMarkers(resp([fb({})]))).toEqual([{ lat: -41.8, lon: -173.1, energy: 5.4 }])
    expect(fireballMarkers(resp([fb({ latDir: 'N', lonDir: 'E' })]))).toEqual([
      { lat: 41.8, lon: 173.1, energy: 5.4 },
    ])
  })

  it('leaves out a fireball with no place, or a place that is not a number', () => {
    expect(fireballMarkers(resp([fb({ lat: null }), fb({ lon: null }), fb({ lat: 'x' })]))).toEqual(
      [],
    )
  })

  it('gives a fireball with no energy zero', () => {
    expect(fireballMarkers(resp([fb({ energy: null })]))[0]?.energy).toBe(0)
  })

  it('is empty for no data', () => {
    expect(fireballMarkers(undefined)).toEqual([])
  })
})

describe('the Hazards and weather tab', () => {
  it('turns fireballs on, with the events and alerts, and no other tab does', () => {
    expect(switchesFor('hazards').fireballs).toBe(true)
    for (const tab of ['quakes', 'aurora', 'climate', 'tonight', 'dsn', 'now']) {
      expect(switchesFor(tab).fireballs).toBe(false)
    }
  })
})

describe('the focusable list', () => {
  const EMPTY = {
    iss: null,
    trail: [],
    events: [],
    quakes: [{ lat: 0, lon: -90, mag: 6.1, place: 'Front of Earth' }],
    fires: [],
    fireballs: [{ lat: 10, lon: 20, energy: 5.4 }],
    launches: [],
    disasters: [],
    satellites: [],
    aurora: [],
    tracking: false,
  }

  it('lists a fireball after the events and before the quakes, with its label', () => {
    const list = focusablesOf(planLayers(EMPTY))
    expect(list.map((f) => f.key)).toEqual(['fireballs:0', 'quake:0'])
    expect(list[0]?.label).toBe('Fireball, 5.4 kt')
  })
})
