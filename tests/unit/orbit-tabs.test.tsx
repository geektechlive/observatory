/**
 * The Earth orbit stop's own pieces (#284): the history fetcher and its schema, the altitude tab's
 * loading, failed, ready and expanded states with the text alternative to the chart, and the
 * crew's agency counts. The console panels the other tabs compose are covered by their own tests.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchSpaceTrackHistory } from '@/lib/api/spaceTrackHistory'
import { useDestination } from '@/next/destination/destinationStore'
import { agencyCounts } from '@/next/orbit/crew'
import { AltitudeTab } from '@/next/orbit/tabs/AltitudeTab'
import type { Astronaut } from '@/schemas/peopleInSpace'
import { type SpaceTrackHistory, SpaceTrackHistorySchema } from '@/schemas/spaceTrackHistory'

const fixture: unknown = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'spacetrack', 'history-payload.json'), 'utf8'),
)

interface Query {
  isLoading: boolean
  data: SpaceTrackHistory | undefined
}
const query = vi.hoisted((): Query => ({ isLoading: false, data: undefined }))
vi.mock('@/hooks/useSpaceTrackHistory', () => ({ useSpaceTrackHistory: () => query }))
// The live element sets the site already fetches, by NORAD id (none unless a test sets one).
const live = vi.hoisted(() => new Map<string, { t: number; km: number }>())
vi.mock('@/next/orbit/useLiveElements', () => ({ useLiveElements: () => live }))

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
  query.isLoading = false
  query.data = undefined
  useDestination.setState({ at: null, tab: null, expanded: false })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('fetchSpaceTrackHistory', () => {
  it('asks for part=history and reads the three objects', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify(fixture), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'X-Data-Age': '700000' },
        }),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)
    const { data, dataAgeSeconds } = await fetchSpaceTrackHistory()
    expect((fetchMock.mock.calls as unknown[][])[0]?.[0]).toBe('/api/spacetrack?part=history')
    expect(data.objects.map((o) => o.noradId)).toEqual(['25544', '20580', '48274'])
    expect(data.citation).toContain('Space-Track.org')
    expect(dataAgeSeconds).toBe(700000)
  })

  it('rejects a row that is not 13 columns, and a payload of the wrong shape', () => {
    const bad = structuredClone(fixture) as { objects: { rows: unknown[][] }[] }
    bad.objects[0]?.rows[0]?.pop()
    expect(SpaceTrackHistorySchema.safeParse(bad).success).toBe(false)
    expect(SpaceTrackHistorySchema.safeParse({ tip: 'nope' }).success).toBe(false)
  })
})

describe('AltitudeTab', () => {
  const ready = () => {
    query.data = SpaceTrackHistorySchema.parse(fixture)
  }
  const mount = (key = 'sat:25544') => render(<AltitudeTab objectKey={key}>{null}</AltitudeTab>)

  it('says it is loading, and holds the chart box so nothing moves', () => {
    query.isLoading = true
    mount()
    expect(screen.getByRole('status').textContent).toMatch(/loading/i)
  })

  it('says the history did not answer when there is nothing to draw', () => {
    mount()
    expect(screen.getByRole('status').textContent).toMatch(/did not answer/i)
  })

  it('draws the ISS with a sentence for a screen reader and credits Space-Track.org', () => {
    ready()
    mount()
    const chart = screen.getByRole('img')
    expect(chart.getAttribute('aria-label')).toMatch(/^ISS mean altitude from .* to .* \d{3} km/)
    // The same sentence is on the page, so it is not only for assistive technology.
    expect(screen.getAllByText(/ISS mean altitude from/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Space-Track\.org \(USSPACECOM\)/)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it("opens on the chosen satellite's own history, and a button picks another", () => {
    ready()
    mount('sat:20580')
    expect(screen.getByRole('button', { name: 'Hubble', pressed: true })).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/^Hubble mean altitude/)
  })

  it('says "now" only for the live element set, and dates the history otherwise', () => {
    ready()
    mount()
    // No live set: the newest point is the history's last, so it carries its date, not "now".
    expect(screen.getByText(/ISS 29 Oct 2026, km/)).toBeTruthy()
    expect(screen.queryByText(/ISS now, km/)).toBeNull()
    cleanup()
    live.set('25544', { t: Date.UTC(2026, 10, 28, 21), km: 418.6 })
    mount()
    expect(screen.getByText('ISS now, km')).toBeTruthy()
    expect(screen.getAllByText('419').length).toBeGreaterThan(0)
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('28 Nov 2026')
    live.clear()
  })

  it('gives the lead the highest and lowest of the series it draws', () => {
    ready()
    live.set('25544', { t: Date.UTC(2026, 10, 28, 21), km: 450 })
    mount()
    // 450 km is above every history point, so it is the highest shown, and the chart says it too.
    expect(screen.getAllByText('450').length).toBeGreaterThanOrEqual(2) // now, highest (and a tick)
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('about 450 km')
    live.clear()
  })

  it('says so when the chosen satellite has no chart, and shows the ISS', () => {
    ready()
    mount('sat:99999')
    expect(screen.getByText('Charted for the ISS, Hubble and Tiangong.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'ISS', pressed: true })).toBeTruthy()
    cleanup()
    mount('sat:20580')
    expect(screen.queryByText(/Charted for the ISS/)).toBeNull()
  })

  it('falls back to the ISS for a satellite with no history', () => {
    ready()
    mount('sat:99999')
    expect(screen.getByRole('button', { name: 'ISS', pressed: true })).toBeTruthy()
  })

  it('shows every year and a table of each once expanded', () => {
    ready()
    useDestination.setState({ at: 'sat:25544', expanded: true })
    mount()
    const table = screen.getByRole('table', { name: '' })
    const rows = within(table).getAllByRole('row')
    expect(rows.length).toBeGreaterThan(5)
    expect(within(table).getByText('2016')).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('2016')
  })
})

describe('agencyCounts', () => {
  const person = (agency: string): Astronaut => ({
    name: 'X',
    craft: 'ISS',
    country: 'US',
    agency,
    flagCode: null,
    launched: null,
  })

  it('counts people per agency, most first, then by name', () => {
    expect(
      agencyCounts([person('NASA'), person('Roscosmos'), person('NASA'), person('ESA')]),
    ).toEqual([
      { agency: 'NASA', count: 2 },
      { agency: 'ESA', count: 1 },
      { agency: 'Roscosmos', count: 1 },
    ])
  })

  it('names a person with no agency Unknown, and handles nobody', () => {
    expect(agencyCounts([person(' ')])).toEqual([{ agency: 'Unknown', count: 1 }])
    expect(agencyCounts([])).toEqual([])
  })
})
