import { describe, expect, it } from 'vitest'

import { ISS_LABEL_FONT, warmBasemapPaint } from '@/lib/basemap'
import { contrastRatio } from '@/lib/color'

const HEX = /^#[0-9a-f]{6}$/

describe('warmBasemapPaint (#41: CARTO is a vector style, so retheme it, do not filter it)', () => {
  it('paints the background as land: in dark-matter the background IS the land', () => {
    const background = warmBasemapPaint({ id: 'background', type: 'background' })[0]?.value ?? ''
    const landcover = warmBasemapPaint({ id: 'landcover', type: 'fill' })[0]?.value ?? ''
    expect(background).toMatch(HEX)
    expect(background).toBe(landcover)
  })

  it('makes water clearly darker than land, like the globe grade', () => {
    const water = warmBasemapPaint({ id: 'water', type: 'fill' })[0]?.value ?? ''
    const land = warmBasemapPaint({ id: 'background', type: 'background' })[0]?.value ?? ''
    expect(contrastRatio(land, water)).toBeGreaterThan(1.25)
  })

  it('keeps borders quiet: a seam, not a copper web (under 3:1 against land)', () => {
    const land = warmBasemapPaint({ id: 'background', type: 'background' })[0]?.value ?? ''
    const border =
      warmBasemapPaint({ id: 'boundary_country_outline', type: 'line' })[0]?.value ?? ''
    expect(contrastRatio(border, land)).toBeLessThan(3)
    expect(contrastRatio(border, land)).toBeGreaterThan(1.3)
  })

  it('draws boundaries in copper and roads as faint seams', () => {
    const boundary = warmBasemapPaint({ id: 'boundary_country_outline', type: 'line' })
    const road = warmBasemapPaint({ id: 'road_major_case', type: 'line' })
    expect(boundary[0]?.property).toBe('line-color')
    expect(road[0]?.property).toBe('line-color')
    expect(boundary[0]?.value).not.toBe(road[0]?.value)
  })

  it('leaves layers it does not own alone (data layers, rasters, symbols)', () => {
    expect(warmBasemapPaint({ id: 'gibs-layer', type: 'raster' })).toEqual([])
    expect(warmBasemapPaint({ id: 'place_label', type: 'symbol' })).toEqual([])
  })

  it('every painted value is a hex MapLibre can parse (it rejects oklch)', () => {
    for (const layer of [
      { id: 'background', type: 'background' },
      { id: 'water', type: 'fill' },
      { id: 'park', type: 'fill' },
      { id: 'building', type: 'fill' },
      { id: 'waterway', type: 'line' },
      { id: 'tunnel_path', type: 'line' },
    ]) {
      for (const p of warmBasemapPaint(layer)) expect(p.value).toMatch(HEX)
    }
  })
})

// #379: CARTO's glyph server answers 404 for a stack its styles do not name, and the label then
// never draws. These are the distinct text-font values in
// https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json (the labelled sibling of the
// dark-matter-nolabels style the map loads, which names none), fetched 2026-12-02. The first one
// was checked: .../fonts/Montserrat%20SemiBold,Open%20Sans%20Bold,Noto%20Sans%20Regular,Noto%20Sans%20CJK%20JP%20Regular/0-255.pbf is HTTP 200.
const CARTO_FONT_STACKS: string[][] = [
  ['Montserrat SemiBold', 'Open Sans Bold', 'Noto Sans Regular', 'Noto Sans CJK JP Regular'],
  ['Montserrat Medium', 'Open Sans Regular', 'Noto Sans Regular', 'Noto Sans CJK JP Regular'],
  [
    'Montserrat Regular Italic',
    'Open Sans Italic',
    'Noto Sans Regular',
    'Noto Sans CJK JP Regular',
  ],
  [
    'Montserrat SemiBold Italic',
    'Open Sans Italic',
    'Noto Sans Regular',
    'Noto Sans CJK JP Regular',
  ],
]

describe('ISS_LABEL_FONT (#379)', () => {
  it('is a font stack the CARTO style lists, so the glyph server answers 200', () => {
    expect(CARTO_FONT_STACKS).toContainEqual(ISS_LABEL_FONT)
  })
})
