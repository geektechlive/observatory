import type { Arrival } from '@/components/orrery/three/OrreryRenderer'

import { earthArrivalPx } from '../earth/earthArrival'
import { BEYOND_KEYS, MARS_KEY, MOON_KEY } from './placeKeys'

/**
 * How the preview frames a stop when the visitor picks it (#283, #285, #286). One setting per scene
 * key, which the renderer reads at the pick (`OrreryRenderer.setArrival`):
 *
 * - a number is the body's radius on screen, px: Earth, the Sun and Mars arrive the same size
 *   (Mars is the generic planet card since #267, with no stop of its own; 200 at 1440, 67 on a
 *   phone), so the journey is a flight in to each;
 * - `earth` is the Earth-Moon frame, for the Moon: it is a speck at its true distance, and the
 *   frame is what shows it (and L1, and the close approaches) round Earth;
 * - `heliosphere` is the frame out to 200 au, for Voyager 1 and 2 and New Horizons: the heliopause
 *   ring is a line in that frame, not an object to fly to.
 *
 * Near Earth needs no entry: L1, a close approach or an L1 craft already opens the Earth-Moon
 * frame and aims into it (`focusNear`). Every other object keeps the classic framing.
 */
export function arrivalTable(viewportWidth: number): ReadonlyMap<string, Arrival> {
  const px = earthArrivalPx(viewportWidth)
  const table = new Map<string, Arrival>([
    ['Earth', px],
    ['Sun', px],
    [MARS_KEY, px],
    [MOON_KEY, 'earth'],
  ])
  for (const key of BEYOND_KEYS) table.set(key, 'heliosphere')
  return table
}
