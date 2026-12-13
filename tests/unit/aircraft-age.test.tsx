/**
 * Aircraft move, so the map says how old the positions are and drops them after an hour (#390):
 * the server refreshes every 15 minutes and, in an outage, keeps the last good list for an hour.
 * A tab left open through an outage must not go on drawing it.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { AircraftStatus } from '@/components/world-map/AircraftStatus'
import { currentAircraft } from '@/lib/aircraftAge'

const now = Date.UTC(2026, 11, 13, 12)
const minutesAgo = (m: number) => ({
  aircraft: [{ lat: 1, lon: 2, track: 0, altM: null, callsign: 'T1' }],
  updatedAt: new Date(now - m * 60_000).toISOString(),
})

afterEach(cleanup)

describe('currentAircraft', () => {
  it('keeps positions up to an hour old', () => {
    const data = minutesAgo(60)
    expect(currentAircraft(data, now)).toBe(data.aircraft)
  })

  it('drops older ones, unreadable times and no data', () => {
    expect(currentAircraft(minutesAgo(61), now)).toEqual([])
    expect(currentAircraft({ ...minutesAgo(1), updatedAt: 'x' }, now)).toEqual([])
    expect(currentAircraft(undefined, now)).toEqual([])
    // The same empty list each time, so the map source is not rewritten every tick.
    expect(currentAircraft(undefined, now)).toBe(currentAircraft(minutesAgo(90), now))
  })
})

describe('AircraftStatus', () => {
  const line = () => document.querySelector('[data-aircraft-status]')
  const show = (props: Partial<Parameters<typeof AircraftStatus>[0]>) =>
    render(<AircraftStatus data={undefined} failed={false} now={now} {...props} />)

  it('gives the age of the positions', () => {
    show({ data: minutesAgo(12) })
    expect(line()?.textContent).toBe('Aircraft seen 12 min ago')
  })

  it('says under a minute plainly, also when the two clocks disagree', () => {
    show({ data: minutesAgo(-2) })
    expect(line()?.textContent).toBe('Aircraft seen just now')
  })

  it('says there are none when the source fails or the positions are too old', () => {
    show({ failed: true })
    expect(line()?.textContent).toBe('Aircraft unavailable')
    cleanup()
    show({ data: minutesAgo(75) })
    expect(line()?.textContent).toBe('Aircraft unavailable')
  })

  it('still gives the age when a refetch fails over good positions', () => {
    show({ data: minutesAgo(40), failed: true })
    expect(line()?.textContent).toBe('Aircraft seen 40 min ago')
  })

  it('announces only that they are missing, not each minute of age', () => {
    show({ data: minutesAgo(12) })
    expect(line()?.getAttribute('role')).toBeNull()
    cleanup()
    show({ failed: true })
    expect(line()?.getAttribute('role')).toBe('status')
  })

  it('is quiet while the first answer is on its way', () => {
    show({})
    expect(line()?.textContent).toBe('')
  })
})
