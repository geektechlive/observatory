import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { FALLBACK, useGeolocation } from '@/hooks/useGeolocation'
import { useReportedHealth } from '@/hooks/useReportedHealth'
import { fetchSunMoon } from '@/lib/api/sunMoon'
import { useUiStore } from '@/store/ui'

const REFRESH_MS = 6 * 60 * 60 * 1000
/** While the times are computed, ask USNO again every two minutes: past the 60 s negative cache. */
const COMPUTED_RETRY_MS = 2 * 60 * 1000

function localISODate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function useSunMoon() {
  const { coords, status, request } = useGeolocation()
  const lat = coords?.lat ?? FALLBACK.lat
  const lon = coords?.lon ?? FALLBACK.lon
  const isFallback = coords === null
  const tz = -new Date().getTimezoneOffset() / 60
  const date = localISODate(new Date())

  const query = useQuery({
    queryKey: ['sun-moon', lat.toFixed(1), lon.toFixed(1), date],
    queryFn: () => fetchSunMoon({ lat, lon, tz, date }),
    staleTime: (q) => (q.state.data?.computed === true ? COMPUTED_RETRY_MS : REFRESH_MS),
    refetchInterval: (q) => (q.state.data?.computed === true ? COMPUTED_RETRY_MS : REFRESH_MS),
    refetchOnWindowFocus: false,
  })

  // Times the browser worked out are an answer, but USNO is down: the feed reads degraded.
  const isComputed = query.data?.computed === true
  useReportedHealth('sun-moon', query.data, query.error, isComputed)

  useEffect(() => {
    useUiStore.getState().setSourceError('sunMoon', query.error != null || isComputed)
  }, [query.error, isComputed])

  return { ...query, isFallbackLocation: isFallback, geoStatus: status, requestLocation: request }
}
