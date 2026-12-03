import { useSourceQuery } from '@/hooks/useSourceQuery'
import { fetchOrreryNeoEnvelope } from '@/lib/api/orreryNeo'

const HALF_HOUR = 30 * 60 * 1000

/**
 * The orrery's close approaches, Scout and ESA NEOCC (#92). Only the orrery page calls
 * this, so the answer is fetched when the tab opens, never with the rest of the site.
 * `enabled` false holds the request (#333): the preview home's first frame does not need
 * these 160 kB, so it asks only after its poster lifts.
 */
export function useOrreryNeo(enabled = true) {
  return useSourceQuery('orrery-neo', {
    queryKey: ['orrery-neo'],
    queryFn: fetchOrreryNeoEnvelope,
    enabled,
    staleTime: HALF_HOUR,
    refetchInterval: HALF_HOUR,
    refetchOnWindowFocus: false,
  })
}
