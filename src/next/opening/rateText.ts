const DAY_S = 86_400
const YEAR_S = 365.25 * DAY_S

/** What the counter says the clock is doing, in words ("5 years a second"). */
export function rateText(msPerSecond: number): string {
  const s = msPerSecond / 1000
  if (s <= 1.5) return 'Real time'
  if (s >= YEAR_S * 1.5) return `${String(Math.round(s / YEAR_S))} years a second`
  if (s >= 45 * DAY_S) return `${String(Math.round(s / (30.44 * DAY_S)))} months a second`
  if (s >= 1.5 * DAY_S) return `${String(Math.round(s / DAY_S))} days a second`
  return 'Slowing to now'
}
