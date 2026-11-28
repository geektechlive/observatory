import { lazy } from 'react'

/**
 * The redesign's home (#274), loaded only behind the preview switch (#276, ADR 0040). A
 * default visitor's first load carries just this stub, never the home's own code.
 */
export const NextHomeLazy = lazy(() =>
  import('@/next/NextHome').then((m) => ({ default: m.NextHome })),
)
