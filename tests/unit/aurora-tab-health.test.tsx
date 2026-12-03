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

function Disabled(): null {
  useAurora(false)
  return null
}

describeTabHealth('aurora', {
  stop: 'earth',
  tab: 'aurora',
  fetcher: fetchAurora,
  Probe,
  Disabled,
  empty: {},
  good: { points: [[-177, 70, 19]], observationTime: 'a', forecastTime: 'b', updatedAt: 'c' },
})
