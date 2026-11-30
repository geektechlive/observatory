import { describe, expect, it } from 'vitest'

import { fadeEdge } from '@/next/destination/tabFade'

describe('fadeEdge', () => {
  it('is none when every tab fits', () => {
    expect(fadeEdge(0, 400, 400)).toBeUndefined()
  })

  it('fades the end of a row that has more to the right', () => {
    expect(fadeEdge(0, 400, 640)).toBe('end')
  })

  it('fades the start once scrolled, and both while in the middle', () => {
    expect(fadeEdge(240, 400, 640)).toBe('start')
    expect(fadeEdge(100, 400, 640)).toBe('both')
  })

  it('ignores a sub-pixel overflow', () => {
    expect(fadeEdge(0, 400, 400.6)).toBeUndefined()
  })

  it('treats exactly 1 px of slack as none and more than 1 px as an edge', () => {
    expect(fadeEdge(0, 400, 401)).toBeUndefined()
    expect(fadeEdge(0, 400, 401.5)).toBe('end')
    expect(fadeEdge(1, 400, 401)).toBeUndefined()
    expect(fadeEdge(1.5, 400, 401.5)).toBe('start')
  })
})
