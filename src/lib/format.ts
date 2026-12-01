import { NO_VALUE } from '@/lib/noValue'

export function formatKm(km: number): string {
  if (km >= 1_000_000) return `${(km / 1_000_000).toFixed(2)}M km`
  if (km >= 1_000) return `${(km / 1_000).toFixed(1)}K km`
  return `${km.toFixed(0)} km`
}

export function formatLunarDistance(ld: number): string {
  return `${ld.toFixed(2)} LD`
}

export function formatAu(au: number): string {
  return `${au.toFixed(4)} AU`
}

export function formatVelocity(kps: number): string {
  return `${kps.toFixed(1)} km/s`
}

export function formatDiameter(minKm: number, maxKm: number): string {
  const avg = (minKm + maxKm) / 2
  if (avg >= 1) return `~${avg.toFixed(1)} km`
  return `~${(avg * 1000).toFixed(0)} m`
}

export function formatKt(kt: string | null | undefined): string {
  if (kt == null || kt === '') return NO_VALUE
  const n = parseFloat(kt)
  if (isNaN(n)) return NO_VALUE
  if (n >= 1000) return `${(n / 1000).toFixed(1)} Mt`
  return `${n.toFixed(1)} kt`
}

const HAS_ZONE = /(?:Z|[+-]\d{2}:?\d{2})$/i

/**
 * Milliseconds since the epoch for an upstream time that names no zone but is UTC (CNEOS
 * "2026-10-04 03:14:45"; SWPC "2026-12-01 05:01:48.073", which matches the "Issue Time: ... UTC"
 * line in its own message), #302. A time that names its zone keeps it; NaN for text that is not a
 * time. Lives here, in the first load, so two lazy panels share it without a chunk of its own.
 */
export function utcMs(date: string): number {
  const iso = date.trim().replace(' ', 'T')
  return Date.parse(HAS_ZONE.test(iso) ? iso : `${iso}Z`)
}

/** The same time as an ISO string that names UTC, for `formatDateUtc` and `formatRelativeTime`. */
export function utcIso(date: string): string {
  const t = utcMs(date)
  return Number.isFinite(t) ? new Date(t).toISOString() : date
}

export function formatDateUtc(iso: string): string {
  try {
    return new Date(iso).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
  } catch {
    return iso
  }
}

export function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  // Still ahead (a predicted re-entry, #101): "in 3d", never "just now".
  if (diff < -60_000) {
    const ahead = -diff
    const hAhead = Math.floor(ahead / 3_600_000)
    const dAhead = Math.floor(hAhead / 24)
    if (dAhead > 0) return `in ${String(dAhead)}d`
    if (hAhead > 0) return `in ${String(hAhead)}h`
    return `in ${String(Math.floor(ahead / 60_000))}m`
  }
  const h = Math.floor(diff / 3_600_000)
  const d = Math.floor(h / 24)
  if (d > 0) return `${d}d ago`
  if (h > 0) return `${h}h ago`
  const m = Math.floor(diff / 60_000)
  return m <= 0 ? 'just now' : `${m}m ago`
}

export function formatPalermo(ps: string | undefined): string {
  if (!ps) return NO_VALUE
  const n = parseFloat(ps)
  if (isNaN(n)) return NO_VALUE
  return n.toFixed(2)
}

export function formatImpactProbability(ip: string | undefined): string {
  if (!ip) return NO_VALUE
  const n = parseFloat(ip)
  if (isNaN(n)) return NO_VALUE
  if (n < 0.0001) return `${(n * 100).toExponential(1)}%`
  return `${(n * 100).toFixed(4)}%`
}
