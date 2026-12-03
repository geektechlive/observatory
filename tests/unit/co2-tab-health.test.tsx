/** The Earth stop's Climate tab judges the `co2` feed (#338). */
import { vi } from 'vitest'

import { useCo2 } from '@/hooks/useCo2'

import { describeTabHealth } from './tabHealthHarness'

const fetchCo2 = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/co2', () => ({ fetchCo2 }))

function Probe(): null {
  useCo2()
  return null
}

describeTabHealth('co2', {
  stop: 'earth',
  tab: 'climate',
  fetcher: fetchCo2,
  Probe,
  empty: {},
  good: { ppm: 420, date: '2026-11', yearAgo: 418, updatedAt: 'x' },
})
