import type { Camera, Object3D, Vector3 } from 'three'

/**
 * What the orrery hands a preview layer that draws its own objects in the scene (#287, ADR 0040):
 * the Today hub's news pulse and its Deep Space Network lines. The renderer calls `frame` once per
 * drawn frame, after the bodies are placed and before the draw. Types only: nothing here is code,
 * so the classic orrery carries none of it.
 */
export interface SceneLayerFrame {
  /** `performance.now()` for this frame, ms. */
  now: number
  camera: Camera
  /** Where a body or craft is drawn now (scene space), or null when it is not drawn. */
  position: (key: string) => Vector3 | null
  /** Scene units that cover one CSS pixel at a distance from the camera. */
  unitsPerPx: (depth: number) => number
  /** A body's drawn radius in CSS px; 0 for anything that is not a planet or the Sun. */
  radiusPx: (key: string) => number
  /**
   * The scene is showing the present: the clock is playing at 1x within a few seconds of the wall
   * clock, and the opening sweep is not running. A layer that shows what is true *now* (who the
   * Deep Space Network is talking to) draws only then.
   */
  live: boolean
  /** Motion is allowed: reduced motion is off and the tab is visible. */
  animate: boolean
  /**
   * The visitor paused motion (#294) and nothing else forbids it: a layer draws what it would
   * show, frozen, instead of looping. Never true with `animate`.
   */
  still: boolean
  /** Writes `data-orrery-<name>` on the canvas (only when it changed), for the e2e checks. */
  report: (name: string, value: string) => void
}

export interface SceneLayer {
  /** Added to the scene while the layer is set, removed when it is cleared. */
  object: Object3D
  /**
   * Updates the object for this frame. Returns whether it is animating, which keeps the loop
   * going: the renderer then draws again through `schedule()`, still capped at its frame rate. It
   * never requests a frame itself, so `schedule()` stays the only place one is requested (#91).
   */
  frame: (f: SceneLayerFrame) => boolean
}
