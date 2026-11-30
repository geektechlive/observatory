/**
 * The Today hub's Expand (#309, ADR 0040): every tab can Expand into the full list, so no data is
 * lost. News is the one list the console cuts (`SpaceNewsPanel` shows seven of the eight the
 * Function sends); Launches shows every launch it is sent; the Today feed is cut to its ranked top
 * eight and Expand lists every ranked item. Escape closes the top layer only.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SpaceNewsPanel } from '@/components/panels/SpaceNewsPanel'
import { TodayHub } from '@/next/today/TodayHub'
import { TodaySheet } from '@/next/today/TodaySheet'

const hooks = vi.hoisted(() => ({
  useSpaceNews: vi.fn(),
  useLaunches: vi.fn(),
}))
vi.mock('@/hooks/useSpaceNews', () => ({ useSpaceNews: hooks.useSpaceNews }))
vi.mock('@/hooks/useLaunches', () => ({ useLaunches: hooks.useLaunches }))

const articles = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    title: `Article ${String(i + 1)}`,
    site: 'Example News',
    publishedAt: '2026-11-29T10:00:00Z',
    url: `https://example.com/a${String(i + 1)}`,
  }))

const launches = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    name: `Launch ${String(i + 1)}`,
    sort_date: String(1_762_650_000 + i),
    t0: '2026-12-01T01:00:00Z',
    slug: `launch-${String(i + 1)}`,
    vehicle: { id: i + 1, name: `Rocket ${String(i + 1)}` },
  }))

beforeEach(() => {
  hooks.useSpaceNews.mockReturnValue({
    data: { articles: articles(8), updatedAt: '2026-11-29T10:00:00Z' },
    error: null,
    isLoading: false,
  })
  hooks.useLaunches.mockReturnValue({
    data: { result: launches(6) },
    error: null,
    isLoading: false,
  })
})

afterEach(cleanup)

const feed = { items: [], all: [], ready: true }
const wrap = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
)

const articleLinks = () =>
  screen.queryAllByRole('link').filter((a) => /^Article \d+/.test(a.textContent))

async function openTab(name: RegExp) {
  fireEvent.click(screen.getByRole('tab', { name }))
  await screen.findByRole('tabpanel')
}

describe('SpaceNewsPanel', () => {
  it('keeps the console cut of seven by default, so the classic site is unchanged', () => {
    render(<SpaceNewsPanel />, { wrapper: wrap })
    expect(articleLinks()).toHaveLength(7)
  })

  it('lists every article it is sent when asked for all', () => {
    render(<SpaceNewsPanel all />, { wrapper: wrap })
    expect(articleLinks()).toHaveLength(8)
  })
})

describe('the hub Expand control', () => {
  it('is a button that starts collapsed and says what it will do', () => {
    render(<TodayHub feed={feed} />, { wrapper: wrap })
    const button = screen.getByRole('button', { name: 'Expand' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('[data-today-hub]')?.hasAttribute('data-expanded')).toBe(false)
  })

  it('News shows seven articles collapsed and all eight after Expand', async () => {
    render(<TodayHub feed={feed} />, { wrapper: wrap })
    await openTab(/news/i)
    expect(await screen.findAllByRole('link', { name: /Article/ })).toHaveLength(7)

    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))

    expect(await screen.findByRole('link', { name: /Article 8/ })).toBeTruthy()
    expect(articleLinks()).toHaveLength(8)
    expect(document.querySelector('[data-today-hub]')?.hasAttribute('data-expanded')).toBe(true)
    expect(screen.getByRole('button', { name: 'Collapse' }).getAttribute('aria-expanded')).toBe(
      'true',
    )
  })

  it('News goes back to seven when collapsed again', async () => {
    render(<TodayHub feed={feed} />, { wrapper: wrap })
    await openTab(/news/i)
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
    await screen.findByRole('link', { name: /Article 8/ })
    fireEvent.click(screen.getByRole('button', { name: 'Collapse' }))
    expect(articleLinks()).toHaveLength(7)
  })

  it('Launches lists every launch it is sent, collapsed and expanded', async () => {
    render(<TodayHub feed={feed} />, { wrapper: wrap })
    await openTab(/launches/i)
    expect(await screen.findAllByRole('button', { name: /launch details/ })).toHaveLength(6)
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
    expect(screen.getAllByRole('button', { name: /launch details/ })).toHaveLength(6)
  })

  it('moves focus to the heading on Expand and back to the control on Collapse', () => {
    render(<TodayHub feed={feed} />, { wrapper: wrap })
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Today' }))
    fireEvent.click(screen.getByRole('button', { name: 'Collapse' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Expand' }))
  })

  it('Escape collapses it, takes the key, and returns focus to the control', () => {
    render(<TodayHub feed={feed} />, { wrapper: wrap })
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
    const used = !fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    expect(used).toBe(true)
    expect(document.querySelector('[data-today-hub]')?.hasAttribute('data-expanded')).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Expand' }))
  })

  it('leaves Escape alone while collapsed, for the layer under it', () => {
    render(<TodayHub feed={feed} />, { wrapper: wrap })
    const used = !fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(used).toBe(false)
  })
})

describe('Expand inside the phone sheet', () => {
  const handle = () => screen.getByRole('button', { name: /^Today/ })
  const sheet = () => document.querySelector('[data-today-sheet]')

  it('the first Escape collapses Expand and keeps the sheet up; the second lowers the sheet', () => {
    render(<TodaySheet feed={feed} />, { wrapper: wrap })
    fireEvent.click(handle())
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))

    act(() => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    })
    expect(sheet()?.hasAttribute('data-raised')).toBe(true)
    expect(document.querySelector('[data-today-hub]')?.hasAttribute('data-expanded')).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Expand' }))

    act(() => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    })
    expect(sheet()?.hasAttribute('data-raised')).toBe(false)
    expect(document.activeElement).toBe(handle())
  })
})

describe('the Today list in Expand', () => {
  const row = (n: number) => ({
    id: `i${String(n)}`,
    kind: 'event' as const,
    tag: 'EVENT',
    lead: null,
    title: `Item ${String(n)}`,
    detail: '',
    timeMs: null,
    key: 'Earth',
    tab: 'hazards',
    hazard: false,
    pulse: false,
    rank: 50 - n,
    followed: false,
  })
  const ranked = Array.from({ length: 11 }, (_, i) => row(i + 1))
  const richFeed = { items: ranked.slice(0, 8), all: ranked, ready: true }
  const rows = async () =>
    (await screen.findByRole('list', { name: 'What changed' })).querySelectorAll('li').length

  it('shows the ranked eight collapsed and every ranked item after Expand', async () => {
    render(<TodayHub feed={richFeed} />, { wrapper: wrap })
    expect(await rows()).toBe(8)

    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))

    expect(await rows()).toBe(11)
    expect(document.querySelector('[data-today-count]')?.textContent).toBe('11')
  })
})

describe('Escape reaches the top layer only', () => {
  it('leaves Expand open when a layer opened after it takes the key first', () => {
    render(<TodayHub feed={feed} />, { wrapper: wrap })
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
    // A popover (About, Controls) opened later adds its own `document` listener, which takes the key.
    const popover = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) e.preventDefault()
    }
    document.addEventListener('keydown', popover)

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

    document.removeEventListener('keydown', popover)
    expect(document.querySelector('[data-today-hub]')?.hasAttribute('data-expanded')).toBe(true)
  })

  it('does not collapse while the visitor is typing in a field', () => {
    render(
      <>
        <input aria-label="Find" />
        <TodayHub feed={feed} />
      </>,
      { wrapper: wrap },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Expand' }))
    const used = !fireEvent.keyDown(screen.getByLabelText('Find'), { key: 'Escape' })
    expect(used).toBe(false)
    expect(document.querySelector('[data-today-hub]')?.hasAttribute('data-expanded')).toBe(true)
  })
})
