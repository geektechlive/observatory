import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useReportedHealth } from '@/hooks/useReportedHealth'
import { fetchMarsWeather } from '@/lib/api/marsWeather'
import type { MarsWeather } from '@/schemas/marsWeather'
import { useUiStore } from '@/store/ui'

/**
 * How old Curiosity's reading is, from its own Earth date. The feed's `updatedAt` is when the
 * Function fetched the file, so a reading months old still looks fresh by it (#267); the health
 * grade needs the reading's date, or the 7-day limit would never apply. Null when unreadable.
 */
export function marsReadingAgeSeconds(
  data: Pick<MarsWeather, 'terrestrialDate'>,
  now: number = Date.now(),
): number | null {
  const ms = Date.parse(`${data.terrestrialDate}T00:00:00Z`)
  if (!Number.isFinite(ms)) return null
  return Math.max(0, Math.round((now - ms) / 1000))
}

const readingAge = (data: MarsWeather) => marsReadingAgeSeconds(data)

export function useMarsWeather() {
  const query = useQuery({
    queryKey: ['mars-weather'],
    queryFn: fetchMarsWeather,
    staleTime: 6 * 60 * 60 * 1000,
    refetchInterval: 6 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  })

  useReportedHealth('mars-weather', query.data, query.error, readingAge)

  useEffect(() => {
    useUiStore.getState().setSourceError('marsWeather', query.error != null)
  }, [query.error])

  return query
}
