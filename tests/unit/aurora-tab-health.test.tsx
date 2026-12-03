/** The Earth stop's Aurora tab judges the `aurora` feed (#337). */
import { vi } from 'vitest'

import { useAurora } from '@/hooks/useAurora'

import { describeTabHealth } from './tabHealthHarness'

const fetchAurora = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/aurora', () => ({ fetchAurora }))

function Probe(): null {
  useAurora(true)
  return null
}

describeTabHealth('aurora', {
  stop: 'earth',
  tab: 'aurora',
  fetcher: fetchAurora,
  Probe,
  empty: {},
  good: { points: [], observationTime: 'a', forecastTime: 'b', updatedAt: 'c' },
})
