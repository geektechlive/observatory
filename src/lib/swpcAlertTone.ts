import type { Status } from '@/lib/severity'

/**
 * How loud one SWPC alert is, for the alerts panel (#298): `hazard`, `watch`, or null for the
 * neutral tone. Never a spacecraft tone: cyan is telemetry only.
 *
 * SWPC's own product list is https://www.swpc.noaa.gov/content/subscription-services. Its message
 * codes are a kind plus a phenomenon: ALT (alert, what is happening now), WAR (warning, imminent),
 * WAT (watch, expected), SUM (summary, after the event); then K05 (Kp 5), EF3 (electron flux), TP2
 * (Type II radio), PX3 (proton S3) and so on. "Kp >= 7 (G3)" has a Warning of its own (WARK07), and
 * a Kp 7, 8 or 9 Alert is ALTK07, ALTK08, ALTK09.
 *
 * The feed's `product_id` is a different, shorter id (WARK05 is `K05W`, ALTK05 is `K05A`, WATA20
 * is `A20F`, ALTTP2 is `TIIA`; checked against the live `alerts.json`, 2026-12-01), so the panel
 * does not match on code prefixes. It reads the headline line the product's title gives
 * ("WARNING:", "WATCH:", "ALERT:", "SUMMARY:", and the feed's own "CONTINUED", "EXTENDED" and
 * "CANCEL" forms; EXTENDED reads as the warning it extends). When the summary says nothing about
 * its kind it falls back on the id's last letter (W warning, F watch, A alert), which is how the
 * live ids line up with their message codes and is not documented by SWPC.
 */
export function swpcAlertStatus(productId: string, summary: string): Status | null {
  // An extended warning (SWPC extends the valid period) is still in force: read it as the warning.
  const headline = summary
    .trim()
    .toUpperCase()
    .replace(/^EXTENDED\s+/, '')
  // CANCEL also matches "CANCELLATION". "Message Code" is the server's first-line fallback when it
  // found no headline: it names no kind, so the id's last letter must not guess one.
  if (/^(CONTINUED|CANCEL|SUMMARY|SPACE WEATHER MESSAGE CODE)/.test(headline)) return null
  if (/^WARNING\b/.test(headline)) return 'hazard'
  if (/^WATCH\b/.test(headline)) return 'watch'
  if (/^ALERT\b/.test(headline)) return isSevere(productId, headline) ? 'hazard' : 'watch'

  const id = productId.trim().toUpperCase()
  const kind = id.slice(-1)
  if (kind === 'W') return 'hazard'
  if (kind === 'F') return 'watch'
  if (kind === 'A') return isSevere(id, headline) ? 'hazard' : 'watch'
  return null
}

/**
 * Kp 7 or more (G3), or a radiation storm of S3 or more. X-class flares (R3 and up) are not here
 * on purpose: SWPC's only X-ray alert is M5 (R2), and X1 and above come only as SUMMARY products,
 * which stay neutral.
 */
function isSevere(productId: string, headline: string): boolean {
  return (
    /^K0[7-9]/i.test(productId.trim()) ||
    /K-INDEX OF [7-9]/.test(headline) ||
    /\(S[3-5]\)/.test(headline)
  )
}
