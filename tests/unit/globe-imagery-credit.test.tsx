import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { GlobeImageryCredit } from '@/components/globe/GlobeImageryCredit'

afterEach(cleanup)

// The classic globe draws NASA's day map and the Black Marble night map; the credit is
// a licence term (#179, #312).
describe('GlobeImageryCredit', () => {
  it('credits the day map and the Black Marble night map by name', () => {
    const { container } = render(<GlobeImageryCredit />)
    const text = container.textContent
    expect(text).toBe('Earth imagery: NASA Blue Marble, Black Marble (VIIRS)')
  })

  it('links to NASA GIBS, which serves the maps, and opens it safely', () => {
    render(<GlobeImageryCredit />)
    const link = screen.getByRole('link', { name: /Black Marble/ })
    expect(link.getAttribute('href')).toMatch(/^https:\/\/www\.earthdata\.nasa\.gov\/.*gibs/)
    expect(link.getAttribute('rel')).toContain('noreferrer')
  })
})
