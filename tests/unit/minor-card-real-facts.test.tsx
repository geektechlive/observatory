/**
 * The look A card reads the Inspector's rows by label (#345), so a renamed label in a classic facts
 * component would quietly empty a number. These render the real components for a craft, an
 * asteroid, a moon, a comet and a satellite and check the lead the card builds from each, so a
 * rename fails here. (A planet and a satellite are also pinned in minor-card-lead.test.tsx.)
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CraftFacts } from '@/components/orrery/CraftFacts'
import { Inspector } from '@/components/orrery/Inspector'
import { MoonFacts } from '@/components/orrery/MoonFacts'
import { AsteroidFacts } from '@/components/orrery/NearFacts'
import type { SatInfo } from '@/components/orrery/three/OrreryRenderer'
import type { MoonBody } from '@/lib/orrery/moonState'
import type { SmallBodyEntry } from '@/lib/orrery/smallBodyView'
import { readFacts } from '@/next/destination/minor/facts'
import { buildLead } from '@/next/destination/minor/lead'
import { OrreryTrackSchema } from '@/schemas/orreryBodies'
import { OrreryNeoSchema } from '@/schemas/orreryNeo'
import type { OrrerySmallBody } from '@/schemas/orrerySmallBodies'

// The comet card's sky button reads the Tonight slice; these tests are about the rows.
vi.mock('@/hooks/useCometsTonight', () => ({
  useCometsTonight: () => ({ data: undefined, error: null }),
}))

afterEach(cleanup)

const JD0 = 2461000.5
const msOf = (jd: number) => (jd - 2440587.5) * 86_400_000
const labels = (numbers: readonly { label: string }[]) => numbers.map((n) => n.label)

describe('the lead built from the real facts components (#345)', () => {
  it('a craft: its four numbers and its mission line', () => {
    const track = OrreryTrackSchema.parse({
      id: 'naif:-96',
      naifId: '-96',
      name: 'Parker Solar Probe',
      mission: 'Touching the Sun (NASA)',
      category: 'spacecraft',
      group: 'mission',
      target: 'Parker Solar Probe (spacecraft) (-96)',
      observedUntil: null,
      availableFrom: null,
      availableTo: null,
      fine: null,
      coarse: { start: JD0, step: 1, samples: [0.3, 0, 0, 0.3, 0.003, 0] },
    })
    const { container } = render(
      <CraftFacts
        track={track}
        earth={null}
        jd={JD0 + 0.5}
        simMs={msOf(JD0 + 0.5)}
        link={undefined}
      />,
    )

    const lead = buildLead('naif:-96', readFacts(container))

    expect(labels(lead.numbers)).toEqual([
      'From the Sun',
      'From Earth',
      'Light time',
      expect.stringMatching(/^(Toward Earth|Away from Earth)$/),
    ])
    expect(lead.sentence).toBe('Touching the Sun (NASA)')
    expect(lead.table.map((r) => r.label)).toEqual(['Deep Space Network'])
    expect(lead.credits.map((c) => c.label)).toContain('Source')
  })

  it('an asteroid: how far, light time, speed and the closest pass', () => {
    const raw = JSON.parse(
      readFileSync(join(import.meta.dirname, 'fixtures/neo/orrery-neo-trim.json'), 'utf8'),
    ) as { neo: unknown; earth: unknown }
    const neo = OrreryNeoSchema.parse(raw.neo)
    const earth = OrreryTrackSchema.parse(raw.earth)
    const approach = neo.approaches.find((a) => a.id === 'sb:2026 VY2')
    if (!approach) throw new Error('fixture')
    const jd = approach.closeApproach.jd - 1
    const { container } = render(
      <AsteroidFacts approach={approach} neo={neo} earth={earth} jd={jd} simMs={msOf(jd)} />,
    )

    const lead = buildLead('sb:2026 VY2', readFacts(container))

    expect(labels(lead.numbers)).toEqual([
      'From Earth now',
      'Light time',
      expect.stringMatching(/^(Toward Earth|Away from Earth)$/),
      'Closest approach',
    ])
    expect(lead.sentence).toMatch(/^A near-Earth asteroid that passes within .+ LD of Earth on /)
    expect(lead.table.map((r) => r.label)).toContain('Speed past Earth')
  })

  it('a moon: its distance from its planet, its period and its mean distance', () => {
    const moon: MoonBody = {
      key: 'naif:501',
      name: 'Io',
      parent: 'Jupiter',
      periodDays: 1.77,
      semiMajorAxisKm: 421_800,
      center: '@599',
      target: 'Io (501)',
      spans: [],
      relative: () => ({
        position: { x: 0.00282, y: 0, z: 0 },
        velocity: { x: 0, y: 0, z: 0 },
        resolution: 'fine',
      }),
    }
    const { container } = render(<MoonFacts moon={moon} jd={JD0} simMs={msOf(JD0)} />)

    const lead = buildLead('naif:501', readFacts(container))

    expect(labels(lead.numbers)).toEqual(['From Jupiter', 'Orbital period', 'Mean distance'])
    expect(lead.sentence).toBe('A moon of Jupiter that orbits every 1.77 d.')
  })

  it('a comet: its distances and light time, in one plain sentence', () => {
    const START = 2461326.5
    const body: OrrerySmallBody = {
      id: 'sb:1004035',
      spkid: '1004035',
      des: 'C/2024 T5',
      name: 'C/2024 T5 (ATLAS)',
      kind: 'comet',
      interstellar: false,
      discovered: null,
      magnitude: 13.2,
      m1: 8,
      k1: 10,
      h: null,
      elements: { epochJd: 2461055.5, e: 1.00224, q: 3.84, tp: START, om: 0, w: 0, i: 30 },
      elementsSource: 'horizons',
      vInfKms: null,
      solution: {
        ref: 'JPL#55',
        date: '2026-11-09',
        observations: 1981,
        dataArc: { from: '2024-10-02', to: '2026-11-09' },
      },
      target: 'ATLAS (C/2024 T5)',
      availableFrom: null,
      availableTo: null,
      fine: { start: START, step: 1, samples: [3, 1, 0, 0, 0, 0, 3, 1.01, 0, 0, 0.01, 0] },
      coarse: null,
    }
    const entry: SmallBodyEntry = { key: body.id, label: body.name, group: 'comets', body }
    const { container } = render(
      <Inspector
        body={body.id}
        simMs={msOf(START + 0.5)}
        smallBody={entry}
        onClose={() => undefined}
      />,
    )

    const lead = buildLead(body.id, readFacts(container))

    expect(labels(lead.numbers)).toContain('From the Sun')
    expect(lead.sentence).toMatch(/^It is .+ from the Sun/)
  })

  it('a satellite: its height, from the real satellite facts', () => {
    const info: SatInfo = {
      key: 'sat:25544',
      noradId: '25544',
      name: 'ISS (ZARYA)',
      group: 'stations',
      epochMs: msOf(JD0),
      teme: [6_800, 0, 0],
    }
    const { container } = render(
      <Inspector body="sat:25544" simMs={msOf(JD0)} satellite={info} onClose={() => undefined} />,
    )

    expect(labels(buildLead('sat:25544', readFacts(container)).numbers)).toContain('Height')
  })
})
