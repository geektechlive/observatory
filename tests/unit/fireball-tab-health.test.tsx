/** Near Earth's Fireballs tab judges the `fireball` feed (#341). */
import { vi } from 'vitest'

import { useFireball } from '@/hooks/useFireball'

import { describeTabHealth } from './tabHealthHarness'

const fetchFireball = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/fireball', () => ({ fetchFireball }))

function Probe(): null {
  useFireball()
  return null
}

function Disabled(): null {
  useFireball(false)
  return null
}

describeTabHealth('fireball', {
  stop: 'near-earth',
  tab: 'fireballs',
  fetcher: fetchFireball,
  Probe,
  Disabled,
  // The refresh job builds the list every run: none is a broken refresh.
  empty: { count: '0', data: [] },
  good: { count: '1', data: [{ date: '2026-12-01 01:02:03' }] },
})
