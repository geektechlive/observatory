import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Inspector } from '@/components/orrery/Inspector'
import type { SatInfo } from '@/components/orrery/three/OrreryRenderer'
import { BODY_IMAGERY } from '@/lib/orrery/imagery'
import { type Facts, readFacts } from '@/next/destination/minor/facts'
import { buildLead } from '@/next/destination/minor/lead'

afterEach(cleanup)

const SIM_MS = Date.UTC(2026, 10, 28)

/** The facts the real Inspector renders for a key, read back as the card reads them. */
function inspected(body: string, extra: { satellite?: SatInfo } = {}): Facts {
  const { container } = render(
    <Inspector body={body} simMs={SIM_MS} onClose={() => {}} {...extra} />,
  )
  return readFacts(container)
}

/** A card's facts from markup shaped like the classic components' (Readout and Label carry data-tone). */
function fromHtml(html: string): Facts {
  const root = document.createElement('div')
  root.innerHTML = html
  return readFacts(root)
}

const labels = (numbers: readonly { label: string }[]) => numbers.map((n) => n.label)

describe('the minor-object card lead (#345)', () => {
  describe('a planet', () => {
    it('leads with its distances, light time and speed, in the Inspector’s own numbers', () => {
      const facts = inspected('Jupiter')

      const lead = buildLead('Jupiter', facts)

      expect(labels(lead.numbers)).toEqual([
        'From the Sun',
        'From Earth',
        'Light time',
        expect.stringMatching(/^(Toward Earth|Away from Earth)$/),
      ])
      expect(lead.numbers[0]?.value).toBe(facts.rows.get('From the Sun')?.primary)
      expect(lead.numbers[0]?.value).toMatch(/\d.* (million km|au)$/)
      expect(lead.numbers[3]?.value).toMatch(/^\d+\.\d km\/s$/)
    })

    it('says one plain sentence about where it is', () => {
      const lead = buildLead('Jupiter', inspected('Jupiter'))

      expect(lead.sentence).toMatch(
        /^Jupiter is .+ from the Sun and .+ from Earth; its light takes .+ to reach us\.$/,
      )
      expect(lead.sentence).toContain('light takes')
    })

    it('keeps the source and the imagery credit on the foot, with the credit’s link', () => {
      const lead = buildLead('Jupiter', inspected('Jupiter'))

      const credit = lead.credits.find((c) => c.label === 'Imagery credit')
      expect(credit?.text).toContain(BODY_IMAGERY.Jupiter.credit)
      expect(credit?.href).toBe(BODY_IMAGERY.Jupiter.creditUrl)
      expect(lead.credits.some((c) => c.label === 'Source')).toBe(true)
    })

    it('puts what the picture is in the short table, not the model accuracy', () => {
      const lead = buildLead('Jupiter', inspected('Jupiter'))

      expect(lead.table.map((r) => r.label)).toEqual(['Imagery', 'Mission'])
    })

    it('reads the imagery row as sentences, not two phrases run together', () => {
      const lead = buildLead('Jupiter', inspected('Jupiter'))

      expect(lead.table[0]?.value).toBe('True colour. Near natural colour.')
    })
  })

  describe('a spacecraft', () => {
    const craft = fromHtml(`
      <p><span data-tone="faint">Spacecraft</span> <span data-tone="faint">NAIF -159</span></p>
      <p>Europa Clipper: NASA's orbiter that will fly past Europa.</p>
      <dl>
        <dt>From the Sun</dt><dd><span data-tone="default">4.1<span>au</span></span></dd>
        <dt>From Earth</dt><dd><span data-tone="default">3.2<span>au</span></span> <span data-tone="faint">478 million km</span></dd>
        <dt>Light time</dt><dd><span data-tone="default">26.6 min</span></dd>
        <dt>Seen from Earth</dt><dd><span data-tone="default">12.4<span>km/s</span></span> <span data-tone="faint">receding</span></dd>
        <dt>Deep Space Network</dt><dd>Not in contact now</dd>
        <dt>Source</dt><dd>JPL Horizons</dd>
        <dt>Shape</dt><dd><a href="https://example.test/clipper">3D model: NASA</a><br>Points at Earth · not to scale</dd>
      </dl>`)

    it('leads with the same four numbers, the speed named for its direction', () => {
      const lead = buildLead('naif:-159', craft)

      expect(lead.numbers).toEqual([
        { label: 'From the Sun', value: '4.1 au' },
        { label: 'From Earth', value: '3.2 au' },
        { label: 'Light time', value: '26.6 min' },
        { label: 'Away from Earth', value: '12.4 km/s' },
      ])
    })

    it('uses its mission line as the sentence and shows DSN contact in the table', () => {
      const lead = buildLead('naif:-159', craft)

      expect(lead.sentence).toBe("Europa Clipper: NASA's orbiter that will fly past Europa.")
      expect(lead.table).toEqual([{ label: 'Deep Space Network', value: 'Not in contact now' }])
    })

    it('keeps the model credit and its link on the foot', () => {
      const lead = buildLead('naif:-159', craft)

      expect(lead.credits).toContainEqual({
        label: 'Model',
        text: '3D model: NASA · Points at Earth · not to scale',
        href: 'https://example.test/clipper',
      })
    })
  })

  describe('an asteroid', () => {
    const asteroid = fromHtml(`
      <p><span data-tone="faint">Near-Earth asteroid</span> <span data-tone="faint">2024 YR4</span></p>
      <p>Drawn in the Earth frame.</p>
      <dl>
        <dt>From Earth now</dt><dd><span data-tone="default">12.3<span>LD</span></span> <span data-tone="faint">4,700,000 km</span></dd>
        <dt>Seen from Earth</dt><dd><span data-tone="default">8.0<span>km/s</span></span> <span data-tone="faint">approaching</span></dd>
        <dt>Light time</dt><dd><span data-tone="default">15.7 s</span></dd>
      </dl>
      <dl>
        <dt>Closest approach</dt><dd><span data-tone="default">0.8<span>LD</span></span> <span data-tone="faint">2026-12-22 14:00 UTC</span><span>long uncertainty text</span></dd>
        <dt>Speed past Earth</dt><dd><span data-tone="default">13.0<span>km/s</span></span></dd>
        <dt>Size</dt><dd>40 to 90 m</dd>
      </dl>`)

    it('leads with how far, how fast, light time and the closest pass', () => {
      const lead = buildLead('ad:2024YR4', asteroid)

      expect(lead.numbers).toEqual([
        { label: 'From Earth now', value: '12.3 LD' },
        { label: 'Light time', value: '15.7 s' },
        { label: 'Toward Earth', value: '8.0 km/s' },
        { label: 'Closest approach', value: '0.8 LD' },
      ])
    })

    it('says when it passes closest', () => {
      const lead = buildLead('ad:2024YR4', asteroid)

      expect(lead.sentence).toBe(
        'A near-Earth asteroid that passes within 0.8 LD of Earth on 2026-12-22 14:00 UTC.',
      )
      expect(lead.table).toEqual([
        { label: 'Speed past Earth', value: '13.0 km/s' },
        { label: 'Size', value: '40 to 90 m' },
      ])
    })
  })

  describe('a satellite', () => {
    const info: SatInfo = {
      key: 'sat:25544',
      noradId: '25544',
      name: 'ISS (ZARYA)',
      group: 'stations',
      epochMs: SIM_MS - 6 * 3_600_000,
      teme: [6_800, 0, 0],
    }

    const hubble: SatInfo = { ...info, key: 'sat:20580', noradId: '20580', name: 'HST' }

    it('leads with its height and how fresh its orbit data is', () => {
      const lead = buildLead('sat:20580', inspected('sat:20580', { satellite: hubble }))

      expect(lead.numbers).toEqual([
        { label: 'Height', value: '429 km' },
        { label: 'Orbit data', value: '6 h before this date' },
      ])
    })

    it('leaves out the ISS’s height, which its plate above the card already shows (#363)', () => {
      const lead = buildLead('sat:25544', inspected('sat:25544', { satellite: info }))

      expect(lead.numbers).toEqual([{ label: 'Orbit data', value: '6 h before this date' }])
      expect(lead.sentence).not.toMatch(/429/)
    })

    it('says what it is and keeps CelesTrak as its source', () => {
      const lead = buildLead('sat:20580', inspected('sat:20580', { satellite: hubble }))

      expect(lead.sentence).toBe(
        'A satellite about 429 km up, tracked from CelesTrak’s orbit data.',
      )
      expect(lead.credits).toContainEqual({
        label: 'Source',
        text: 'CelesTrak GP data (OMM)',
        href: undefined,
      })
    })

    it('names Space-Track on the foot when its catalogue entry is known', () => {
      const facts = fromHtml(`
        <p><span data-tone="faint">Satellite</span></p>
        <dl>
          <dt>Height</dt><dd><span data-tone="default">422<span>km</span></span></dd>
          <dt>Kind</dt><dd>Payload</dd>
          <dt>Catalogued owner</dt><dd>International</dd>
          <dt>Catalogue</dt><dd>Space-Track.org (USSPACECOM) SATCAT</dd>
        </dl>`)

      const lead = buildLead('sat:20580', facts)

      expect(lead.credits.map((c) => c.text)).toContain('Space-Track.org (USSPACECOM) SATCAT')
      expect(lead.table).toEqual([
        { label: 'Kind', value: 'Payload' },
        { label: 'Catalogued owner', value: 'International' },
      ])
    })
  })

  describe('a moon', () => {
    const moon = fromHtml(`
      <p><span data-tone="faint">Moon</span></p>
      <dl>
        <dt>Planet</dt><dd>Jupiter</dd>
        <dt>From Jupiter</dt><dd><span data-tone="default">421,800<span>km</span></span></dd>
        <dt>Orbital period</dt><dd>1.77 days</dd>
        <dt>Mean distance</dt><dd>421,700 km</dd>
        <dt>Source</dt><dd>JPL Horizons · Jupiter</dd>
      </dl>`)

    it('leads with its distance from its planet, its period and its mean distance', () => {
      const lead = buildLead('naif:501', moon)

      expect(lead.numbers).toEqual([
        { label: 'From Jupiter', value: '421,800 km' },
        { label: 'Orbital period', value: '1.77 days' },
        { label: 'Mean distance', value: '421,700 km' },
      ])
      expect(lead.sentence).toBe('A moon of Jupiter that orbits every 1.77 days.')
    })
  })

  it('says how far a comet or a dwarf planet is, in one plain sentence', () => {
    const comet = fromHtml(`
      <p><span data-tone="faint">Comet</span></p>
      <dl>
        <dt>From the Sun</dt><dd><span data-tone="default">5.2<span>au</span></span></dd>
        <dt>From Earth</dt><dd><span data-tone="default">4.1<span>au</span></span></dd>
        <dt>Light time</dt><dd><span data-tone="default">34 min</span></dd>
      </dl>`)

    expect(buildLead('sbc:1', comet).sentence).toBe(
      'It is 5.2 au from the Sun and 4.1 au from Earth; its light takes 34 min to reach us.',
    )
  })

  it('copies only https links onto the credit foot', () => {
    const facts = fromHtml(`
      <p><span data-tone="faint">Planet</span></p>
      <dl>
        <dt>From the Sun</dt><dd><span data-tone="default">1<span>au</span></span></dd>
        <dt>Credit</dt><dd><a href="javascript:alert(1)">Someone</a></dd>
        <dt>Source</dt><dd><a href="http://example.test/a">Plain http</a></dd>
        <dt>Shape</dt><dd><a href="https://example.test/ok">Fine</a></dd>
      </dl>`)

    const { credits } = buildLead('Mars', facts)

    expect(credits.map((c) => c.href)).toEqual([undefined, undefined, 'https://example.test/ok'])
  })

  it('has no lead for an object whose card has no numbers yet', () => {
    const lead = buildLead('lookup:1', fromHtml('<p role="status">Loading…</p>'))

    expect(lead.numbers).toEqual([])
  })
})
