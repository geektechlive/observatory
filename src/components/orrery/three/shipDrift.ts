/**
 * The ship camera's slow drift (#279, ADR 0040): about 1.2 degrees a second round the target,
 * on arrival at a body and at home while the clock is at real time. Pure rules here; the
 * renderer owns the state (held by input, the angle so far) and the frame requests.
 */
import { Vector3 } from 'three'

export const DRIFT_DEG_PER_S = 1.2
/**
 * The drift advances at most this often. At a 60 Hz display a step lands every second frame
 * (33 ms apart, over this), so the page redraws at 30 fps; at 120 Hz every fourth; a slower
 * display steps every frame it has.
 */
export const DRIFT_STEP_MS = 30
/**
 * With no input for this long the drift stops until the next arrival. It is decoration: a tab
 * left open should not redraw the whole scene at 30 fps all afternoon (battery), and three
 * minutes is long enough that nobody watching it notices the stop.
 */
export const DRIFT_IDLE_MS = 180_000
/**
 * One step covers at most this long, so a stalled stretch never lurches. High enough that a
 * slow GPU (frames of 100 to 200 ms) still drifts at the real rate in wall time; a hidden
 * page is handled by restarting the clock, not by this cap.
 */
export const DRIFT_MAX_DT_MS = 500
/** The clock counts as real time within this of the wall clock, ms. */
export const LIVE_SLACK_MS = 2000

/** Where the drift happens: at the solar-system view, or round a body the camera is at. */
export type DriftContext = 'home' | 'arrival' | null

export interface DriftGate {
  /** The renderer was asked to drift (`drift: true`, the preview only). */
  enabled: boolean
  reducedMotion: boolean
  /** Input paused it; stays so until the next flight arrives. */
  held: boolean
  /** The page is not visible. */
  hidden: boolean
  flying: boolean
  /** A spacecraft fly-in has the camera. */
  flyIn: boolean
  context: DriftContext
  /** The clock is playing at 1x at the wall time. */
  realTime: boolean
}

/** LIVE: playing at 1x and at (within a couple of seconds of) the wall clock. */
export function isRealTime(
  clock: { playing: boolean; rate: number },
  simMs: number,
  wallMs: number,
): boolean {
  return clock.playing && clock.rate === 1 && Math.abs(simMs - wallMs) <= LIVE_SLACK_MS
}

/**
 * Whether the drift runs, which is also whether it may keep the frame loop alive. At home it
 * needs LIVE (the clock never runs fast at rest); on arrival it does not care about the clock.
 */
export function driftWanted(g: DriftGate): boolean {
  if (!g.enabled || g.reducedMotion || g.held || g.hidden || g.flying || g.flyIn) return false
  return g.context === 'arrival' || (g.context === 'home' && g.realTime)
}

/** The angle one step turns, radians, for `dtMs` since the last (capped). */
export function driftRadians(dtMs: number): number {
  const dt = Math.min(DRIFT_MAX_DT_MS, Math.max(0, dtMs))
  return (DRIFT_DEG_PER_S * Math.PI * dt) / 180_000
}

const UP = new Vector3(0, 1, 0)

/** Turn `position` round the ecliptic's normal through `target` (scene y is up). */
export function rotateAbout(position: Vector3, target: Vector3, rad: number): void {
  if (rad === 0) return
  position.sub(target).applyAxisAngle(UP, rad).add(target)
}

/** What a frame tells the drift about the world; the rest it keeps itself. */
export type DriftWorld = Pick<DriftGate, 'hidden' | 'flying' | 'flyIn' | 'context' | 'realTime'>

/** For a frame with nowhere to drift: the step clock and idle count still tick over. */
export const NO_DRIFT_WORLD: DriftWorld = {
  hidden: false,
  flying: false,
  flyIn: false,
  context: null,
  realTime: false,
}

const TURN = Math.PI * 2

/**
 * The drift's own state, apart from the renderer so it can be tested without WebGL: whether it
 * was asked for, reduced motion (which can change while the page is open), the input hold, the
 * pointer-over-a-label hold, the idle stop, the angle turned since the last arrival, and the
 * step clock.
 */
export class DriftState {
  /** Turned since the last arrival, radians, inside one turn: a refit re-applies it. */
  angle = 0
  private reduced: boolean
  private held = false
  private hover = false
  private pausedByVisitor = false
  private lastAt: number
  /** The last input or arrival: the idle stop counts from it. */
  private since: number

  /** The renderer was asked to drift (`drift: true`). */
  readonly enabled: boolean

  constructor(enabled: boolean, reducedMotion: boolean, now: number) {
    this.enabled = enabled
    this.reduced = reducedMotion
    this.lastAt = now
    this.since = now
  }

  get reducedMotion(): boolean {
    return this.reduced
  }

  /** The visitor's setting changed while the page was open: it takes effect at the next frame. */
  setReducedMotion(on: boolean): void {
    this.reduced = on
  }

  /** The visitor paused it with the control (#294, WCAG 2.2.2). */
  get paused(): boolean {
    return this.pausedByVisitor
  }

  /**
   * The visitor's own pause: it holds until they resume, an arrival or the idle stop never frees
   * it. Resuming also frees an input hold (the press on the control holds the drift first) and
   * starts the step clock over, so there is no lurch for the time spent paused.
   */
  setPaused(on: boolean, now: number): void {
    this.pausedByVisitor = on
    if (on) return
    this.held = false
    this.lastAt = now
    this.since = now
  }

  /** Input: held until the next arrival. */
  hold(now: number): void {
    this.held = true
    this.since = now
  }

  /** The pointer is over a label (or left one): a label must not slide from under it. */
  setHover(on: boolean): void {
    this.hover = on
  }

  /**
   * A flight arrived (of any style): the drift may run again. The angle starts over, except
   * after a refit blend (`keepAngle`), whose pose already carries it.
   */
  arrive(now: number, keepAngle = false): void {
    this.held = false
    if (!keepAngle) this.angle = 0
    this.lastAt = now
    this.since = now
  }

  /** The angle is spent (a new flight began, or a cut placed the camera). */
  resetAngle(): void {
    this.angle = 0
  }

  /** The page is visible again: no lurch for the time away, and the idle count starts over. */
  restart(now: number): void {
    this.lastAt = now
    this.since = now
  }

  /**
   * One frame. `wanted` is also whether the loop may stay alive for the drift; `rad` is how far
   * to turn now (0 between steps).
   */
  step(now: number, world: DriftWorld): { wanted: boolean; rad: number } {
    if (this.enabled && now - this.since > DRIFT_IDLE_MS) this.held = true
    const wanted = driftWanted({
      ...world,
      enabled: this.enabled,
      reducedMotion: this.reduced,
      held: this.held || this.hover || this.pausedByVisitor,
    })
    if (!wanted) {
      this.lastAt = now
      return { wanted: false, rad: 0 }
    }
    if (now - this.lastAt < DRIFT_STEP_MS) return { wanted: true, rad: 0 }
    const rad = driftRadians(now - this.lastAt)
    this.lastAt = now
    this.angle = (this.angle + rad) % TURN
    return { wanted: true, rad }
  }
}
