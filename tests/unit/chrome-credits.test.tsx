/**
 * The footer's credits (#288): the preview's strip says what the classic `Footer` says, with the
 * same links, plus a way to About. Pinned against `Footer.tsx` so the two cannot drift apart: the
 * credit to cosmo-tui and its author is a licence term of the port.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Credits } from '@/next/chrome/Credits'

afterEach(cleanup)

const classic = readFileSync(
  join(import.meta.dirname, '../../src/components/footer/Footer.tsx'),
  'utf8',
)

describe('Credits', () => {
  it('carries every sentence and link of the classic footer', () => {
    render(<Credits />)
    const text = screen.getByRole('contentinfo').textContent
    for (const phrase of [
      'Inspired by',
      'cosmo-tui',
      'Data from NASA',
      'Built by Chris Favero',
      'Source on GitHub',
    ]) {
      expect(classic, `classic footer: ${phrase}`).toContain(phrase)
      expect(text, phrase).toContain(phrase)
    }
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    for (const href of [
      'https://github.com/irahulstomar/cosmo-tui',
      'https://github.com/geektechlive/observatory',
    ]) {
      expect(classic).toContain(href)
      expect(hrefs).toContain(href)
    }
  })

  it('keeps the way out of the preview, and a Sources button for About', () => {
    render(<Credits />)
    expect(screen.getByRole('link', { name: 'Leave preview' }).getAttribute('href')).toBe(
      '/?next=0',
    )
    expect(screen.getByRole('button', { name: 'Sources' })).toBeTruthy()
  })
})
