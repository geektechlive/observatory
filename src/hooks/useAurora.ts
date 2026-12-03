import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'

import { useReportedHealth } from '@/hooks/useReportedHealth'
import { fetchAurora } from '@/lib/api/aurora'
import { useUiStore } from '@/store/ui'

export function useAurora(enabled: boolean) {
  const query = useQuery({
    queryKey: ['aurora'],
    queryFn: fetchAurora,
    staleTime: 10 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    enabled,
  })

  // Off (`enabled` false) it has no answer and reports nothing, so it never overrides a state.
  useReportedHealth('aurora', query.data, query.error)

  useEffect(() => {
    useUiStore.getState().setSourceError('aurora', query.error != null)
  }, [query.error])

  return query
}
