/** Near Earth's Risk tab judges the `sentry` feed (#340). */
import { vi } from 'vitest'

import { useSentry } from '@/hooks/useSentry'

import { describeTabHealth } from './tabHealthHarness'

const fetchSentry = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/sentry', () => ({ fetchSentry }))

function Probe(): null {
  useSentry()
  return null
}

describeTabHealth('sentry', {
  stop: 'near-earth',
  tab: 'risk',
  fetcher: fetchSentry,
  Probe,
  // The refresh job builds the list every run: none is a broken refresh.
  empty: { count: '0', data: [] },
  good: { count: '1', data: [{ des: '2000 SG344' }] },
})
