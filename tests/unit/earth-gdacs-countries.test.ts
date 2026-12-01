import { describe, expect, it } from 'vitest'

import { gdacsCountries } from '@/next/earth/gdacsCountries'

describe('gdacsCountries (#356)', () => {
  it('drops empty entries so there is no double comma', () => {
    expect(gdacsCountries('Aruba, , Brazil')).toBe('Aruba, Brazil')
  })

  it('names each country once, keeping first-seen order', () => {
    expect(gdacsCountries('Aruba, Brazil, Colombia, Aruba, Brazil')).toBe('Aruba, Brazil, Colombia')
  })

  it('dedupes ignoring case and stray spaces', () => {
    expect(gdacsCountries(' brazil ,Brazil,  BRAZIL')).toBe('brazil')
  })

  it('returns an empty string for an empty or blank list', () => {
    expect(gdacsCountries('')).toBe('')
    expect(gdacsCountries(' , ,')).toBe('')
  })

  it('leaves a single country as it came', () => {
    expect(gdacsCountries('Chile')).toBe('Chile')
  })
})
