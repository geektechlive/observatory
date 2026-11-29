import { z } from 'zod'

/**
 * `/api/spacetrack?part=history` (#284): the element sets of a few famous objects (the ISS,
 * Hubble, Tiangong) that the refresh job downloaded once from Space-Track's GP_HISTORY, one a
 * week (`bucketDays`). Each row is the 13 columns of `/api/orrery-sats`: name, NORAD id,
 * international designator, epoch (UTC, no zone suffix), then mean motion in revolutions a day,
 * eccentricity, inclination, ascending node, argument of perigee, mean anomaly, BSTAR and the two
 * mean-motion derivatives. No unions: this file stays out of the first load's union code.
 */
const HistoryRowSchema = z.tuple([
  z.string(),
  z.string(),
  z.string(),
  z.string(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
  z.number(),
])

const HistoryObjectSchema = z.object({
  noradId: z.string(),
  name: z.string(),
  /** The completed months the job has asked for ("2016-01"). */
  months: z.array(z.string()),
  rows: z.array(HistoryRowSchema),
})

export const SpaceTrackHistorySchema = z.object({
  generatedAt: z.string(),
  citation: z.string(),
  bucketDays: z.number(),
  objects: z.array(HistoryObjectSchema),
})

export type SpaceTrackHistory = z.infer<typeof SpaceTrackHistorySchema>
export type HistoryObject = z.infer<typeof HistoryObjectSchema>
export type HistoryRow = z.infer<typeof HistoryRowSchema>
