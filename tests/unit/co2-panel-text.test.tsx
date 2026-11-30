/**
 * The CO₂ panel names its source truthfully (#288, the owner's fix-stale-text rule): NOAA's file is
 * the average of four baseline observatories, not Mauna Loa alone (its own header says so).
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Co2Panel } from '@/components/panels/Co2Panel'

interface Query {
  data: unknown
  error: Error | null
  isLoading: boolean
  dataUpdatedAt: number
}
const state = vi.hoisted((): { query: Query } => ({
  query: { data: undefined, error: null, isLoading: false, dataUpdatedAt: 0 },
}))

vi.mock('@/hooks/useCo2', () => ({ useCo2: () => state.query }))

afterEach(cleanup)
beforeEach(() => {
  state.query.data = undefined
  state.query.error = null
  state.query.isLoading = false
})

describe('Co2Panel text', () => {
  it('says the trend is NOAA’s, from four baseline observatories, not Mauna Loa', () => {
    state.query.data = {
      ppm: 426.1,
      yearAgo: 423.7,
      date: '2026-10-01',
      updatedAt: new Date().toISOString(),
    }
    render(<Co2Panel />)
    expect(screen.getByText('Global trend · NOAA, four baseline observatories')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Mauna Loa')
  })

  it('says the NOAA feed did not answer when there is no reading', () => {
    state.query.error = new Error('503')
    render(<Co2Panel />)
    expect(screen.getByText('The NOAA CO₂ feed did not answer')).toBeTruthy()
    expect(document.body.textContent).not.toContain('Mauna Loa')
  })
})
