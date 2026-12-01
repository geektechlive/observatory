import { describe, expect, it } from 'vitest'

import {
  approachContext,
  auFromSun,
  craftContext,
  L1_CONTEXT,
  moonContext,
  planetContext,
  smallBodyContext,
} from '@/components/orrery/contextLine'

describe('the destination panel context line (#346)', () => {
  it('formats a distance with one decimal under 100 au and none past it', () => {
    expect(auFromSun(5.2038)).toBe('5.2 au from the Sun')
    expect(auFromSun(169.7)).toBe('170 au from the Sun')
  })

  it('names a planet by its kind and its distance from the Sun', () => {
    expect(planetContext('Jupiter', 5.3)).toBe('Gas giant, 5.3 au from the Sun')
    expect(planetContext('Neptune', 29.9)).toBe('Ice giant, 29.9 au from the Sun')
    expect(planetContext('Mars', 1.5)).toBe('Rocky planet, 1.5 au from the Sun')
  })

  it('describes the Sun as a star without a distance', () => {
    expect(planetContext('Sun', null)).toBe('The star at the centre of the solar system')
  })

  it('says only the kind when the distance is not known', () => {
    expect(planetContext('Saturn', null)).toBe('Gas giant')
  })

  it('describes a craft by its category and distance', () => {
    expect(craftContext({ category: 'spacecraft', group: 'deep-space' }, 169.7)).toBe(
      'Spacecraft, 170 au from the Sun',
    )
    expect(craftContext({ category: 'space_telescope', group: 'l1' }, null)).toBe(
      'Space telescope at the Sun-Earth L1 point',
    )
  })

  it('describes a moon by its planet, and Earth’s Moon by Earth', () => {
    expect(moonContext('Jupiter')).toBe('Moon of Jupiter')
    expect(moonContext('Earth')).toBe('Earth’s Moon')
  })

  it('describes small bodies by kind and distance', () => {
    expect(smallBodyContext('comets', 3.2)).toBe('Comet, 3.2 au from the Sun')
    expect(smallBodyContext('dwarfs', 67.9)).toBe('Dwarf planet, 67.9 au from the Sun')
    expect(smallBodyContext('interstellar', null)).toBe('Interstellar object')
    expect(smallBodyContext('asteroids', null)).toBe('Asteroid')
  })

  it('describes L1 and a close approach', () => {
    expect(L1_CONTEXT).toBe('Sun-Earth Lagrange point, 1.5 million km sunward of Earth')
    expect(approachContext(0.0052)).toBe('Asteroid passing Earth at 2.0 lunar distances')
    expect(approachContext(0.0026)).toBe('Asteroid passing Earth at 1.0 lunar distance')
  })
})
