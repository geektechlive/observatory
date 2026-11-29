import type { Camera, Mesh } from 'three'

/**
 * What the orrery hands a preview layer that draws on its own Earth (#283, ADR 0040 option B).
 * The renderer calls the hook once per drawn frame, after the bodies are placed and before the
 * draw. Types only: nothing here is code, so the classic orrery carries none of it.
 */
export interface EarthFrame {
  /**
   * Earth's mapped sphere (radius 1 in its own space, turned to the planet's real orientation),
   * or null while the planet is still a flat dot. Anything added to it is drawn on Earth and is
   * hidden with it.
   */
  skin: Mesh | null
  camera: Camera
  /** Pixels one unit of the skin's space spans at a distance of one world unit. */
  pixelScale: number
  /** The canvas in CSS pixels, to project a point to the page. */
  width: number
  height: number
}

export type EarthHook = (frame: EarthFrame) => void
