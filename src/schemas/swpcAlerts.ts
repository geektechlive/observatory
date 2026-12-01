import { z } from 'zod'

export const SwpcAlertSchema = z.object({
  productId: z.string(),
  issued: z.string(),
  summary: z.string(),
  /** The whole message from its headline on (#300), at most 1500 characters. Absent in a v2 body. */
  text: z.string().optional(),
})

export const SwpcAlertsSchema = z.object({
  alerts: z.array(SwpcAlertSchema),
  updatedAt: z.string(),
})

export type SwpcAlert = z.infer<typeof SwpcAlertSchema>
export type SwpcAlerts = z.infer<typeof SwpcAlertsSchema>
