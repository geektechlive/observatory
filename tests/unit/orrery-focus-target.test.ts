import { describe, expect, it } from 'vitest'

import { focusTarget } from '@/components/orrery/focusTarget'

/** What a pick sends the camera to, and which key the landed mark names (#349). */
describe('focusTarget', () => {
  const parents = new Map([['naif:501', 'Jupiter']])

  it('sends a moon to its planet but names the moon as the landing', () => {
    expect(focusTarget('naif:501', false, parents)).toEqual({
      target: 'Jupiter',
      landing: 'naif:501',
    })
  })

  it('leaves a moon with a stop of its own alone', () => {
    expect(focusTarget('naif:301', true, new Map([['naif:301', 'Earth']]))).toEqual({
      target: 'naif:301',
      landing: 'naif:301',
    })
  })

  it('leaves anything that is no moon alone', () => {
    expect(focusTarget('Mars', false, parents)).toEqual({ target: 'Mars', landing: 'Mars' })
  })
})
