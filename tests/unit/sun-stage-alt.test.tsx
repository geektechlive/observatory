/**
 * The disc image's alt text is words, not the wavelength key ("Sun at 0171" read as
 * "zero one seven one", #299). One per button of the wavelength group.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SunStage } from '@/components/stage/SunStage'

vi.mock('@/hooks/useSdoTimes', () => ({ useSdoTimes: () => ({ data: undefined }) }))
vi.mock('@/hooks/useSolarActivity', () => ({ useSolarActivity: () => ({ data: undefined }) }))
vi.mock('@/hooks/useImageBucket', () => ({ useImageBucket: () => 1 }))

afterEach(cleanup)

const EXPECTED: readonly (readonly [string, string])[] = [
  ['171Å', 'The Sun in extreme ultraviolet, 171 Å (SDO AIA)'],
  ['193Å', 'The Sun in extreme ultraviolet, 193 Å (SDO AIA)'],
  ['304Å', 'The Sun in extreme ultraviolet, 304 Å (SDO AIA)'],
  ['Magnetogram', 'The Sun’s magnetic field, a magnetogram (SDO HMI)'],
  ['Composite', 'The Sun in extreme ultraviolet, 211, 193 and 171 Å combined (SDO AIA)'],
]

describe('SunStage disc alt text', () => {
  it.each(EXPECTED)('reads %s as words', (button, alt) => {
    render(<SunStage />)
    fireEvent.click(screen.getByRole('button', { name: button }))
    const img = document.querySelector('img')
    expect(img?.getAttribute('alt')).toBe(alt)
    expect(img?.getAttribute('alt')).not.toMatch(/\b0\d{3}\b|HMIB|211193171/)
  })
})
