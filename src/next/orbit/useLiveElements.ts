import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { useIssTle } from '@/hooks/useIssTle'
import { fetchSatellites } from '@/lib/api/satellites'

import { type AltitudePoint, liveAltitude } from './altitude'

const DAY = 24 * 60 * 60 * 1000

/**
 * The latest element set of each charted object that the site already fetches (#284): the ISS's
 * (`/api/iss-tle`, the same query the tracker uses) and Hubble's and Tiangong's (`/api/satellites`,
 * the query the globe's tracker shares). Each is turned into an altitude with the history's own
 * formula, keyed by NORAD id, so the chart's newest point is current and not a month old.
 */
export function useLiveElements(): ReadonlyMap<string, AltitudePoint> {
  const iss = useIssTle(true).data
  const sats = useQuery({
    queryKey: ['satellites'],
    queryFn: fetchSatellites,
    staleTime: DAY,
    refetchOnWindowFocus: false,
  }).data
  return useMemo(() => {
    const live = new Map<string, AltitudePoint>()
    const lines = [...(iss ? [iss] : []), ...(sats?.satellites ?? [])]
    for (const tle of lines) {
      const one = liveAltitude(tle.line1, tle.line2)
      if (one) live.set(one.noradId, one.point)
    }
    return live
  }, [iss, sats])
}
