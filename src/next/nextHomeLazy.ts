import { lazy } from 'react'

/**
 * The home (#274, ADR 0040), loaded behind the entry so the first load stays small: the entry
 * carries this stub and the shell's poster covers the wait (#332).
 */
export const NextHomeLazy = lazy(() =>
  import('@/next/NextHome').then((m) => ({ default: m.NextHome })),
)
