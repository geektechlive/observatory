import type { SentryObject } from '@/schemas/sentry'

/** Palermo as a number; missing or unparseable sorts last. 0 is a real (serious) value. */
const palermoOf = (o: SentryObject): number => {
  const n = o.ps_cum === undefined ? NaN : parseFloat(o.ps_cum)
  return Number.isNaN(n) ? -Infinity : n
}

/** Highest Palermo scale first: the same order the console's panel cuts its top eight from. */
export const byPalermo = (list: readonly SentryObject[]): SentryObject[] =>
  [...list].sort((a, b) => palermoOf(b) - palermoOf(a))
