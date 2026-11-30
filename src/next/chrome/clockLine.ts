const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

const pad = (n: number, width: number): string => String(Math.abs(n)).padStart(width, '0')

export interface ClockLine {
  /** "26 NOV 2026"; a year before 1 CE is written with its sign, "-0043". */
  date: string
  /** "14:32:07", UTC. */
  time: string
  /** Whether this is the real moment, in a word. */
  label: 'Real time' | 'Simulated'
}

/**
 * The corner clock's text for a simulated moment (#288). It does not say whether the feeds are
 * healthy: the LIVE box beside it does, by the stop's own feeds (ADR 0018), and the two signals
 * stay apart so a visitor who scrubs the clock still sees a degraded feed.
 */
export function describeClock(simMs: number, realTime: boolean): ClockLine {
  const d = new Date(simMs)
  const year = d.getUTCFullYear()
  const written = year < 0 ? `-${pad(year, 4)}` : pad(year, 4)
  return {
    date: `${String(d.getUTCDate())} ${MONTHS[d.getUTCMonth()] ?? ''} ${written}`,
    time: `${pad(d.getUTCHours(), 2)}:${pad(d.getUTCMinutes(), 2)}:${pad(d.getUTCSeconds(), 2)}`,
    label: realTime ? 'Real time' : 'Simulated',
  }
}
