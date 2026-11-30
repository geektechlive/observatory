import type { LayerInput } from '@/lib/globeLayers'
import type { FireballResponse } from '@/schemas/fireball'

/**
 * The fireballs the globe's layer draws, from CNEOS's feed (#286). The same mapping as the classic
 * globe (`useGlobeData`): the feed gives a latitude and longitude with a hemisphere letter, south
 * and west are negative, and a fireball with no place, or one that is not a number, is left out.
 */
export function fireballMarkers(data: FireballResponse | undefined): LayerInput['fireballs'] {
  return (data?.data ?? []).flatMap((fb) => {
    if (fb.lat === null || fb.lon === null) return []
    const lat = parseFloat(fb.lat) * (fb.latDir === 'S' ? -1 : 1)
    const lon = parseFloat(fb.lon) * (fb.lonDir === 'W' ? -1 : 1)
    if (Number.isNaN(lat) || Number.isNaN(lon)) return []
    return [{ lat, lon, energy: fb.energy !== null ? parseFloat(fb.energy) || 0 : 0 }]
  })
}
