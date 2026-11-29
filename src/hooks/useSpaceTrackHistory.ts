import { useSourceQuery } from '@/hooks/useSourceQuery'
import { fetchSpaceTrackHistory } from '@/lib/api/spaceTrackHistory'

const DAY = 24 * 60 * 60 * 1000

/**
 * The element-set history (#284). It gains a month a month, so it is asked once a day at most
 * and never on a timer. Used only by the Earth orbit stop's altitude chart, from its own chunk.
 */
export function useSpaceTrackHistory() {
  return useSourceQuery('spacetrack-history', {
    queryKey: ['spacetrack-history'],
    queryFn: fetchSpaceTrackHistory,
    staleTime: DAY,
    refetchOnWindowFocus: false,
  })
}
