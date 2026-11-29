import { z } from 'zod'

// NOAA's offset 0 is observed now; 1 to 3 are the forecast, and 1 is the forecast for the
// SAME day as 0 (#293). A forecast day has no R or S scale, only probabilities (percent).
// One object with nullable fields, not a union: unions stay out of client schemas.
export const SolarScaleDaySchema = z.object({
  offset: z.number(),
  date: z.string(), // NOAA's DateStamp, YYYY-MM-DD (UTC)
  label: z.string(), // Column heading made by the Function: "Now", "Today" or the UTC weekday
  forecast: z.boolean(),
  r: z.number().nullable(), // Radio blackout scale 0-5; null on a forecast day
  s: z.number().nullable(), // Solar radiation storm scale 0-5; null on a forecast day
  g: z.number().nullable(), // Geomagnetic storm scale 0-5, observed or forecast
  rMinorProb: z.number().nullable(), // R1-R2 chance, %, forecast days only
  rMajorProb: z.number().nullable(), // R3 or stronger chance, %, forecast days only
  sProb: z.number().nullable(), // S1 or stronger chance, %, forecast days only
})

export const SolarActivitySchema = z.object({
  xray: z.object({
    /** Downsampled long-band (0.1-0.8nm) flux, W/m², oldest → newest. */
    series: z.array(z.number()),
    currentFlux: z.number().nullable(),
    /** GOES flare class, e.g. "B4.8" / "M1.2" / "X2.0". */
    currentClass: z.string().nullable(),
  }),
  scales: z.array(SolarScaleDaySchema),
  updatedAt: z.string(),
})

export type SolarScaleDay = z.infer<typeof SolarScaleDaySchema>
export type SolarActivity = z.infer<typeof SolarActivitySchema>

/** Map GOES long-band X-ray flux (W/m²) to a flare class string. */
export function fluxToClass(flux: number | null): string | null {
  if (flux === null || !isFinite(flux) || flux <= 0) return null
  const bands: [number, string][] = [
    [1e-4, 'X'],
    [1e-5, 'M'],
    [1e-6, 'C'],
    [1e-7, 'B'],
  ]
  for (const [floor, letter] of bands) {
    if (flux >= floor) return `${letter}${(flux / floor).toFixed(1)}`
  }
  return `A${(flux / 1e-8).toFixed(1)}`
}
