import { type SpaceTrackHistory, SpaceTrackHistorySchema } from '@/schemas/spaceTrackHistory'

import { getJsonMeta, type SourceEnvelope } from './client'

/**
 * The ISS, Hubble and Tiangong's weekly element sets since 2016 (#284), read once from
 * Space-Track's GP_HISTORY by the refresh job and stored for good (about 245 KB, streamed and
 * cached by the Function). Never written or deleted from here: the key is once per lifetime.
 */
export function fetchSpaceTrackHistory(): Promise<SourceEnvelope<SpaceTrackHistory>> {
  return getJsonMeta('/api/spacetrack?part=history', SpaceTrackHistorySchema)
}
