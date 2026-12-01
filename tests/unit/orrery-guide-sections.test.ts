import { describe, expect, it } from 'vitest'

import {
  CORNER_SECTIONS,
  DATA_SOURCES,
  SECTIONS,
  sectionText,
} from '@/components/orrery/guide/sections'
import { GLOSSARY_IDS } from '@/lib/orrery/glossary'
import { SOURCES } from '@/lib/orrery/sources'

describe('the guide reference sections (#159)', () => {
  it('covers every topic in the brief, in order', () => {
    expect(SECTIONS.map((s) => s.id)).toEqual([
      'getting-around',
      'controls',
      'time',
      'finding',
      'inspector',
      'colours',
      'scale',
      'data',
    ])
  })

  // The folding rail cut each switch hint to one line (#273); what was cut lives here.
  it('keeps the detail the rail’s hints no longer carry', () => {
    const controls = SECTIONS.find((s) => s.id === 'controls')
    const text = controls ? sectionText(controls) : ''
    for (const fact of [
      'Goldstone, Madrid and Canberra',
      'Psyche, Lucy, Solar Orbiter and BepiColombo',
      '1.5 million km',
      'bigger than about 140 m',
      'within 100 years',
      '19 lunar distances',
      'Tiangong',
      'about 0.5 MB',
      'Fengyun-1C',
      'Cosmos 2251',
    ]) {
      expect(text, fact).toContain(fact)
    }
  })

  it('writes no em or en dashes', () => {
    // The Earth–Moon button's own name is the one place an en dash belongs.
    for (const s of SECTIONS) {
      expect(sectionText(s).replaceAll('Earth–Moon', ''), s.id).not.toMatch(/[–—]/)
    }
  })

  it('only points at glossary terms that exist', () => {
    for (const s of SECTIONS) {
      for (const b of s.blocks) {
        if (b.kind === 'terms') for (const id of b.ids) expect(GLOSSARY_IDS).toContain(id)
      }
    }
  })

  it('points to the satellite browser (#158) for finding a satellite without its name', () => {
    const finding = SECTIONS.find((s) => s.id === 'finding')
    const text = finding ? sectionText(finding) : ''
    expect(text).toContain('Browse satellites')
    expect(text).toContain('without knowing its name')
  })

  it('explains the Dwarf planets switch, its coverage and its colour (#99 item 8)', () => {
    const finding = SECTIONS.find((s) => s.id === 'finding')
    const text = finding ? sectionText(finding) : ''
    expect(text).toContain('Dwarf planets')
    expect(text).toContain('1600 to 2500')
    expect(text).toContain('barycentre')
    const colours = SECTIONS.find((s) => s.id === 'colours')
    const tones = colours?.blocks.flatMap((b) => (b.kind === 'marks' ? b.items : []))
    expect(tones?.some((t) => t.tone === 'dwarf')).toBe(true)
  })

  it('gives every data source a link, what it gives and how fresh it is', () => {
    const known = new Set(SOURCES.map((s) => s.id))
    expect(DATA_SOURCES.length).toBeGreaterThanOrEqual(8)
    for (const d of DATA_SOURCES) {
      // Every guide entry is in the Data sources list (#207), so the two agree.
      expect(d.sourceId !== undefined && known.has(d.sourceId), d.name).toBe(true)
      expect(d.url, d.name).toMatch(/^https:\/\//)
      expect(d.fresh.length, d.name).toBeGreaterThan(10)
      expect(d.gives.length, d.name).toBeGreaterThan(10)
    }
    for (const name of [
      'JPL Horizons',
      'JPL Close Approach Data',
      'JPL Scout',
      'ESA NEOCC',
      'CelesTrak',
      'Space-Track.org',
      'ESA DISCOSweb',
      'NOAA GOES SUVI',
    ]) {
      expect(DATA_SOURCES.map((d) => d.name)).toContain(name)
    }
  })

  it('explains every source in the Data sources list, at the same link (#207)', () => {
    for (const s of SOURCES) {
      const d = DATA_SOURCES.find((x) => x.sourceId === s.id)
      expect(d?.url, s.id).toBe(s.docs)
    }
  })

  it('links to the final address, not one that redirects (#207)', () => {
    for (const d of DATA_SOURCES) expect(d.url, d.name).not.toContain('www.swpc.noaa.gov')
  })
})

describe('the guide on the redesign’s home (#288)', () => {
  it('says where Find, the Guide and Controls are, and drops the rail’s "always open" Learn and Find', () => {
    const corner = CORNER_SECTIONS.find((s) => s.id === 'controls')
    const classic = SECTIONS.find((s) => s.id === 'controls')
    const text = corner ? sectionText(corner) : ''
    expect(text).toContain('in the corner at the top of the page')
    expect(text).toContain('Controls opens this panel')
    expect(text).not.toContain('Learn, Find and View are always open')
    expect(classic ? sectionText(classic) : '').toContain('Learn, Find and View are always open')
  })

  it('is the classic guide in every other word', () => {
    expect(CORNER_SECTIONS.map((s) => s.id)).toEqual(SECTIONS.map((s) => s.id))
    for (const s of SECTIONS) {
      if (s.id === 'controls' || s.id === 'getting-around') continue
      expect(
        CORNER_SECTIONS.find((c) => c.id === s.id),
        s.id,
      ).toEqual(s)
    }
    const classic = SECTIONS.find((s) => s.id === 'controls')
    const corner = CORNER_SECTIONS.find((s) => s.id === 'controls')
    expect(corner?.blocks.slice(1)).toEqual(classic?.blocks.slice(1))
  })

  it('says Back out, Back, Esc and a click on empty space fly the camera back out to the system (#304)', () => {
    const corner = CORNER_SECTIONS.find((s) => s.id === 'getting-around')
    const classic = SECTIONS.find((s) => s.id === 'getting-around')
    const text = corner ? sectionText(corner) : ''
    expect(text).toContain('back out to the whole solar system')
    expect(text).toContain('Back out to the solar system')
    expect(text).toContain('Back')
    expect(text).toContain('stays where you put it')
    expect(text).not.toContain('stays with it')
    // The classic page still says what it did, word for word.
    expect(classic ? sectionText(classic) : '').toContain(
      'the camera stays with it until you slide',
    )
  })

  it('says "panel", not "inspector", in its own Getting around text, and explains places and tabs', () => {
    const corner = CORNER_SECTIONS.find((s) => s.id === 'getting-around')
    const text = corner ? sectionText(corner) : ''
    expect(text).not.toContain('inspector')
    expect(text).toContain('open its panel')
    expect(text).toContain('Places and tabs:')
    expect(text).toContain('Expand')
    expect(text).toContain('handle')
    const classic = SECTIONS.find((s) => s.id === 'getting-around')
    expect(classic ? sectionText(classic) : '').toContain('open its inspector')
    expect(classic ? sectionText(classic) : '').not.toContain('Places and tabs')
  })

  it('changes only one item of Getting around and adds Places and tabs and Pause motion', () => {
    const corner = CORNER_SECTIONS.find((s) => s.id === 'getting-around')
    const classic = SECTIONS.find((s) => s.id === 'getting-around')
    const list = (sec: typeof corner) => {
      const b = sec?.blocks.find((x) => x.kind === 'list')
      return b && 'items' in b ? b.items : []
    }
    const a = list(corner)
    const b = list(classic)
    expect(a).toHaveLength(b.length + 2)
    expect(a.slice(0, b.length).filter((item, i) => item !== b[i])).toHaveLength(1)
    expect(corner?.blocks[0]).toEqual(classic?.blocks[0])
  })

  it('writes no em or en dashes', () => {
    for (const s of CORNER_SECTIONS) {
      expect(sectionText(s).replaceAll('Earth–Moon', ''), s.id).not.toMatch(/[–—]/)
    }
  })
})
