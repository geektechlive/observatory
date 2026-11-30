/**
 * The opening poster in the `/` shell (#332). Until the flip (#292) it is the preview's lazy
 * `Poster`; from the flip the build writes it into `dist/index.html` (`renderHome`), and the
 * page adopts that node instead of drawing a second one. `useOpening`'s phase stays the one
 * source of truth for when it lifts and when it goes.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { STATUS_HEX } from '@/lib/palette'
import { OpeningLayer } from '@/next/opening/OpeningLayer'
import {
  POSTER_COLOURS,
  POSTER_SHELL_FAILSAFE_S,
  shellPosterHtml,
} from '@/next/opening/shellPoster'
import { POSTER_FAILSAFE_MS } from '@/next/opening/useOpening'

type Opening = Parameters<typeof OpeningLayer>[0]['opening']

const opening = (poster: Opening['poster']): Opening => ({
  poster,
  sweep: 'idle',
  skip: () => undefined,
})

function layer(poster: Opening['poster']) {
  const hud = createRef<HTMLDivElement>()
  const live = createRef<HTMLParagraphElement>()
  return <OpeningLayer opening={opening(poster)} hud={hud} live={live} />
}

const posters = () => document.querySelectorAll('[data-next-poster]')

beforeEach(() => {
  document.body.insertAdjacentHTML('afterbegin', shellPosterHtml())
})
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

describe('a poster already in the shell (#332)', () => {
  it('is adopted: the page draws no second poster', () => {
    render(layer('shown'))

    expect(posters()).toHaveLength(1)
    expect(posters()[0]?.getAttribute('data-state')).toBe('shown')
  })

  it('lifts when the opening says lifting', () => {
    const { rerender } = render(layer('shown'))

    rerender(layer('lifting'))

    expect(posters()).toHaveLength(1)
    expect(posters()[0]?.getAttribute('data-state')).toBe('lifting')
  })

  it('is removed from the page when the opening says gone', () => {
    const { rerender } = render(layer('shown'))

    rerender(layer('gone'))

    expect(posters()).toHaveLength(0)
  })

  it('is removed at once if the phase is already gone (a failure before the first render)', () => {
    render(layer('gone'))

    expect(posters()).toHaveLength(0)
  })
})

describe('the shell poster is allowed and never fades early (#332)', () => {
  it("is allowed by the CSP: style-src keeps 'unsafe-inline' (or a hash), as the e2e runs without _headers", () => {
    const headers = readFileSync(
      join(import.meta.dirname, '..', '..', 'public', '_headers'),
      'utf8',
    )
    const styleSrc = /style-src([^;]*);/.exec(headers)?.[1] ?? ''

    expect(styleSrc).toMatch(/'unsafe-inline'|'sha256-[A-Za-z0-9+/=]+'/)
  })

  it("its CSS failsafe is a last resort: it cannot fire before useOpening's own", () => {
    const css = /animation:poster-failsafe \S+ \S+ (\d+(?:\.\d+)?)s/.exec(shellPosterHtml())

    expect(css).not.toBeNull()
    expect(Number(css?.[1]) * 1000).toBeGreaterThan(POSTER_FAILSAFE_MS)
    expect(POSTER_SHELL_FAILSAFE_S * 1000).toBeGreaterThanOrEqual(POSTER_FAILSAFE_MS + 10_000)
  })
})

describe('the shell poster stays in step with the tokens and the lazy poster (#332)', () => {
  const look = readFileSync(
    join(import.meta.dirname, '..', '..', 'src', 'next', 'look-a.css'),
    'utf8',
  )
  const token = (name: string) => new RegExp(`${name}:\\s*(#[0-9a-f]{3,6})`, 'i').exec(look)?.[1]

  it('uses the look-a hex values for the field, ink and rule', () => {
    expect(POSTER_COLOURS.field).toBe(token('--next-field'))
    expect(POSTER_COLOURS.ink).toBe(token('--next-ink'))
    expect(POSTER_COLOURS.ink3).toBe(token('--next-ink-3'))
    expect(POSTER_COLOURS.rule).toBe(token('--next-rule-strong'))
  })

  it('uses the hex of --amber (palette.ts: the status "watch" colour)', () => {
    expect(POSTER_COLOURS.amber).toBe(STATUS_HEX.watch)
  })

  it('says and draws what the lazy poster says and draws', () => {
    document.body.innerHTML = ''
    render(layer('shown'))
    const lazy = document.querySelector('[data-next-poster]') as HTMLElement
    cleanup()
    document.body.innerHTML = shellPosterHtml()
    const shell = document.querySelector('[data-next-poster]') as HTMLElement

    expect(shell.textContent).toBe(lazy.textContent)
    expect(shell.querySelectorAll('ellipse')).toHaveLength(lazy.querySelectorAll('ellipse').length)
    const dims = (el: HTMLElement) => el.querySelector('svg')?.getAttribute('viewBox')
    expect(dims(shell)).toBe(dims(lazy))
    expect(shell.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('no poster in the shell (the preview before the flip)', () => {
  it('draws its own, as before', () => {
    document.body.innerHTML = ''

    render(layer('shown'))

    expect(posters()).toHaveLength(1)
    expect(posters()[0]?.getAttribute('data-shell')).toBeNull()
  })
})
