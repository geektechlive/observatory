/**
 * The footer's credits (#288): the strip carries the credit to cosmo-tui and its author, which is
 * a licence term of the port, and a way to About. The classic `Footer` it was once pinned against
 * went at the flip (#292), so the words and links are pinned here.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Credits } from '@/next/chrome/Credits'

afterEach(cleanup)

describe('Credits', () => {
  it('carries the credit sentences and links', () => {
    render(<Credits />)
    const text = screen.getByRole('contentinfo').textContent
    for (const phrase of [
      'Inspired by',
      'cosmo-tui',
      'Data from NASA',
      'Built by Chris Favero',
      'Source on GitHub',
    ]) {
      expect(text, phrase).toContain(phrase)
    }
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('https://github.com/irahulstomar/cosmo-tui')
    expect(hrefs).toContain('https://github.com/geektechlive/observatory')
  })

  it('has a Sources button for About and no preview badge', () => {
    render(<Credits />)
    expect(screen.getByRole('button', { name: 'Sources' })).toBeTruthy()
    expect(screen.queryByText('Leave preview')).toBeNull()
    expect(screen.queryByText('Preview')).toBeNull()
  })
})
