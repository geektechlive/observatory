/** The Sun stop's Now tab judges the `solar-activity` feed (#339). */
import { vi } from 'vitest'

import { useSolarActivity } from '@/hooks/useSolarActivity'

import { describeTabHealth } from './tabHealthHarness'

const fetchSolarActivity = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/solarActivity', () => ({ fetchSolarActivity }))

function Probe(): null {
  useSolarActivity()
  return null
}

describeTabHealth('solar-activity', {
  stop: 'sun',
  tab: 'now',
  fetcher: fetchSolarActivity,
  Probe,
  // No scale days and no X-ray series: nothing to show.
  empty: { scales: [], xray: { series: [] } },
  good: { scales: [{ forecast: false, label: 'Now' }], xray: { series: [] } },
})
