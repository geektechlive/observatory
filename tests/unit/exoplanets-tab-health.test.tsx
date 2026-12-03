/** Beyond's Exoplanets tab judges the `exoplanets` feed (#342). */
import { vi } from 'vitest'

import { useExoplanets } from '@/hooks/useExoplanets'

import { describeTabHealth } from './tabHealthHarness'

const fetchExoplanets = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/exoplanets', () => ({ fetchExoplanets }))

function Probe(): null {
  useExoplanets()
  return null
}

describeTabHealth('exoplanets', {
  stop: 'beyond',
  tab: 'exoplanets',
  fetcher: fetchExoplanets,
  Probe,
  empty: {},
  good: { count: 6000, updatedAt: 'x' },
})
