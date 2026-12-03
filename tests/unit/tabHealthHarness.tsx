/**
 * Shared by the tab-health tests (#337 to #342): a feed nobody reports stays `unknown` (SYNCING,
 * #178), and one that is not on its tab's `TAB_HEADLINES` entry cannot move the light, so a tab
 * with no data read LIVE (ADR 0004). Each test mounts one feed's hook with its fetcher answering
 * as a broken feed would, and the stop's light, with every feed of the stop itself fine, must not
 * read LIVE at that tab. The fetcher is mocked in the test file (`vi.mock` is hoisted there).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, type Mock } from 'vitest'

import { deriveStopStatus, STOP_HEADLINES, type StopHeadlineId } from '@/next/chrome/stopHealth'
import { useUiStore } from '@/store/ui'

export interface TabHealthCase {
  stop: Exclude<StopHeadlineId, 'home'>
  tab: string
  fetcher: Mock
  /** Mounts the feed's hook, as its panel does. */
  Probe: () => null
  /** An answer that parses but fails the feed's content contract in `health.ts`. */
  empty: unknown
  /** An answer that passes it. */
  good: unknown
  /** Mounts the hook switched off, as a caller that has not asked for the feed does. */
  Disabled?: () => null
}

function wrapper(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

/** The light of the case's stop and tab, with every feed of the stop itself reporting fine. */
function lightOf(c: TabHealthCase) {
  const stopOk = Object.fromEntries(STOP_HEADLINES[c.stop].map((n) => [n, 'ok' as const]))
  return deriveStopStatus({ ...stopOk, ...useUiStore.getState().sourceHealth }, c.stop, c.tab)
}

export function describeTabHealth(feed: string, c: TabHealthCase): void {
  describe(`${feed} on the ${c.stop} stop, ${c.tab} tab`, () => {
    beforeEach(() => {
      useUiStore.setState({ sourceHealth: {} })
      c.fetcher.mockReset()
    })
    afterEach(cleanup)

    it('is syncing until the feed has answered', () => {
      c.fetcher.mockReturnValue(new Promise(() => undefined))
      render(wrapper(<c.Probe />))
      expect(lightOf(c)).toBe('syncing')
    })

    it('does not read live when the feed fails', async () => {
      c.fetcher.mockRejectedValue(new Error('503'))
      render(wrapper(<c.Probe />))
      await waitFor(() => {
        expect(lightOf(c)).toBe('degraded')
      })
    })

    it('does not read live when the feed answers but fails its contract', async () => {
      c.fetcher.mockResolvedValue(c.empty)
      render(wrapper(<c.Probe />))
      await waitFor(() => {
        expect(lightOf(c)).toBe('degraded')
      })
    })

    it('reads live when the feed answers with content', async () => {
      c.fetcher.mockResolvedValue(c.good)
      render(wrapper(<c.Probe />))
      await waitFor(() => {
        expect(lightOf(c)).toBe('live')
      })
    })

    const { Disabled } = c
    if (Disabled) {
      it('a caller with the feed switched off never takes the light back to syncing', async () => {
        c.fetcher.mockResolvedValue(c.good)
        render(wrapper(<c.Probe />))
        await waitFor(() => {
          expect(lightOf(c)).toBe('live')
        })
        // Its own query client: no cached answer, so it reports `unknown`, which must not land.
        render(wrapper(<Disabled />))
        await new Promise((r) => setTimeout(r, 0))
        expect(lightOf(c)).toBe('live')
        expect(c.fetcher).toHaveBeenCalledTimes(1)
      })
    }
  })
}
