/**
 * The 3D orrery (#91). Its own WebGL context, created once for the page's lifetime like
 * the globe's (GlobeHost): switching tabs detaches the canvas, never rebuilds it. Draws
 * on demand: when the camera moves, the clock plays or the view changes, and not at all
 * while detached or hidden. Positions come from src/lib/orrery; colours from palette.ts.
 */
import {
  AmbientLight,
  type BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PerspectiveCamera,
  PointLight,
  Scene,
  SphereGeometry,
  Spherical,
  Sprite,
  TextureLoader,
  Vector3,
  WebGLRenderer,
} from 'three'
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import type { SatFieldInfo } from '@/lib/orbit/bulk/satHandler'
import type { SatGroupId } from '@/lib/orbit/satCatalog'
import {
  AU_KM,
  ELEMENTS,
  heliocentric,
  HELIOPAUSE_LABEL,
  HELIOPAUSE_V1_AU,
  jdFromDate,
  place3d,
  type PlanetName,
  PLANETS,
} from '@/lib/orrery'
import type { NeoFilter } from '@/lib/orrery/asteroids'
import type { BodyName } from '@/lib/orrery/bodies'
import { threeQuarterView } from '@/lib/orrery/craftModelFit'
import { attitudeDirection, craftModelFor } from '@/lib/orrery/craftModels'
import { earthState } from '@/lib/orrery/craftState'
import { EXAGGERATED_SUN_UNITS, LOG_SIZE_FACTOR } from '@/lib/orrery/drawnSun'
import type { OrreryEntry } from '@/lib/orrery/dwarfView'
import {
  CAMERA_NEAR,
  cameraMinDistance,
  EARTH_FRAME_OPEN_CAMERA,
  EARTH_FRAME_UNIT,
  earthFrameBlend,
  earthFrameRadius,
  earthRadiusAt,
  L1_DISTANCE_KM,
  trueMinDistance,
} from '@/lib/orrery/earthFrame'
import { modelForKey, sceneModel } from '@/lib/orrery/modelDescriptor'
import type { MoonBody } from '@/lib/orrery/moonState'
import type { SatSource } from '@/lib/orrery/satController'
import {
  labelBehindEarth,
  ORBIT_PRESET_RADII,
  reentryKey,
  trueScaleOpenness,
} from '@/lib/orrery/satView'
import { lookupTwinKey } from '@/lib/orrery/smallBodyView'
import { moonRadiusKm } from '@/lib/orrery/surroundings'
import { sunDrawnReach, SUVI_FRAME } from '@/lib/orrery/suvi'
import { BODY_RADIUS_KM } from '@/lib/orrery/trueScale'
import { BODY_HEX, HUD_HEX } from '@/lib/palette'
import type { OrreryTrack } from '@/schemas/orreryBodies'
import type { OrreryApproach } from '@/schemas/orreryNeo'

import { L1_KEY } from '../catalog'
import type { CraftFilter } from '../craftFilter'
import { DEFAULT_PRESET } from '../defaultView'
import {
  type Arrival,
  arrivalDistance,
  arrivalPlan,
  type Halo,
  liftedClearDirection,
  STOP_ELEVATION_DEG,
  stopFitPx,
} from './arrival'
import { bodyMinPx } from './bodyMinPx'
import { BodySkins } from './bodySkins'
import { cameraMoved } from './cameraSettle'
import { CRAFT_ICON_PX, craftIconScale, CraftLayer } from './craftLayer'
import { CraftModelLayer } from './craftModelLayer'
import type { EarthHook } from './earthHook'
import { EarthNeighbourhood } from './earthNeighbourhood'
import {
  FlyInDriver,
  type FlyInHost,
  type FlyInOptions,
  type FlyInPhase,
  type FlyInState,
} from './flyInDriver'
import { followShift, PanTracker } from './followShift'
import { DampingClock, ORBIT_DAMPING_60 } from './frameDamping'
import {
  earthPresetView,
  type FocusPreset,
  type FocusRoom,
  FOV,
  frameView,
  lookupFocusView,
  nearFocusView,
  sunClearOfTarget,
  sunlitFocusDirection,
} from './framing'
import { loadGltfScene } from './gltfLoad'
import { InsetEase } from './insetEase'
import { type LookupData, LookupLayer, lookupMarkerRadius } from './lookupLayer'
import { MoonLayer } from './moonLayer'
import { bodyNearPlane, FILL_INTENSITY, NearPass } from './nearPass'
import { Brighten, type LineStyle, NeonKit, type NeonPath, resolveLineStyle } from './neonLines'
import { applyOpacity, CoverSet, MeshFades, OccluderFade, type Stop } from './occlusion'
import { cappedPixelRatio, watchPixelRatio } from './pixelRatio'
import {
  clampRadius,
  CRAFT_MODEL_PX,
  DWARF_MIN_PX,
  DWARF_MOON_MIN_PX,
  PX_CEILING,
  SMALL_BODY_MIN_PX,
} from './pxClamp'
import { isSatKey, type SatInfo, satKey, SatLayer, type SatViewState } from './satLayer'
import { satFacing, satModelPx, satRingPx, SceneModelCache, sunOnScreen } from './satModelFit'
import type { SceneLayer } from './sceneLayer'
import { type DriftContext, DriftState, isRealTime, NO_DRIFT_WORLD, rotateAbout } from './shipDrift'
import {
  type FlightStyle,
  followedShift,
  followWeight,
  type Keepout,
  planShipFlight,
  refitPose,
  resolveFlightStyle,
  shipDuration,
  type ShipPlan,
  shipPoseAt,
  usesShipFlight,
} from './shipFlight'
import { type SmallBodyGroups, SmallBodyLayer } from './smallBodyLayer'
import { buildStars, disposeStars, setStarsOpacity } from './starField'
import { createStartGate } from './startGate'
import { loadCorsImage, SunImage, type SunImageState } from './sunImage'

export type { CraftFilter } from '../craftFilter'
export type { Arrival } from './arrival'
export type { FlyInOptions, FlyInPhase, FlyInState } from './flyInDriver'
export type { FocusPreset } from './framing'
export type { LookupData } from './lookupLayer'
export type { SatInfo, SatMode, SatViewState } from './satLayer'
export type { SmallBodyGroups } from './smallBodyLayer'
export type { SunImageState } from './sunImage'
export type ScaleMode = 'exaggerated' | 'log' | 'proportional'
/** A planet or the Sun by name, or a craft by its namespaced id (`naif:-31`). */
export type SceneKey = string

export interface Visibility {
  planets: boolean
  orbits: boolean
  labels: boolean
}

/** A body's screen position this frame, for the DOM labels and picking. */
export interface ProjectedBody {
  /** Its key: a planet's name, or a craft's id. */
  name: SceneKey
  /** What its label says. */
  label: string
  /**
   * 'ring': the heliopause marker's label anchor (#93), not a body. 'asteroid': a close
   * approach (#92). 'marker': the L1 point on the Sun–Earth line (#92). 'satellite': the
   * chosen satellite (#98); the others have no labels. 'reentry': an object Space-Track
   * predicts will come down, ringed in amber (#154), keyed `reentry:<NORAD id>`. 'lookup': an object looked up at
   * JPL and shown (#145). 'smallbody': a comet, interstellar object or dwarf planet
   * (#99), its group in `group`.
   */
  kind:
    | 'body'
    | 'craft'
    | 'moon'
    | 'ring'
    | 'asteroid'
    | 'marker'
    | 'satellite'
    | 'reentry'
    | 'lookup'
    | 'smallbody'
  /** Screen position, px; may lie outside the canvas (rim markers use that). */
  x: number
  y: number
  /** In front of the camera and inside the canvas. */
  visible: boolean
  /** Behind the camera: its projected position is mirrored. */
  behind: boolean
  /**
   * Earth, as drawn, stands between the camera and it (#219): its label still sits where
   * it projects, over Earth, so the page draws it faint. Never for Earth itself.
   */
  behindEarth?: boolean
  /** The body's drawn radius on screen, px, so a label can sit beside its disc. */
  radiusPx: number
  /** Its distance from the camera, scene units (#126: a craft far beyond the focus). */
  depth: number
  /** Craft: distance from the Sun now, au (for a rim marker's label). */
  sunAu?: number
  /** Craft: its group and NAIF id. */
  group?: string
  naifId?: string
  /** Moon: the planet it circles (#107). */
  parent?: string
  /** Asteroid: on JPL's potentially hazardous list (#92). */
  pha?: boolean
  /** Asteroid: chosen through a looked-up object it draws (#216). */
  chosen?: boolean
}

export { L1_KEY } from '../catalog'

/** Craft markers: tiny in the scene, a few px on screen. */
const CRAFT_RADIUS = { exaggerated: 0.02, log: 0.012, proportional: 0.0005 } as const
/** Moons never draw smaller than this, px (#107). */
const MOON_MIN_PX = 2.5
/** Close approaches and the L1 marker never draw smaller than these, px (#92). */
const ASTEROID_MIN_PX = 2.5
const L1_MIN_PX = 3.5
/** The chosen satellite's marker never draws smaller than this, px (#98). */
const SAT_MARKER_MIN_PX = 4
/** A looked-up object this close to Earth, au, is framed with Earth as well as the Sun (#145). */
const LOOKUP_WITH_EARTH_AU = 3
/** A re-entry ring around a satellite never draws smaller than this, px (#101). */
const SAT_REENTRY_MIN_PX = 9
/** Asteroid and L1 labels show once the Earth frame is this open (or the object is chosen). */
const NEAR_LABEL_OPEN = 0.5
/** The Earth–Moon/L1 preset holds this many Earth radii (as drawn) around Earth: L2 at 12.8. */
const EARTH_PRESET_RADII = 13.5
/** Geostationary orbit's radius, km: the Earth orbit preset's extent in the proportional mode. */
const GEO_KM = 42_164
/**
 * A close approach, L1 or an L1/L2 craft is focused from at least this many frame units,
 * inside the open frame, and farther when Earth needs it (#133).
 */
const NEAR_FOCUS_UNITS = 40
/** A near-Earth focus's camera stays within this share of the frame's open distance from Earth (#133). */
const NEAR_OPEN_MARGIN = 0.95
/** Craft within this distance of Earth, au, are drawn in the Earth frame (#92). */
const NEAR_FRAME_AU = 0.1
const HELIOPAUSE_SAMPLES = 180
/** Heliosphere refits to hold the craft once the sim date has moved this far, days. */
const HELIOSPHERE_REFIT_DAYS = 180
/** Camera distance when focusing a craft, scene units, per scale mode. */
const CRAFT_FOCUS_DISTANCE = { exaggerated: 4, log: 4, proportional: 40 } as const

/** Scene units per au in the proportional (linear) mode. */
const LINEAR_K = 10
/** Orbit samples per planet. */
const ORBIT_SAMPLES = 256
/** The planets' orbit lines' own opacity; A1 scales its strength by it (#278). */
const ORBIT_OPACITY = 0.32
/** Resample orbits when the sim date has moved this far (their elements drift slowly). */
const ORBIT_RESAMPLE_DAYS = 3650
/**
 * Enlarged radii, scene units, ordered like the real ones. The Sun stays inside
 * Mercury's perihelion (0.42 units under place3d), so it never swallows the orbit.
 */
const EXAGGERATED_RADIUS: Record<BodyName, number> = {
  Sun: EXAGGERATED_SUN_UNITS,
  Mercury: 0.03,
  Venus: 0.045,
  Earth: 0.048,
  Mars: 0.038,
  Jupiter: 0.12,
  Saturn: 0.105,
  Uranus: 0.075,
  Neptune: 0.075,
}
/** Real radii, km, for the proportional mode: the fly-in's table (#261). */
const TRUE_RADIUS_KM = BODY_RADIUS_KM
/** A focused body: the camera sits this many of its radii away (at least FOCUS_MIN_DISTANCE). */
const FOCUS_RADII = 30
const FOCUS_MIN_DISTANCE = 1.2
/** `applyPreset`'s "this is a refit, leave the landed mark as it is" (#349). */
const KEEP_LANDING = Symbol('keep-landing')
/** A body covering the stop fades while the camera is within this multiple of its arrival distance. */
const OCCLUDER_REACH = 2
/** A stop refits to a panel change only when its distance should move by more than this share. */
const STOP_REFIT_TOLERANCE = 0.01
/** A running ship flight is re-aimed at most this often, ms (each re-aim restarts its ease). */
const REAIM_GAP_MS = 150
/** A fading body is not drawn at all at or below this opacity. */
const OCCLUDER_HIDDEN = 0.01
/** The camera counts as at its closest zoom within this factor of the limit (#261). */
const AT_LIMIT_SLACK = 1.02
const DAYS_PER_YEAR = 365.25
const MIN_FRAME_MS = 30
/**
 * Sunlight for the mapped planets (#105): a point light at the Sun with no falloff, since
 * the scene's distances are compressed, plus enough ambient that the night side still
 * reads. Intensities are in three's physical units (pi = full albedo face-on).
 */
/** A focus camera keeps this multiple of the Sun's drawn corona between it and the Sun. */
const SUN_CLEARANCE_MARGIN = 1.25
const SUNLIGHT_INTENSITY = Math.PI * 1.1
const AMBIENT_INTENSITY = Math.PI * 0.12
/** A body this far past the stage edge (NDC) still counts as in view for its map. */
const SKIN_VIEW_NDC = 1.15
/** While the clock plays at 1x nothing moves visibly; redraw this often at most. */
const SLOW_CLOCK_REDRAW_MS = 1000
/**
 * In the fly-in (#268), close in: the least a body draws, px, a point of light like a faint
 * star rather than a marker. The floors ease to it as the decoration fades.
 */
const TRUE_FLOOR_PX = 1.5
/** The orrery pass's near plane in the fly-in comes no nearer than this, scene units (about 15 m). */
const FLY_NEAR_MIN = 1e-9
/** Decoration below this share is hidden outright, so nothing invisible is drawn or picked. */
const DECOR_HIDDEN = 0.02
/** The farthest the orrery camera may zoom out, scene units. */
const MAX_CAMERA_DISTANCE = 120_000
/** The fly-in's stars sit on a sphere this far round the camera, scene units (inside far). */
const STAR_RADIUS = 1e5
/** Keyboard turns keep the camera this far off the poles, where the turn would flip. */
const NUDGE_POLE_MARGIN = 0.05

/** The simulation clock as the renderer sees it: read each frame, never subscribed to. */
export interface ClockReader {
  /** Simulated epoch ms now. */
  simTime: () => number
  /** Whether the clock runs, and how fast (sim seconds per wall second). */
  motion: () => { playing: boolean; rate: number }
}

/**
 * The redesign's opening sweep (#280, preview only), driven from outside the renderer chunk:
 * it owns the sim time and the camera for as long as it runs (`startOpening`).
 */
export interface OpeningDriver {
  /** The sim time to draw this frame, epoch ms. */
  simTime: () => number
  /** Once a frame before the bodies are placed. False: it is over, and the clock is back on now. */
  frame: () => boolean
}

export interface OrreryRendererOptions {
  width: number
  height: number
  reducedMotion: boolean
  onContextLost: () => void
  clock: ClockReader
  /**
   * The satellites' data (#98): /api/orrery-sats and the shared worker. Passed in by the
   * page, so the API client is never imported here: when it was, the bundler split it
   * out of the entry into a chunk of its own, a fifth first-load request and +0.6 kB.
   */
  satSource: SatSource
  /**
   * How orbit lines are drawn (#278): `classic` is today's 1 px lines, the default; `a1` is the
   * redesign's neon tubes, which the home asks for (`NextHome`); `classic` is only the default.
   */
  lineStyle?: LineStyle
  /**
   * How the camera moves between views (#279): `classic` is today's 0.9 s blend, the default;
   * `ship` turns to face the target, then flies straight in, and out the same way round
   * (shipFlight.ts). The home asks for `ship` (`NextHome`); `classic` is only the default.
   */
  flightStyle?: FlightStyle
  /**
   * A slow drift (about 1.2 degrees a second) round the body the camera has arrived at, and at
   * home while the clock is at real time (#279, shipDrift.ts). Off by default; the preview
   * turns it on. Input pauses it; reduced motion never runs it.
   */
  drift?: boolean
}

const isOnLabel = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest('[data-orrery-labels]') !== null

export class OrreryRenderer {
  readonly canvas: HTMLCanvasElement
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(FOV, 1, CAMERA_NEAR, 200_000)
  private readonly controls: OrbitControls
  private readonly bodies = new Map<BodyName, Mesh>()
  private readonly orbits = new Map<PlanetName, Line>()
  /** The A1 style's planet orbits (#278), in place of `orbits`; each with its own brightening. */
  private readonly neonOrbits = new Map<PlanetName, { path: NeonPath; brighten: Brighten }>()
  readonly lineStyle: LineStyle
  readonly flightStyle: FlightStyle
  /** The drift's state: input holds, idle stop, angle for refits, reduced motion (shipDrift.ts). */
  private readonly drift: DriftState
  /** The drift is running this frame: keeps the loop alive, and nothing else does for it. */
  private drifting = false
  /** The visitor paused the drift and the news pulse with the corner control (#294). */
  private motionPaused = false
  /** A preset refit (resize, reserve, inset) is placing the camera: keep the drift's angle. */
  private refitting = false
  /** A preset refit is re-aiming a running ship flight (#336): `flyTo` keeps a flight whose end holds. */
  private reaiming = false
  /** When the last re-aim ran, and the view whose re-aim is held back until its gap passes (#336). */
  private reaimAt = Number.NEGATIVE_INFINITY
  private reaimPending: FocusPreset | null = null
  /** The A1 lines' shared state; null in the classic style. */
  private readonly neon: NeonKit | null
  /** A chosen line is still brightening: keep drawing until it holds (#278). */
  private lineEasing = false
  /**
   * The stop the camera was sent to by an arrival in px (#347), and how far it stands from it: a
   * body that covers it fades while the camera is near it (see `styleOccluders`).
   */
  private stop: {
    name: BodyName
    distance: number
    /** The arrival's radius on screen, px, before it is fitted to the free stage (#301). */
    px: number
    /** What it draws past its disc (the Sun's corona): the fit keeps that in the stage too (#372). */
    halo: Halo | undefined
    /** The camera is still where the arrival put it: a refit may move it. A drag or zoom ends it. */
    fits: boolean
  } | null = null
  private readonly occluders = new OccluderFade()
  /** A covering body is still fading in or out: keep drawing until it holds (#347). */
  private fadeEasing = false
  /** The opacity each planet was last given, so a frame writes materials only on a change. */
  private readonly occluderShown = new Map<BodyName, number>()
  private readonly orbitGroup = new Group()
  private readonly bodyGroup = new Group()
  /** Spacecraft from JPL Horizons (#93); placed through the same scale as the planets. */
  private readonly craft: CraftLayer
  /** Major moons and Earth's Moon (#107), around their planets as drawn. */
  private readonly moons: MoonLayer
  /**
   * The focused craft as a 3D model (#115). GLTFLoader is its own chunk, fetched with the
   * first model, through the loader the detail view shares (gltfLoad.ts).
   */
  private readonly models = new CraftModelLayer(loadGltfScene, () => {
    this.markDirty()
  })
  /**
   * The chosen satellite as a 3D model in place of its marker (#194): its own, or its
   * family's stand-in. A second layer, so a craft focus and a satellite choice never clear
   * each other; only the chosen one is loaded, and it is disposed when the choice moves.
   */
  private readonly satModels = new CraftModelLayer(loadGltfScene, () => {
    this.markDirty()
  })
  /** Earth's neighbourhood (#92): the Earth frame, close approaches, Sun–Earth line, L1. */
  private readonly near: EarthNeighbourhood
  /** An object looked up at JPL and shown (#145): its marker and orbit line. */
  private readonly lookup = new LookupLayer()
  /** Comets and the interstellar objects (#99), each group behind its own switch. */
  private readonly small = new SmallBodyLayer()
  /** Satellites in the Earth frame (#98); a pass or a group arriving asks for a frame. */
  private readonly sats: SatLayer
  private onSatState: ((s: SatViewState) => void) | null = null
  private satStateKey = ''
  /** Faint dashed ring where Voyager 1 crossed the heliopause (#93), approximate. */
  private readonly heliopause = new Line(
    new BufferGeometry(),
    new LineDashedMaterial({
      color: new Color(HUD_HEX),
      transparent: true,
      opacity: 0.35,
      dashSize: 0.4,
      gapSize: 0.3,
    }),
  )
  /** Real imagery on the planets and the live Sun (#105). */
  private readonly skins = new BodySkins(
    (url) => new TextureLoader().loadAsync(url),
    () => {
      this.markDirty()
    },
  )
  private readonly sunImage = new SunImage({
    fetchJson: (url) => fetch(url),
    loadImage: loadCorsImage,
    onChange: (state) => {
      this.onSunImageChange(state)
    },
  })
  /** The live Sun image's start, which the preview home holds until its poster lifts (#333). */
  private readonly sunStart = createStartGate(() => {
    this.sunImage.start()
  })
  private sunState: SunImageState = { kind: 'loading' }
  private onSunState: ((state: SunImageState) => void) | null = null
  /** Earth's Horizons samples, used for Earth where they cover the date (#93). */
  private earthTrack: OrreryTrack | null = null
  private mode: ScaleMode = 'exaggerated'
  private visibility: Visibility = { planets: true, orbits: true, labels: true }
  private focusBody: SceneKey | null = null
  private orbitJd = Number.NaN
  private onFrame: ((items: readonly ProjectedBody[]) => void) | null = null
  private width: number
  private height: number
  private frameId = 0
  private lastDraw = 0
  private dirty = true
  private attached = false
  private stopPixelWatch: () => void = () => undefined
  private disposed = false
  /** The visitor's setting; it can change while the page is open (setReducedMotion). */
  private reducedMotion: boolean
  private readonly onContextLost: () => void
  /** What the frame reads: the page's clock, or the opening's while it runs (startOpening). */
  private clock: ClockReader
  private readonly liveClock: ClockReader
  private opening: OpeningDriver | null = null
  private readonly scratch = new Vector3()
  /**
   * Whether the camera follows the focus (#259). A pan lets go: the focus stays chosen and
   * drawn, and the view stays where the pan left it. Choosing a focus again follows it.
   */
  private following = true
  /** The focused craft model's drawn radius, px, this frame (null when none is drawn). */
  private modelPx: number | null = null
  /** The chosen satellite model's drawn radius, px, this frame (null when none is drawn). */
  private satModelPx: number | null = null
  /** Earth's drawn radius, px, and whether the Sun is on screen, as the satellite model saw them (#194). */
  private satEarthPx: number | null = null
  private sunVisible = false
  /** The chosen satellite's scene model, looked up when the choice or the satellite field changes. */
  private readonly satModelCache = new SceneModelCache()
  private preset: FocusPreset | null = DEFAULT_PRESET
  /** The view is still exactly a preset's (the user has not turned or zoomed): refit on resize. */
  private presetPristine = true
  /**
   * Px of the stage covered by the inspector, so the focus sits in what is left (#91). The inset
   * asked for: refits and `data-orrery-inset` read it. The projection offset actually drawn eases
   * to it (`insetEase`, #394).
   */
  private inset = { right: 0, bottom: 0, top: 0 }
  /** The inset the projection window is drawn with: eases to `inset` over INSET_EASE_MS (#394). */
  private readonly insetEase = new InsetEase({ right: 0, bottom: 0, top: 0 })
  /**
   * The canvas was resized since the last frame. The page's inset measure runs in the same
   * ResizeObserver pass as resize(), in either order, so an inset that arrives with a window
   * resize is cut too, not eased (#394). It survives a paused rAF (a hidden tab), so the first
   * inset after one is a cut; accepted.
   */
  private resizedSinceFrame = false
  /**
   * The key of the pick the camera is on its way to, or has reached (#349): `data-orrery-landed`
   * carries it once the flight is in, so the destination panel can open when it settles. Set at a
   * pick (`focusOn`), cleared when another pick starts or the focus is let go. A refit never
   * clears it (the panel opening is itself a refit).
   */
  private landing: SceneKey | null = null

  /** A pick begins (or, with null, none is in force): the landed mark goes until it arrives. */
  private beginLanding(key: SceneKey | null): void {
    this.landing = key
    delete this.canvas.dataset['orreryLanded']
  }

  /** The camera is where the pick sends it (a flight ended or was cut, a drag took over). */
  private land(): void {
    // Written only on a change: an observer of the mark sees no write for the same value.
    if (this.landing !== null && this.canvas.dataset['orreryLanded'] !== this.landing) {
      this.canvas.dataset['orreryLanded'] = this.landing
    }
  }

  /** A camera fly in progress: from/to positions and targets, wall-clock start. */
  private flight: {
    fromPos: Vector3
    toPos: Vector3
    fromTarget: Vector3
    toTarget: Vector3
    start: number
    ms: number
    /** The ship style's turn-and-fly plan; null for the classic blend (#279). */
    plan: ShipPlan | null
    /**
     * The followed object and where it was drawn when the flight began, or null when nothing is
     * followed (#295). The flight carries its motion since then, so a fast clock does not leave the
     * follow to snap the camera after it on arrival.
     */
    follow: { key: SceneKey; anchor: Vector3 } | null
    /** That motion as last carried, weighted (`followedShift`). */
    shift: Vector3
  } | null = null
  /** The spacecraft fly-in while it runs (#268): flyInDriver.ts. */
  private fly: FlyInDriver | null = null
  /** The fly-in's second pass: the model in its own small scene (nearPass.ts). */
  private readonly nearPass = new NearPass()
  private onFlyIn: ((state: FlyInState | null) => void) | null = null
  /** The scale things were last placed at: a change rebuilds the lines (#268). */
  private placedMode: ScaleMode = 'exaggerated'
  private placedBlend = 0
  /** Bumped at each full line rebuild: the comet and lookup layers' cache key (#268). */
  private lineEpoch = 0
  /**
   * The lines the fly-in's ease does not re-place each frame (comets', a looked-up object's,
   * the heliopause ring): hidden while it eases, rebuilt at either end (#268).
   */
  private readonly easeHidden = new Group()
  private readonly ambient = new AmbientLight(new Color(1, 1, 1), AMBIENT_INTENSITY)
  /**
   * Everything that is orrery furniture rather than a body: lines, other markers, the
   * satellites. The fly-in fades it on the way in (#268); otherwise it is always visible
   * (each layer keeps its own switches inside it).
   */
  private readonly decorGroup = new Group()
  /** The real stars, shown at true scale in the fly-in (#268), round the camera. */
  private readonly stars = buildStars(STAR_RADIUS)

  constructor(options: OrreryRendererOptions) {
    this.lineStyle = resolveLineStyle(options.lineStyle)
    this.flightStyle = resolveFlightStyle(options.flightStyle)
    this.drift = new DriftState(options.drift === true, options.reducedMotion, performance.now())
    this.neon = this.lineStyle === 'a1' ? new NeonKit() : null
    this.craft = new CraftLayer((pos) => this.toScene(pos), this.neon ?? undefined)
    this.moons = new MoonLayer(this.neon ?? undefined)
    this.near = new EarthNeighbourhood(this.neon ?? undefined)
    this.neon?.setSize(options.width, options.height)
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true })
    this.canvas = this.renderer.domElement
    this.canvas.dataset['orreryWebgl'] = ''
    this.canvas.dataset['orreryLines'] = this.lineStyle
    this.canvas.dataset['orreryFlightStyle'] = this.flightStyle
    this.reportDriftOption()
    this.canvas.dataset['orreryDrifting'] = 'false'
    if (this.drift.enabled) this.canvas.dataset['orreryMotionPaused'] = 'false'
    this.canvas.setAttribute('aria-hidden', 'true')
    this.width = options.width
    this.height = options.height
    this.reducedMotion = options.reducedMotion
    this.onContextLost = options.onContextLost
    this.clock = options.clock
    this.liveClock = options.clock
    // A pass or a group arriving asks for a frame.
    this.sats = new SatLayer(() => {
      this.markDirty()
    }, options.satSource)
    this.renderer.setPixelRatio(cappedPixelRatio(window))
    this.renderer.setSize(this.width, this.height, false)
    this.camera.aspect = this.width / Math.max(1, this.height)
    this.camera.updateProjectionMatrix()

    this.controls = new OrbitControls(this.camera, this.canvas)
    this.controls.enableDamping = !this.reducedMotion
    // Set from elapsed time before each frame's update() (frameDamping.ts, #275).
    this.controls.dampingFactor = ORBIT_DAMPING_60
    this.controls.minDistance = cameraMinDistance(Number.POSITIVE_INFINITY)
    this.controls.maxDistance = MAX_CAMERA_DISTANCE
    this.controls.addEventListener('change', this.onControlsChangeDraw)
    this.controls.addEventListener('change', this.onControlsChange)
    this.controls.addEventListener('start', this.onUserCamera)
    this.controls.addEventListener('end', this.onUserCameraEnd)
    this.flyHost = this.makeFlyHost()
    // Ahead of the controls' own handlers (capture), so a pinch's midpoint is known before
    // the update it causes is judged (#264).
    for (const type of ['pointerdown', 'pointermove'] as const) {
      this.canvas.addEventListener(type, this.onTouchPointer, { capture: true })
    }
    for (const type of ['pointerup', 'pointercancel'] as const) {
      this.canvas.addEventListener(type, this.onTouchLift, { capture: true })
    }

    this.buildScene()
    this.applyPreset(DEFAULT_PRESET, true)
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost)
    this.canvas.dataset['orreryScale'] = this.mode
  }

  private buildScene(): void {
    this.decorGroup.add(
      this.orbitGroup,
      this.craft.paths,
      this.craft.stalks,
      this.craft.markers,
      this.satModels.group,
      this.near.group,
      this.sats.group,
      this.lookup.marker,
      this.small.markers,
    )
    this.scene.add(this.bodyGroup, this.models.group, this.decorGroup, this.stars)
    setStarsOpacity(this.stars, 0)
    // Its orbit line is an orbit: the Orbits switch hides it with the planets' (#145), and
    // the comets' and interstellar objects' lines with them (#99).
    this.easeHidden.add(this.heliopause, this.lookup.path, this.lookup.nearPath, this.small.paths)
    this.orbitGroup.add(this.easeHidden)
    // The Planets switch hides the moons with their planets; their loops are orbits, so
    // they sit with the planets' orbit lines under the Orbits switch too.
    this.bodyGroup.add(this.moons.group)
    this.orbitGroup.add(this.moons.orbits)
    this.scene.add(this.ambient, new PointLight(new Color(1, 1, 1), SUNLIGHT_INTENSITY, 0, 0))
    for (const name of ['Sun', ...PLANETS] as BodyName[]) {
      const mesh = new Mesh(
        // 64 x 32: in the fly-in a planet can fill the view (Jupiter from Juno), and a
        // coarser sphere shows its facets at the limb (#268).
        new SphereGeometry(1, 64, 32),
        new MeshBasicMaterial({ color: new Color(BODY_HEX[name] ?? HUD_HEX) }),
      )
      mesh.name = name
      this.bodies.set(name, mesh)
      this.bodyGroup.add(mesh)
    }
    for (const planet of PLANETS) {
      const color = new Color(BODY_HEX[planet] ?? HUD_HEX)
      if (this.neon) {
        const path = this.neon.create('planet', {
          color,
          opacity: ORBIT_OPACITY,
          capacity: ORBIT_SAMPLES + 1,
        })
        this.neonOrbits.set(planet, { path, brighten: new Brighten() })
        this.orbitGroup.add(path.object)
        continue
      }
      const line = new Line(
        new BufferGeometry(),
        new LineBasicMaterial({ color, transparent: true, opacity: ORBIT_OPACITY }),
      )
      this.orbits.set(planet, line)
      this.orbitGroup.add(line)
    }
    this.skins.build(this.bodies)
  }

  private onSunImageChange(state: SunImageState): void {
    const sun = this.bodies.get('Sun')
    if (state.kind === 'live' && sun) this.skins.setSunImage(sun, state.image)
    this.sunState = state
    this.canvas.dataset['orrerySun'] = state.kind
    this.onSunState?.(state)
    this.markDirty()
  }

  /**
   * Hold the live Sun image's request (NOAA's frame list, then a 650 kB picture) back, or let
   * it go (#333). The preview home holds it while its poster is up, so it does not share the
   * link with the craft data the first frame waits for. Nothing holds it by default.
   */
  holdSunImage(held: boolean): void {
    this.sunStart.hold(held)
  }

  /** The live Sun's state, for the inspector (#105). Called now and on every change. */
  setOnSunImage(cb: ((state: SunImageState) => void) | null): void {
    this.onSunState = cb
    cb?.(this.sunState)
  }

  /**
   * The scale things are placed at: the visitor's mode, or true scale (the proportional
   * mode's placement) once the fly-in has eased toward it (#268).
   */
  private placeMode(): ScaleMode {
    return this.fly && this.fly.trueness >= 1 ? 'proportional' : this.mode
  }

  /** How far the fly-in has eased the visitor's scale to true scale: 0 to 1 (#268). */
  private blend(): number {
    return this.fly?.trueness ?? 0
  }

  /**
   * Scene position of a heliocentric ecliptic position under the current mode; in the fly-in's
   * ease, part way from the visitor's mode to true scale (#268).
   */
  private toScene(pos: { x: number; y: number; z: number }): Vector3 {
    const linear = new Vector3(pos.x * LINEAR_K, pos.z * LINEAR_K, -pos.y * LINEAR_K)
    const e = this.blend()
    if (this.mode === 'proportional' || e >= 1) return linear
    const p = place3d(pos)
    const placed = new Vector3(p.x, p.y, p.z)
    return e > 0 ? placed.lerp(linear, e) : placed
  }

  /**
   * A body's radius in scene units before the minimum on-screen size is applied; in the
   * fly-in's ease, part way to its true size, geometrically (#268).
   */
  private radiusOf(name: SceneKey): number {
    const from = modeRadius(this.mode, name)
    const e = this.blend()
    if (e <= 0) return from
    const to = modeRadius('proportional', name)
    return e >= 1 ? to : from ** (1 - e) * to ** e
  }

  private minPx(name: SceneKey): number {
    if (!isBody(name)) return CRAFT_ICON_PX / 2
    const e = this.blend()
    const floor = bodyMinPx(name, this.mode)
    if (e <= 0) return floor
    // The ease moves the floor to true scale's, and close in a body is its true size or a
    // point of light (#268).
    const eased = floor + (bodyMinPx(name, 'proportional') - floor) * e
    return TRUE_FLOOR_PX + (eased - TRUE_FLOOR_PX) * (this.fly?.decor ?? 1)
  }

  /** Scene units that cover one px at a distance from the camera. */
  private unitsPerPx(depth: number): number {
    return (2 * Math.tan(((FOV / 2) * Math.PI) / 180) * depth) / Math.max(1, this.height)
  }

  /** Each frame: grow any body that would draw below its minimum on-screen size. */
  private applyMinPixelSize(): void {
    const t = this.earthOpenness()
    for (const [name, mesh] of this.bodies) {
      const depth = mesh.position.distanceTo(this.camera.position)
      mesh.scale.setScalar(
        Math.max(this.drawnRadius(name, t), this.minPx(name) * this.unitsPerPx(depth)),
      )
    }
    this.placeEarthFrame()
    this.placeSats(t)
    for (const a of this.near.asteroids.visible())
      this.floorPx(a.mesh, ASTEROID_MIN_PX, PX_CEILING.asteroid)
    if (this.near.l1.visible) this.floorPx(this.near.l1, L1_MIN_PX, PX_CEILING.l1)
    if (this.sats.marker.visible)
      this.floorPx(this.sats.marker, SAT_MARKER_MIN_PX, PX_CEILING.satMarker)
    this.sizeSatModel()
    if (this.sats.selectRing.visible) {
      // The ring stands outside a model, still under the Sun.
      const sun = this.bodies.get('Sun')
      const ringPx = satRingPx({
        modelPx: this.satModelPx,
        sunPx: sun ? this.drawnPx(sun) : Number.NaN,
        sunVisible: this.sunVisible,
      })
      this.floorPx(this.sats.selectRing, ringPx, ringPx)
    }
    if (this.lookup.marker.visible) {
      const depth = this.lookup.marker.position.distanceTo(this.camera.position)
      this.lookup.marker.scale.setScalar(lookupMarkerRadius(this.unitsPerPx(depth)))
    }
    for (const s of this.small.visible()) {
      if (s.group === 'dwarfs') this.floorPx(s.mesh, DWARF_MIN_PX, PX_CEILING.dwarf)
      else this.floorPx(s.mesh, SMALL_BODY_MIN_PX, PX_CEILING.smallBody)
    }
    // Charon goes around Pluto's marker as just clamped, then gets its own clamp (#99).
    this.small.placeMoons(this.focusBody)
    for (const m of this.small.moonMeshes())
      this.floorPx(m, DWARF_MOON_MIN_PX, PX_CEILING.dwarfMoon)
    for (const ring of this.sats.flagRings())
      this.floorPx(ring, SAT_REENTRY_MIN_PX, PX_CEILING.satReentry)
    for (const c of this.craft.visible()) {
      const depth = c.mesh.position.distanceTo(this.camera.position)
      c.mesh.scale.setScalar(craftIconScale(this.unitsPerPx(depth)))
    }
    // Maps once a planet is big enough on screen; the flat dot below that (#105).
    // A body out of view counts as size 0, so its map is not fetched until it is seen.
    const skinned = this.skins.apply((planet) => {
      const mesh = this.bodies.get(planet)
      if (!mesh) return 0
      this.scratch.copy(mesh.position).project(this.camera)
      const { x, y, z } = this.scratch
      if (z > 1 || Math.abs(x) > SKIN_VIEW_NDC || Math.abs(y) > SKIN_VIEW_NDC) return 0
      return mesh.scale.x / this.unitsPerPx(mesh.position.distanceTo(this.camera.position))
    }, this.bodies)
    this.canvas.dataset['orrerySkins'] = skinned.join(',')
    if (this.skins.nightDrawn) this.canvas.dataset['orreryNight'] = 'on'
    this.skins.faceCamera(this.camera.position)
    this.runEarthHook()
    this.placeMoons()
    this.placeModel()
    this.placeSatModel()
    this.writePxProbe()
  }

  /** Hold a mesh between `px` and `maxPx` in radius on screen (no ceiling: floor only). */
  private floorPx(mesh: Object3D, px: number, maxPx?: number): void {
    const depth = mesh.position.distanceTo(this.camera.position)
    mesh.scale.setScalar(clampRadius(mesh.scale.x, this.unitsPerPx(depth), px, maxPx))
  }

  /** A mesh's drawn radius, px, from its scale and its distance to the camera. */
  private drawnPx(mesh: Object3D): number {
    return mesh.scale.x / this.unitsPerPx(mesh.position.distanceTo(this.camera.position))
  }

  /**
   * Test probe (#195, #196): the drawn radii, px, as JSON on the canvas. Only runs when
   * a test has put `data-orrery-px` on the canvas, so production pays one attribute check.
   */
  private writePxProbe(): void {
    if (!this.canvas.hasAttribute('data-orrery-px')) return
    const px = (mesh: Object3D): number => Math.round(this.drawnPx(mesh) * 100) / 100
    const maxOf = (meshes: Object3D[]): number | null =>
      meshes.length === 0 ? null : Math.max(...meshes.map(px))
    const sun = this.bodies.get('Sun')
    const craft = this.craft.visible()
    this.canvas.dataset['orreryPx'] = JSON.stringify({
      sun: sun ? px(sun) : null,
      // A sprite's scale is its side, so half of it is the radius the Sun is compared by.
      craft: ((): number | null => {
        const side = maxOf(craft.map((c) => c.mesh))
        return side === null ? null : side / 2
      })(),
      model: this.modelPx === null ? null : Math.round(this.modelPx * 100) / 100,
      satModel: this.satModelPx === null ? null : Math.round(this.satModelPx * 100) / 100,
      // With the chosen satellite's model: Earth's radius and whether the Sun counted as on screen.
      satEarth: this.satEarthPx === null ? null : Math.round(this.satEarthPx * 100) / 100,
      satSunVisible: this.satModelPx === null ? null : this.sunVisible,
      moon: maxOf(this.moons.visible().map((m) => m.mesh)),
      l1: this.near.l1.visible ? px(this.near.l1) : null,
      asteroid: maxOf(this.near.asteroids.visible().map((a) => a.mesh)),
      satMarker: this.sats.marker.visible ? px(this.sats.marker) : null,
      satSelect: this.sats.selectRing.visible ? px(this.sats.selectRing) : null,
      lookup: this.lookup.marker.visible ? px(this.lookup.marker) : null,
      satReentry: maxOf(this.sats.flagRings()),
      smallBody: maxOf(
        this.small
          .visible()
          .filter((s) => s.group !== 'dwarfs')
          .map((s) => s.mesh),
      ),
      dwarf: maxOf(
        this.small
          .visible()
          .filter((s) => s.group === 'dwarfs')
          .map((s) => s.mesh),
      ),
      dwarfMoon: maxOf(this.small.moonMeshes()),
    })
  }

  /**
   * A body's radius before the px floor, as the Earth frame opens by `t` (#92): Earth
   * shrinks to the frame's unit, and the other bodies to dots, so the inset never
   * crowds against an exaggerated Venus or Sun.
   */
  private drawnRadius(name: BodyName, t: number): number {
    const r = this.radiusOf(name)
    if (t <= 0) return r
    return name === 'Earth' ? earthFrameRadius(r, t) : r * (1 - t)
  }

  /**
   * How open the Earth frame is (#92): from the camera's and its target's distances to
   * Earth in frame units. Closed in the proportional mode (true scale) and without
   * Horizons' Earth for the date.
   */
  private earthOpenness(): number {
    const earth = this.bodies.get('Earth')
    const openable = this.earthOpenable()
    if (!earth || openable === 0) return 0
    const open = earthFrameBlend(
      earth.position.distanceTo(this.camera.position) / EARTH_FRAME_UNIT,
      earth.position.distanceTo(this.controls.target) / EARTH_FRAME_UNIT,
    )
    return open * openable
  }

  /**
   * How far the Earth frame may open at all, 0 to 1: 0 in the proportional mode and without
   * Horizons' Earth for the date; the fly-in's ease closes it as it goes to true scale (#268).
   */
  private earthOpenable(): number {
    if (this.placeMode() === 'proportional' || !this.near.coversEarth(this.lastJd)) return 0
    return 1 - this.blend()
  }

  /**
   * The radius a body will draw with the camera `distance` from it, before the px floor, for an
   * arrival by px (#311): Earth's is its frame's, closed or open by where the camera stands; any
   * other body's is a plain number. Read once at the pick, so a frame that opens mid-flight (an
   * Earth track arriving late, the fly-in's blend changing) lands at the pick-time size, the same
   * limit the open-frame assumption had before #311.
   */
  private arrivalRadius(name: SceneKey): number | ((distance: number) => number) {
    const r = this.radiusOf(name)
    if (name !== 'Earth') return r
    const openable = this.earthOpenable()
    return (distance) => earthRadiusAt(r, distance, openable)
  }

  /**
   * Earth's neighbourhood for this frame (#92): the L1/L2 craft moved into the Earth
   * frame; the close approaches, the Sun–Earth line and L1 placed in it.
   */
  private placeEarthFrame(forceOpen = false): void {
    const earth = this.bodies.get('Earth')
    if (!earth || Number.isNaN(this.lastJd)) return
    // Forced open: where things will be once a focus flight arrives (it ends inside it), so
    // at the open frame's radius. The px floor is for the camera as it is now, and from
    // far off it scaled the whole frame up (#133: a close approach was fitted about 60
    // times too far from Earth).
    const open = forceOpen && this.near.coversEarth(this.lastJd)
    const t = open ? 1 : this.earthOpenness()
    const radius = open ? this.drawnRadius('Earth', 1) : this.earthFrameRadius(earth, t)
    const frame = this.near.view(this.lastJd, earth.position, radius, t, (p) => this.toScene(p))
    // Any craft near Earth (the L1/L2 ones; Europa Clipper on its Earth flyby) goes into
    // the frame with the Moon and the close approaches, so they share one scale.
    this.craft.placeNear((helio) => this.near.placeNear(helio, frame, NEAR_FRAME_AU))
    // A looked-up object's pass is placed against Earth at each of its dates (#151).
    this.lookup.placeNear({
      t: frame.t,
      earthTrack: this.earthTrack,
      maxAu: NEAR_FRAME_AU,
      earth: frame.earth,
      radius: frame.radius,
      at: (helio, jd) => this.near.placeNearAt(helio, jd, frame, NEAR_FRAME_AU),
    })
    this.small.placeNear((helio) => this.near.placeNear(helio, frame, NEAR_FRAME_AU))
    this.near.place(this.lastJd, frame)
  }

  /** Earth's radius as drawn this frame, the Earth frame's unit, with its px floor. */
  private earthFrameRadius(earth: Mesh, t: number): number {
    return Math.max(
      this.drawnRadius('Earth', t),
      this.minPx('Earth') * this.unitsPerPx(earth.position.distanceTo(this.camera.position)),
    )
  }

  /**
   * The satellites (#98), once per drawn frame: around Earth as drawn, by the camera's
   * distance and the clock's rate. The page hears when their state changes.
   */
  private placeSats(t: number): void {
    const earth = this.bodies.get('Earth')
    if (!earth || Number.isNaN(this.lastJd)) return
    const clock = this.clock.motion()
    const radius = this.earthFrameRadius(earth, t)
    // The labels test against the same Earth the satellite ring dims by (#219).
    this.occluderRadius = radius
    this.sats.place({
      jd: this.lastJd,
      simMs: this.clock.simTime(),
      wallMs: performance.now(),
      rate: clock.playing ? clock.rate : 0,
      earth: earth.position,
      radius,
      earthPx: radius / this.unitsPerPx(earth.position.distanceTo(this.camera.position)),
      // Proportional has no Earth frame: its distances are true already (#271).
      openness:
        this.placeMode() === 'proportional'
          ? trueScaleOpenness(
              earth.position.distanceTo(this.camera.position) / modeRadius('proportional', 'Earth'),
            )
          : t,
      camera: this.camera.position,
      pixelRatio: this.renderer.getPixelRatio(),
      aspect: this.width / Math.max(1, this.height),
      stagePx: Math.min(this.width, this.height),
    })
    const state = this.satState()
    const key = `${JSON.stringify(state.groups)}|${String(state.total)}|${String(state.drawn)}|${String(state.outOfWindow)}|${state.mode}`
    if (key !== this.satStateKey) {
      this.satStateKey = key
      this.onSatState?.(state)
    }
  }

  private satState(): SatViewState {
    return { ...this.sats.snapshot(), mode: this.sats.mode() }
  }

  /** The satellite groups switched on (#98); fetched once the Earth frame opens. */
  setSatGroups(groups: ReadonlySet<SatGroupId>): void {
    this.sats.setEnabled(groups)
    this.markDirty()
  }

  /**
   * Elements of the objects Space-Track predicts will re-enter (#154): the page hands over
   * the rows, the worker propagates them whatever the switches say. The renderer never
   * reads the API itself.
   */
  setReentryElements(rows: readonly unknown[]): void {
    this.sats.setReentryRows(rows)
    this.markDirty()
  }

  /** Objects Space-Track predicts will re-enter soon, by NORAD id (#101): ringed in amber. */
  setReentries(noradIds: readonly string[]): void {
    this.sats.setFlagged(noradIds)
    this.markDirty()
  }

  /** The satellites' state, for the controls and the stage notice. Called now and on change. */
  setOnSatState(cb: ((s: SatViewState) => void) | null): void {
    this.onSatState = cb
    cb?.(this.satState())
  }

  /**
   * The followed craft, while the camera sits at its closest zoom on it (zoom-to-enter,
   * #261); otherwise null. Not during a flight, and never a planet or satellite.
   */
  closestCraft(): SceneKey | null {
    const key = this.focusBody
    if (!key || isBody(key) || !this.following || this.flight || this.fly) return null
    if (!this.craft.naifIdOf(key)) return null
    const distance = this.camera.position.distanceTo(this.controls.target)
    return distance <= this.controls.minDistance * AT_LIMIT_SLACK ? key : null
  }

  /**
   * Fly in to a spacecraft in this view (#268): ease to true scale, then fly to its model at
   * its real size (flyInDriver.ts). False when the key is not a craft drawn now.
   */
  enterFlyIn(key: SceneKey, options: FlyInOptions): boolean {
    if (this.fly?.key === key && this.fly.phase !== 'leave') return true
    // Replacing a fly-in: back to the visitor's own view first, so the new one saves that.
    if (this.fly) this.endFly(true, false)
    const naif = isBody(key) ? null : this.craft.naifIdOf(key)
    const at = naif ? this.drawnPosition(key) : null
    if (!naif || !at) return false
    // Aim at the craft, keeping the camera's side and distance: a focus flight still running,
    // or a slide that let go of the follow, would otherwise leave the view off it.
    const offset = this.camera.position.clone().sub(this.controls.target)
    this.controls.target.copy(at)
    this.camera.position.copy(at).add(offset)
    this.camera.lookAt(at)
    // Follow the craft and show its model, as focusOn does, without moving the camera.
    this.focusBody = key
    this.following = true
    this.preset = null
    this.focusFramed = false
    this.flight = null
    this.canvas.dataset['orreryFocus'] = key
    this.models.show(key, naif)
    this.fly = new FlyInDriver(this.flyHost, key, options, performance.now())
    this.controls.enablePan = false
    this.markDirty()
    return true
  }

  /** Fly back out and ease back to the visitor's scale (#268); at once if it had not begun. */
  leaveFlyIn(): void {
    const fly = this.fly
    if (!fly) return
    if (!fly.startLeave(performance.now(), this.lastJd)) this.endFly(true)
    this.markDirty()
  }

  /**
   * Turn the camera about its target by these angles (radians), or move it to `zoom` times its
   * distance, within the limits: the fly-in's arrow keys and zoom buttons (#268), as a drag
   * or a scroll would.
   */
  nudgeCamera(dAzimuth: number, dPolar: number, zoom = 1): void {
    this.onUserCamera()
    const offset = this.camera.position.clone().sub(this.controls.target)
    const s = new Spherical().setFromVector3(offset)
    s.theta += dAzimuth
    s.phi = Math.min(Math.PI - NUDGE_POLE_MARGIN, Math.max(NUDGE_POLE_MARGIN, s.phi + dPolar))
    s.radius = Math.min(
      this.controls.maxDistance,
      Math.max(this.controls.minDistance, s.radius * zoom),
    )
    this.camera.position.setFromSpherical(s).add(this.controls.target)
    this.camera.lookAt(this.controls.target)
    this.controls.update()
    this.markDirty()
  }

  flyInPhase(): FlyInPhase | null {
    return this.fly?.phase ?? null
  }

  /** At the fly-in's zoom-out wall: a fresh push out leaves (#268). */
  flyInAtWall(): boolean {
    return this.fly?.atWall(AT_LIMIT_SLACK) ?? false
  }

  /** The fly-in's state for the page, each drawn frame; null when it ends. */
  setOnFlyIn(cb: ((state: FlyInState | null) => void) | null): void {
    this.onFlyIn = cb
  }

  /** What the fly-in reads from the scene. */
  private readonly flyHost: FlyInHost

  private makeFlyHost(): FlyInHost {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the host's getter needs it
    const self = this
    return {
      camera: this.camera,
      controls: this.controls,
      // A getter: the fly-in reads the setting each frame, and it can change (#279).
      get reducedMotion() {
        return self.reducedMotion
      },
      unitsPerAu: LINEAR_K,
      fovDeg: FOV,
      aspect: () => this.width / Math.max(1, this.height),
      heightPx: () => this.height,
      freeShare: () => {
        const w = Math.max(1, this.width)
        const h = Math.max(1, this.height)
        const { right, bottom, top } = this.inset
        const blocked = Math.max(bottom, this.reserveBottomPx) + top
        return { x: Math.max(0.2, (w - right) / w), y: Math.max(0.2, (h - blocked) / h) }
      },
      drawn: (key) => this.drawnPosition(key),
      helio: (key) => this.craft.helioOf(key),
      bodies: () =>
        (['Sun', ...PLANETS] as BodyName[]).flatMap((name) => {
          const mesh = this.bodies.get(name)
          return mesh ? [{ helio: this.bodyHelio(name, this.lastJd), drawn: mesh.position }] : []
        }),
      shape: () => this.models.shape(),
      facing: (key) => this.craftFacing(key),
    }
  }

  /** Advance the fly-in for this frame: its phase, scale, light, and the model's pass. */
  private stepFly(now: number): void {
    const fly = this.fly
    if (!fly) return
    const result = fly.step(now, this.models.settled(), this.lastJd)
    if (result === 'lost') {
      this.endFly(false)
      return
    }
    if (result === 'done') {
      this.endFly(true)
      return
    }
    // At true scale the model draws in its own pass (nearPass.ts). Through the ease it stays in
    // the orrery's, at icon size, so a body in front of it still hides it.
    const near = fly.phase !== 'waiting' && fly.trueness >= 1
    if (near && this.models.group.parent !== this.nearPass.scene) {
      this.nearPass.hold(this.models.group)
    } else if (!near && this.models.group.parent !== this.scene) {
      this.nearPass.hold(null)
      this.scene.add(this.models.group)
    }
    // The orrery's ambient eases to the fly-in's faint night-side fill, and the stars come out.
    this.ambient.intensity = AMBIENT_INTENSITY + (FILL_INTENSITY - AMBIENT_INTENSITY) * fly.trueness
    setStarsOpacity(this.stars, fly.trueness)
  }

  /**
   * End the fly-in at once; `restore` puts the camera back where the visitor had it. The page
   * hears of it (null) unless a new fly-in is replacing this one.
   */
  private endFly(restore: boolean, notify = true): void {
    const fly = this.fly
    if (!fly) return
    this.fly = null
    this.scene.add(this.models.group)
    this.nearPass.hold(null)
    this.controls.enablePan = true
    this.controls.maxDistance = MAX_CAMERA_DISTANCE
    this.ambient.intensity = AMBIENT_INTENSITY
    setStarsOpacity(this.stars, 0)
    this.applyDecor(1)
    // Back to the visitor's scale first, so the camera goes back about the craft as drawn.
    this.updateBodies(true)
    if (restore) fly.restoreCamera()
    this.syncMinDistance()
    this.controls.update()
    this.markDirty()
    if (notify) this.onFlyIn?.(null)
  }

  /** The Sun's or a planet's heliocentric position at `jd`, au: as placeBodies places it. */
  private bodyHelio(name: BodyName, jd: number): { x: number; y: number; z: number } {
    if (name === 'Sun') return { x: 0, y: 0, z: 0 }
    if (name === 'Earth' && this.earthTrack) return earthState(this.earthTrack, jd).position
    return heliocentric(name, jd)
  }

  /** The decoration's opacity now, and each faded material's own (#268). */
  private decorShown = 1
  private readonly decorBase = new Map<Material, { opacity: number; transparent: boolean }>()

  /**
   * Fade the orrery's furniture (lines, other markers) by `decor`; hide it outright near 0, so
   * nothing invisible is drawn. 1 puts every material back as it was.
   */
  private applyDecor(decor: number): void {
    if (decor === this.decorShown) return
    this.decorShown = decor
    this.decorGroup.visible = decor > DECOR_HIDDEN
    if (decor >= 1) {
      for (const [m, base] of this.decorBase) {
        m.opacity = base.opacity
        m.transparent = base.transparent
      }
      this.decorBase.clear()
      return
    }
    this.decorGroup.traverse((o) => {
      if (!(o instanceof Line || o instanceof Sprite || o instanceof LineSegments2)) return
      const materials = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of materials as Material[]) {
        let base = this.decorBase.get(m)
        if (!base) {
          base = { opacity: m.opacity, transparent: m.transparent }
          this.decorBase.set(m, base)
        }
        m.transparent = true
        m.opacity = base.opacity * decor
      }
    })
  }

  /**
   * Draw the frame. In the fly-in, two passes (nearPass.ts): the orrery with its near plane
   * set from the nearest body's surface, then, over a cleared depth buffer, the model.
   */
  /**
   * The A1 lines' state for this frame (#278): the depth their width tapers against, where
   * the chosen planet is (its own orbit clears round it), each orbit's brightest place, and
   * the one-time brightening of the chosen line. Sets `lineEasing` while a brightening runs.
   */
  private styleNeonLines(now: number): void {
    const kit = this.neon
    if (!kit) return
    this.camera.updateMatrixWorld()
    kit.setDepth(this.camera.position.distanceTo(this.controls.target))
    const focus = this.focusBody
    const chosen = focus !== null && (PLANETS as readonly string[]).includes(focus)
    const mesh = chosen && focus ? this.bodies.get(focus as BodyName) : undefined
    kit.setFocus(mesh?.position ?? null, mesh?.scale.x ?? 0, this.camera.matrixWorldInverse)
    let easing = false
    let chosenLit = 0
    for (const planet of PLANETS) {
      const orbit = this.neonOrbits.get(planet)
      if (!orbit) continue
      const days = periodYears(planet) * DAYS_PER_YEAR
      const phase = ((((this.lastJd - this.orbitJd) / days) % 1) + 1) % 1
      orbit.path.setPhase(phase)
      orbit.path.setClears(chosen && focus === planet)
      const lit = orbit.brighten.step(focus === planet, now, this.reducedMotion)
      orbit.path.setBrighten(lit)
      if (focus === planet) chosenLit = lit
      if (orbit.brighten.easing) easing = true
    }
    // For the e2e checks: how bright the chosen planet's orbit is, 0 to 1.
    const litText = chosenLit.toFixed(2)
    if (this.canvas.dataset['orreryLineBrighten'] !== litText) {
      this.canvas.dataset['orreryLineBrighten'] = litText
    }
    if (this.craft.styleNeon(now, this.reducedMotion)) easing = true
    this.lineEasing = easing
  }

  /**
   * A body between the camera and the stop does not cover it (#347, ADR 0038): Venus, drawn big
   * on the line in, sat over the Sun as a flat disc, and the drift turns the camera so another
   * can cross later. The camera is never moved for it; the body that covers fades and returns
   * when it clears (occlusion.ts). Only near the stop (within `OCCLUDER_REACH` of its arrival
   * distance): a visitor who has zoomed out to see the system sees every body. The Sun is never
   * faded: its live image is a sprite of its own. Moons (a faded planet's go with it) and craft
   * fade the same way (#360). A frame allocates nothing: scratch vectors, one reused stop view,
   * mutable fade levels, and walks with bound callbacks.
   */
  private styleOccluders(now: number): void {
    const stop = this.stopInReach()
    this.occNow = now
    this.occStop = stop
    this.bodies.forEach(this.fadePlanet)
    // After the planets: a moon follows its planet's cover.
    this.moons.eachMoon(this.fadeMoon)
    this.craft.eachCraft(this.fadeCraft)
    this.fadeEasing = this.occluders.easing
  }

  /** This frame's stop view and time for the fade callbacks below (set by `styleOccluders`). */
  private occStop: Stop | null = null
  private occNow = 0
  private readonly occCover = new CoverSet()
  private readonly occMeshes = new MeshFades()
  /** The candidate under test, reused: its position is the mesh's own, never copied. */
  private readonly occCandidate: { position: Vector3; radius: number } = {
    position: new Vector3(),
    radius: 0,
  }
  /** The stop's view while the camera is near it, reused every frame. */
  private readonly stopView: { -readonly [K in keyof Stop]: Stop[K] } = {
    position: new Vector3(),
    drawnRadius: 0,
    dir: new Vector3(),
    distance: 0,
  }

  private readonly fadePlanet = (mesh: Mesh, name: BodyName): void => {
    if (name === 'Sun') return
    const stop = this.occStop
    const candidate = this.occCandidate
    candidate.position = mesh.position
    candidate.radius = mesh.scale.x
    const covered = this.occCover.test(
      stop && name !== this.stop?.name ? stop : null,
      name,
      candidate,
    )
    const opacity = this.occluders.step(name, covered, this.occNow, this.reducedMotion)
    if (opacity === (this.occluderShown.get(name) ?? 1)) return
    this.occluderShown.set(name, opacity)
    // Gone is gone: nothing invisible is drawn, and the skin (its child) goes with it.
    mesh.visible = opacity > OCCLUDER_HIDDEN
    applyOpacity(mesh.material as MeshBasicMaterial, opacity)
    this.skins.setOpacity(name, opacity)
  }

  /** A moon or craft: its cover decides a fade of its own material; `visible` stays the layer's. */
  private fadeSmall(key: string, mesh: Mesh | Sprite, radius: number, parent?: string): void {
    const candidate = this.occCandidate
    candidate.position = mesh.position
    candidate.radius = radius
    const covered = this.occCover.test(mesh.visible ? this.occStop : null, key, candidate, parent)
    this.occMeshes.set(mesh, this.occluders.step(key, covered, this.occNow, this.reducedMotion))
  }

  private readonly fadeMoon = (key: string, parent: PlanetName, mesh: Mesh): void => {
    this.fadeSmall(key, mesh, mesh.scale.x, parent)
  }

  private readonly fadeCraft = (key: string, mesh: Sprite): void => {
    // A sprite's scale is its width: half is the radius the cover test wants.
    this.fadeSmall(key, mesh, mesh.scale.x / 2)
  }

  /** The stop and the camera's line to it, while the camera is near the stop; else null. */
  private stopInReach(): Stop | null {
    const stop = this.stop
    const mesh = stop && this.focusBody === stop.name ? this.bodies.get(stop.name) : undefined
    if (!stop || !mesh) return null
    const view = this.stopView
    const dir = view.dir.copy(this.camera.position).sub(mesh.position)
    const distance = dir.length()
    if (!(distance > 0) || distance > stop.distance * OCCLUDER_REACH) return null
    // The Sun draws wider than its sphere: its corona is part of what must stay uncovered.
    view.position = mesh.position
    view.drawnRadius =
      stop.name === 'Sun' ? sunDrawnReach(mesh.scale.x, distance).radius : mesh.scale.x
    view.distance = distance
    dir.divideScalar(distance)
    return view
  }

  private drawScene(): void {
    this.styleNeonLines(performance.now())
    this.styleOccluders(performance.now())
    const fly = this.fly
    const flying = fly !== null && fly.phase !== 'waiting'
    // Proportional comes in to true size (#271): its near plane follows the nearest
    // surface too, or Earth would clip long before the satellites show.
    if (!flying && this.placeMode() !== 'proportional') {
      this.renderer.render(this.scene, this.camera)
      return
    }
    const cam = this.camera.position
    const surfaces: number[] = []
    for (const mesh of this.bodies.values())
      surfaces.push(mesh.position.distanceTo(cam) - mesh.scale.x)
    for (const m of this.moons.visible())
      surfaces.push(m.mesh.position.distanceTo(cam) - m.mesh.scale.x)
    // Outside the fly-in a camera turned about an off-centre target can end up inside a
    // body: that body is then not in view, and its negative surface would take the near
    // plane to FLY_NEAR_MIN and the depth precision of everything else with it (#271).
    if (!flying) {
      for (let i = surfaces.length - 1; i >= 0; i -= 1)
        if (!((surfaces[i] ?? 0) > 0)) surfaces.splice(i, 1)
    }
    this.camera.near = bodyNearPlane(surfaces, FLY_NEAR_MIN, CAMERA_NEAR)
    this.camera.updateProjectionMatrix()
    try {
      this.renderer.render(this.scene, this.camera)
      if (fly && flying) this.drawNear(fly)
    } finally {
      this.camera.near = CAMERA_NEAR
      this.camera.updateProjectionMatrix()
    }
  }

  /** The fly-in's second pass: the model over a cleared depth buffer (nearPass.ts). */
  private drawNear(fly: FlyInDriver): void {
    const at = this.drawnPosition(fly.key)
    const sun = this.bodies.get('Sun')
    const inNear = this.models.group.parent === this.nearPass.scene
    if (at && sun && inNear && this.models.shownKey() === fly.key && fly.unit > 0) {
      this.nearPass.sync({
        main: this.camera,
        centre: at,
        unit: fly.unit,
        fullShare: fly.fullShare,
        toSun: sun.position.clone().sub(at).normalize(),
      })
      this.renderer.autoClear = false
      try {
        this.renderer.clearDepth()
        this.renderer.render(this.nearPass.scene, this.nearPass.camera)
      } finally {
        this.renderer.autoClear = true
      }
    }
  }

  /** Tell the page where the fly-in is this frame. */
  private emitFly(): void {
    const fly = this.fly
    if (!fly || !this.onFlyIn) return
    this.onFlyIn(
      fly.state(
        (p) => {
          this.scratch.copy(p).project(this.camera)
          if (this.scratch.z > 1) return null
          return {
            x: ((this.scratch.x + 1) / 2) * this.width,
            y: ((1 - this.scratch.y) / 2) * this.height,
          }
        },
        (d) => this.unitsPerPx(d),
      ),
    )
  }

  /** A satellite's details for the inspector (#98), or null when it is not loaded. */
  satellite(key: SceneKey): SatInfo | null {
    return this.sats.info(key)
  }

  /** The loaded satellites' names, ids, groups, orbit classes and launches (#158). */
  satField(): SatFieldInfo | null {
    return this.sats.field()
  }

  /** Every loaded object in a satellite group, for search. */
  satellites(group: SatGroupId): { key: string; name: string }[] {
    return this.sats.listGroup(group)
  }

  /** The focused craft's model at its position, its axis along its attitude (#115). */
  private placeModel(): void {
    this.modelPx = null
    const key = this.models.shownKey()
    this.craft.setModelKey(key)
    const model = this.models.shownDescriptor()
    if (!key || !model) return
    const at = this.craft.position(key)
    const facing = this.craftFacing(key)
    if (!at || !facing) return
    const fly = this.fly
    if (fly && fly.key === key && fly.phase !== 'waiting') {
      // The fly-in (#268): drawn at `fly.unit` in robust radius, its true size or the icon
      // floor easing out. In the near pass it is centred at robust radius 1, the pass's unit.
      const upp = this.unitsPerPx(at.distanceTo(this.camera.position))
      this.modelPx = fly.unit / upp
      if (this.models.group.parent === this.nearPass.scene) {
        this.models.place(ORIGIN, 1, facing, 1)
      } else {
        this.models.place(at, upp, facing, this.modelPx)
      }
      return
    }
    // Icon-sized at any zoom (#260), like the Voyagers' icons; never the Sun's twin.
    this.modelPx = CRAFT_MODEL_PX
    this.models.place(
      at,
      this.unitsPerPx(at.distanceTo(this.camera.position)),
      facing,
      this.modelPx,
    )
  }

  /** Load, swap or drop the chosen satellite's model to match the choice (#194). */
  private syncSatModel(): void {
    const key = this.chosen !== null && isSatKey(this.chosen) ? this.chosen : null
    const model =
      key === null
        ? undefined
        : this.satModelCache.resolve(key, this.sats.fieldRef(), () =>
            sceneModel(modelForKey(key, (k) => this.sats.info(k))),
          )
    if (key === null || !model) {
      this.satModels.show(null, null)
      return
    }
    this.satModels.showDescriptor(key, key, model)
  }

  /**
   * Once the chosen satellite's marker is placed and floored: decide whether its model is
   * drawn and how big, and stop drawing the marker mesh when it is (the marker stays the
   * label's anchor and the floor of the model's size).
   */
  private sizeSatModel(): void {
    this.syncSatModel()
    const marker = this.sats.marker
    const earth = this.bodies.get('Earth')
    const drawn = earth !== undefined && marker.visible && this.satModels.shownKey() !== null
    this.satModels.group.visible = drawn
    this.sats.setMarkerDrawn(!drawn)
    this.satModelPx = null
    this.satEarthPx = null
    if (!drawn) {
      // Nothing to carry over: the next model's first frame starts with the Sun off screen.
      this.sunVisible = false
      return
    }
    const sun = this.bodies.get('Sun')
    const sunPx = sun ? this.drawnPx(sun) : Number.NaN
    this.sunVisible = sun !== undefined && this.sunInView(sun, sunPx)
    this.satEarthPx =
      this.occluderRadius / this.unitsPerPx(earth.position.distanceTo(this.camera.position))
    this.satModelPx = satModelPx({
      earthPx: this.satEarthPx,
      markerPx: this.drawnPx(marker),
      sunPx,
      sunVisible: this.sunVisible,
    })
  }

  /** Whether the Sun is on screen, with a margin that stops it flickering at an edge (#194). */
  private sunInView(sun: Object3D, sunPx: number): boolean {
    this.scratch.copy(sun.position).project(this.camera)
    return sunOnScreen({
      x: this.scratch.x,
      y: this.scratch.y,
      z: this.scratch.z,
      sunPx,
      width: this.width,
      height: this.height,
      wasOn: this.sunVisible,
    })
  }

  /**
   * The chosen satellite's model at its drawn position, Earth-facing ('earth' attitude is
   * nadir) or Sun-facing as its descriptor says (#194).
   */
  private placeSatModel(): void {
    const model = this.satModels.shownDescriptor()
    const earth = this.bodies.get('Earth')
    if (!model || !earth || this.satModelPx === null) return
    const at = this.sats.marker.position
    const sun = this.bodies.get('Sun')?.position ?? earth.position
    this.satModels.place(
      at,
      this.unitsPerPx(at.distanceTo(this.camera.position)),
      satFacing(model.attitude, at, earth.position, sun),
      this.satModelPx,
    )
  }

  /** Scene direction a craft model's axis points along (its attitude), or null. */
  private craftFacing(key: SceneKey): Vector3 | null {
    const naif = this.craft.naifIdOf(key)
    const model = naif ? craftModelFor(naif) : undefined
    const helio = this.craft.helioOf(key)
    if (!model || !helio) return null
    const jd = Number.isNaN(this.lastJd) ? jdFromDate(new Date(this.clock.simTime())) : this.lastJd
    const earth = this.earthTrack
      ? earthState(this.earthTrack, jd).position
      : heliocentric('Earth', jd)
    const d = attitudeDirection(model.attitude, helio, earth)
    // Ecliptic (x, y, z) to scene (x, z, -y), as place3d and the linear mode both map.
    return new Vector3(d.x, d.z, -d.y)
  }

  /**
   * Moons go around their planet as drawn this frame (after its minimum size), so they
   * always clear it; then they get their own px floor.
   */
  private placeMoons(): void {
    this.moons.place(
      this.lastJd,
      (planet) => {
        const mesh = this.bodies.get(planet)
        if (!mesh) return null
        const depth = mesh.position.distanceTo(this.camera.position)
        const radius = mesh.scale.x
        return {
          position: mesh.position,
          radius,
          radiusPx: radius / this.unitsPerPx(depth),
          inView: this.projectOne(mesh).visible,
        }
      },
      this.focusBody,
      // In the fly-in, moons go to their true places and sizes (#268).
      this.fly && this.blend() > 0
        ? {
            unitsPerAu: LINEAR_K,
            unitsPerKm: LINEAR_K / AU_KM,
            radiusKm: moonRadiusKm,
            share: this.blend(),
          }
        : undefined,
    )
    const fly = this.fly && this.fly.trueness > 0 ? this.fly : null
    for (const m of this.moons.visible()) {
      const depth = m.mesh.position.distanceTo(this.camera.position)
      m.mesh.scale.setScalar(
        fly
          ? clampRadius(
              m.mesh.scale.x,
              this.unitsPerPx(depth),
              TRUE_FLOOR_PX + (MOON_MIN_PX - TRUE_FLOOR_PX) * fly.decor,
              fly.trueness < 1 ? PX_CEILING.moon : undefined,
            )
          : clampRadius(m.mesh.scale.x, this.unitsPerPx(depth), MOON_MIN_PX, PX_CEILING.moon),
      )
    }
  }

  /** Scene radius of a distance from the Sun, under the current mode. */
  private readonly sceneRadius = (au: number) => this.toScene({ x: au, y: 0, z: 0 }).length()

  private sampleOrbits(jd: number): void {
    for (const planet of PLANETS) {
      const years = periodYears(planet)
      const points: number[] = []
      for (let i = 0; i <= ORBIT_SAMPLES; i += 1) {
        const t = jd + (i / ORBIT_SAMPLES) * years * DAYS_PER_YEAR
        const v = this.toScene(heliocentric(planet, t))
        points.push(v.x, v.y, v.z)
      }
      const neon = this.neonOrbits.get(planet)
      if (neon) {
        neon.path.setPoints(points)
        continue
      }
      const line = this.orbits.get(planet)
      if (!line) continue
      // Rewritten in place when the size matches: the fly-in's ease resamples every frame (#268).
      const attr = line.geometry.getAttribute('position') as BufferAttribute | undefined
      if (attr && attr.array.length === points.length) {
        attr.copyArray(points)
        attr.needsUpdate = true
        line.geometry.computeBoundingSphere()
        continue
      }
      line.geometry.dispose()
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
      line.geometry = geometry
    }
    this.orbitJd = jd
    // Hidden while the fly-in eases (easeHidden): rebuilt at either end, not every frame.
    const e = this.blend()
    if (e > 0 && e < 1) return
    // The heliopause marker (#93): a ring in the ecliptic where Voyager 1 crossed. Dashed,
    // because it is approximate: the real boundary is neither a sphere nor fixed.
    const r = this.sceneRadius(HELIOPAUSE_V1_AU)
    const ring: number[] = []
    for (let i = 0; i <= HELIOPAUSE_SAMPLES; i += 1) {
      const a = (i / HELIOPAUSE_SAMPLES) * Math.PI * 2
      ring.push(r * Math.cos(a), 0, r * Math.sin(a))
    }
    this.heliopause.geometry.dispose()
    const ringGeometry = new BufferGeometry()
    ringGeometry.setAttribute('position', new Float32BufferAttribute(ring, 3))
    this.heliopause.geometry = ringGeometry
    this.heliopause.computeLineDistances()
    this.orbitJd = jd
  }

  /**
   * Where the heliopause ring's label goes: its leftmost point in view (the label runs
   * right, into the stage; from the rightmost it ran off the edge), or null.
   */
  private heliopauseAnchor(): Pick<ProjectedBody, 'x' | 'y'> | null {
    const r = this.sceneRadius(HELIOPAUSE_V1_AU)
    let best: { x: number; y: number } | null = null
    for (let i = 0; i < HELIOPAUSE_SAMPLES; i += 1) {
      const a = (i / HELIOPAUSE_SAMPLES) * Math.PI * 2
      this.scratch.set(r * Math.cos(a), 0, r * Math.sin(a)).project(this.camera)
      if (this.scratch.z > 1 || Math.abs(this.scratch.x) > 0.8 || Math.abs(this.scratch.y) > 0.8) {
        continue
      }
      const x = ((this.scratch.x + 1) / 2) * this.width
      const y = ((1 - this.scratch.y) / 2) * this.height
      if (!best || x < best.x) best = { x, y }
    }
    return best
  }

  private placeBodies(jd: number): void {
    for (const [name, mesh] of this.bodies) {
      // Earth from the same Horizons answer as the craft where it covers the date, so a
      // craft at L1 sits where it should relative to Earth (#93); Kepler elsewhere.
      const pos =
        name === 'Sun'
          ? { x: 0, y: 0, z: 0 }
          : name === 'Earth' && this.earthTrack
            ? earthState(this.earthTrack, jd).position
            : heliocentric(name, jd)
      mesh.position.copy(this.toScene(pos))
      mesh.scale.setScalar(this.radiusOf(name))
    }
    this.skins.orient(jd)
    this.craft.place(jd)
    // The comets first: a looked-up object whose twin they draw hides its own copy (#99).
    // Those layers rebuild their lines when this key changes: the scale, and each rebuild the
    // fly-in's ease asks for (#268: back at the visitor's mode, they were left at true scale).
    const key = `${this.placeMode()}#${String(this.lineEpoch)}`
    this.small.place(jd, (p) => this.toScene(p), key)
    this.lookup.place(jd, (p) => this.toScene(p), key, this.lookupTwin(jd) !== null)
  }

  /**
   * A looked-up object (#145) that another layer draws at `jd`: its key there, else null.
   * The comet data (#99: 1I, 2I, 3I or a bright comet looked up by name) matches it by
   * SPK-ID; the close approaches (#216: 2026 VQ11) by designation. The object is then
   * drawn once, by the other layer, and the lookup key follows it. The approaches are
   * placed after this runs, so they are asked whether they will draw it (drawsAt).
   */
  private lookupTwin(jd: number): SceneKey | null {
    const key = this.lookup.key()
    const comet = key === null ? null : lookupTwinKey(key)
    if (comet !== null && this.small.drawn(comet)) return comet
    const approach = this.lookup.approachKey()
    return approach !== null && this.near.asteroids.drawsAt(approach, jd) ? approach : null
  }

  /** Where a looked-up object is drawn: its own marker, or its twin's (lookupTwin). */
  private lookupPosition(name: SceneKey): Vector3 | null {
    const own = this.lookup.position(name)
    if (own || !this.lookup.has(name)) return own
    const twin = this.lookupTwin(this.lastJd)
    if (twin === null) return null
    return this.small.position(twin) ?? this.near.asteroids.position(twin)
  }

  /**
   * The close approach the chosen key means (#216): a looked-up object that is also an
   * approach chooses that approach, so its pass and label show as the approach's do.
   */
  private chosenApproach(): SceneKey | null {
    const key = this.chosen
    if (key === null || !this.lookup.has(key)) return key
    return this.lookup.approachKey() ?? key
  }

  /** Where a body or craft is drawn now, scene space. */
  bodyPosition(name: SceneKey): Vector3 {
    return this.drawnPosition(name) ?? new Vector3()
  }

  /** Where it is drawn now, or null when it is not drawn (hidden, or outside its data). */
  private drawnPosition(name: SceneKey): Vector3 | null {
    if (isBody(name)) return this.bodies.get(name)?.position.clone() ?? null
    const near = this.nearPosition(name)
    if (near) return near
    const looked = this.lookupPosition(name)
    if (looked) return looked
    if (this.small.has(name)) return this.small.position(name)
    if (this.moons.has(name)) {
      const parent = this.moons.parentOf(name)
      return this.moons.position(name) ?? (parent ? this.drawnPosition(parent) : null)
    }
    return this.craft.position(name)
  }

  /** A close approach or the L1 marker as drawn now (#92), or null. */
  private nearPosition(name: SceneKey): Vector3 | null {
    if (name === L1_KEY) return this.near.l1.visible ? this.near.l1.position.clone() : null
    return this.near.asteroids.position(name)
  }

  /** This fortnight's close approaches from /api/orrery-neo (#92). */
  setApproaches(list: readonly OrreryApproach[]): void {
    this.near.asteroids.setApproaches(list)
    this.near.asteroids.setSelected(this.chosenApproach())
    this.updateBodies(true)
    this.markDirty()
  }

  /** The close-approach filters (#92): window, hazardous only, risk-listed only. */
  setNeoFilter(filter: NeoFilter): void {
    this.near.asteroids.setFilter(filter)
    this.updateBodies(true)
    this.markDirty()
  }

  /** An object looked up at JPL to draw (#145), or null to remove it. */
  setLookup(data: LookupData | null): void {
    const followed = this.focusBody !== null && this.lookup.has(this.focusBody)
    this.lookup.set(data)
    // The camera was on the object that is gone: drop the focus rather than keep it on
    // a removed key (#186). The camera stays where it is.
    if (followed && this.focusBody !== null && !this.lookup.has(this.focusBody)) {
      this.focusBody = null
      this.beginLanding(null)
      this.models.show(null, null)
      delete this.canvas.dataset['orreryFocus']
    }
    // Its designation arrives with JPL's answer, after it may have been chosen (#216).
    this.near.asteroids.setSelected(this.chosenApproach())
    this.updateBodies(true)
    this.markDirty()
  }

  /** Comets and the interstellar objects (/api/orrery-smallbodies) and the dwarf planets (/api/orrery-dwarfs), #99. */
  setSmallBodies(entries: readonly OrreryEntry[]): void {
    const followed = this.focusBody !== null && this.small.has(this.focusBody)
    this.small.set(entries)
    this.afterSmallChange(followed)
  }

  /** The "Comets & interstellar" switches and the "Dwarf planets" switch (#99). */
  setSmallBodyGroups(groups: SmallBodyGroups): void {
    const followed = this.focusBody !== null && this.small.has(this.focusBody)
    this.small.setGroups(groups)
    this.afterSmallChange(followed)
  }

  /**
   * The camera was on a comet or interstellar object whose group is now off, or which is
   * gone from the data: drop the focus rather than keep a key that draws nothing (#186).
   * The camera stays where it is.
   */
  private afterSmallChange(followed: boolean): void {
    const focus = this.focusBody
    if (followed && focus !== null && !this.small.groupOn(focus)) {
      this.focusBody = null
      this.beginLanding(null)
      delete this.canvas.dataset['orreryFocus']
    }
    this.updateBodies(true)
    this.markDirty()
  }

  /** The Space weather switch (#92): the Sun–Earth line and the L1 marker. */
  setSunEarthLine(on: boolean): void {
    this.near.setSunLineVisible(on)
    this.updateBodies(true)
    this.markDirty()
  }

  /** The moons to draw (#107): the payload's planet-centred ones and Earth's Moon. */
  setMoons(bodies: readonly MoonBody[]): void {
    this.moons.setMoons(bodies)
    this.markDirty()
  }

  /** The orrery's craft, Earth and Moon from /api/orrery-bodies (#93). */
  setTracks(tracks: readonly OrreryTrack[]): void {
    this.earthTrack = tracks.find((t) => t.naifId === '399') ?? null
    this.near.setEarthTrack(this.earthTrack)
    this.craft.setTracks(tracks)
    this.updateBodies(true)
    // Craft that arrive after the first frame still get a Heliosphere frame that holds them.
    if (this.preset === 'heliosphere') this.refitPreset()
    this.markDirty()
  }

  setCraftFilter(filter: CraftFilter): void {
    this.craft.setFilter(filter)
    this.updateBodies(true)
    if (this.preset === 'heliosphere') this.refitPreset()
    this.markDirty()
  }

  /** Craft DSN is talking to now, by NAIF id (the "Only those talking to Earth now" filter). */
  setDsnIds(ids: ReadonlySet<string>): void {
    this.craft.setDsnIds(ids)
    this.updateBodies(true)
    this.markDirty()
  }

  /** Draw a craft's whole-mission path (spec Part 14), or none. */
  setTrajectory(key: SceneKey | null): void {
    this.craft.setTrajectory(key && this.craft.has(key) ? key : null)
    // A chosen satellite gets a marker and a label (#98).
    this.sats.setSelected(key)
    this.chosen = key
    this.sunVisible = false
    // A chosen close approach draws its sampled pass (#92), and so does a looked-up
    // object that is one (#216).
    this.near.asteroids.setSelected(this.chosenApproach())
    this.updateBodies(true)
    this.markDirty()
  }

  attach(el: HTMLElement): void {
    if (this.disposed) return
    el.append(this.canvas)
    this.attached = true
    this.listenForDrift(true)
    // Back on the page: the idle count (and the step clock) start over.
    this.drift.restart(performance.now())
    this.sunStart.request()
    // A display change or browser zoom changes the pixel ratio without resizing the stage (#200).
    this.stopPixelWatch()
    this.stopPixelWatch = watchPixelRatio(window, () => {
      this.resize(this.width, this.height)
    })
    this.markDirty()
  }

  /**
   * The drift's listeners, only when the drift is on (a classic page adds none): any key, press,
   * touch or wheel anywhere on the page holds it (a press or touch over a label never reaches the
   * canvas), and a page coming back into view wakes the loop the drift let go of.
   */
  private listenForDrift(on: boolean): void {
    if (!this.drift.enabled) return
    const act = on ? 'addEventListener' : 'removeEventListener'
    for (const type of ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const) {
      window[act](type, this.holdDrift, { capture: true, passive: true })
    }
    // The pointer over a label holds it while it is there (the label must not slide away).
    window[act]('pointerover', this.onPointerOver, { capture: true, passive: true })
    window[act]('pointerout', this.onPointerOut, { capture: true, passive: true })
    document[act]('visibilitychange', this.onVisible)
  }

  private readonly holdDrift = () => {
    this.drift.hold(performance.now())
  }

  /** Whether the pointer is over a label: the last thing it entered says so. */
  private overLabel = false

  private setOverLabel(on: boolean): void {
    if (on === this.overLabel) return
    this.overLabel = on
    this.drift.setHover(on)
    // The loop let go of the drift while it was held: wake it.
    if (!on) this.markDirty()
  }

  // A label removed from under the pointer gets no `pointerout`, so entering anything else
  // counts as leaving it too (#399).
  private readonly onPointerOver = (e: Event) => {
    this.setOverLabel(isOnLabel(e.target))
  }

  private readonly onPointerOut = (e: Event) => {
    if (isOnLabel(e.target)) this.setOverLabel(false)
  }

  private readonly onVisible = () => {
    if (document.visibilityState !== 'visible') return
    // No lurch for the time spent hidden, and a loop the drift let go of starts again.
    this.drift.restart(performance.now())
    this.markDirty()
  }

  /**
   * The visitor turned "reduce motion" on or off while the page was open: the renderer is
   * shared across visits, so it cannot wait for a rebuild. On, the drift stops at the next frame,
   * damping goes, and a flight in progress is cut to its end (#279).
   */
  /** `data-orrery-drift`: on only while the drift was asked for and reduced motion is off. */
  private reportDriftOption(): void {
    const on = this.drift.enabled && !this.drift.reducedMotion
    this.canvas.dataset['orreryDrift'] = on ? 'on' : 'off'
  }

  /**
   * The visitor's pause for the preview's looping motion (#294, WCAG 2.2.2): the home and arrival
   * drift and the news pulse. It holds until they resume (no arrival, idle stop or input frees it),
   * and goes through the frame loop like every other change: the loop drops the motion at the next
   * frame, and a resume wakes it. `data-orrery-motion-paused` says which.
   */
  setMotionPaused(on: boolean): void {
    if (on === this.motionPaused) return
    this.motionPaused = on
    this.drift.setPaused(on, performance.now())
    // Only the preview (drift on) has the control: the classic canvas carries no new attribute.
    if (this.drift.enabled) this.canvas.dataset['orreryMotionPaused'] = String(on)
    this.markDirty()
  }

  setReducedMotion(on: boolean): void {
    if (on === this.reducedMotion) return
    this.reducedMotion = on
    // An inset ease in progress is a motion: reduced motion cuts it (#394).
    if (on) {
      this.insetEase.cut()
      this.applyInset()
    }
    this.drift.setReducedMotion(on)
    this.controls.enableDamping = !on
    this.reportDriftOption()
    const f = this.flight
    if (on && f) {
      this.camera.position.copy(f.toPos)
      this.controls.target.copy(f.toTarget)
      this.flight = null
      this.land()
      this.drift.arrive(performance.now())
    }
    this.markDirty()
  }

  detach(): void {
    this.listenForDrift(false)
    this.attached = false
    this.stopPixelWatch()
    this.stopPixelWatch = () => undefined
    cancelAnimationFrame(this.frameId)
    this.frameId = 0
    this.clearTick()
    this.sunStart.cancel()
    this.sunImage.stop()
    this.canvas.dataset['orreryAnimating'] = 'false'
    this.canvas.remove()
  }

  resize(width: number, height: number): void {
    if (width < 1 || height < 1) return
    const ratio = cappedPixelRatio(window)
    const changed =
      width !== this.width || height !== this.height || ratio !== this.renderer.getPixelRatio()
    this.width = width
    this.height = height
    // The satellite layer reads the ratio from the renderer each frame (placeSats).
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(width, height, false)
    this.neon?.setSize(width, height)
    this.camera.aspect = width / height
    // A window that changed size is not the panel opening: the offset follows it at once (#394).
    // Only when the size or ratio really changed: a call that changes nothing (the pixel-ratio
    // watch, the page's effect re-running) must not cut an ease the panel is in the middle of.
    if (changed) {
      this.insetEase.cut()
      this.resizedSinceFrame = true
    }
    this.applyInset()
    // A preset is framed for an aspect; refit it while the user hasn't moved the camera.
    if (this.preset && this.presetPristine) this.refitPresetNow(this.preset)
    // A stop is fitted to the stage that is left: a window that shrank or turned changes it (#301).
    this.refitStop()
    this.markDirty()
  }

  /**
   * Keep the focus centred in the part of the stage the inspector leaves free, by
   * shifting the projection window rather than the camera (#91).
   */
  setViewInset(right: number, bottom: number, top = 0): void {
    const next = { right: Math.max(0, right), bottom: Math.max(0, bottom), top: Math.max(0, top) }
    const changed =
      next.right !== this.inset.right ||
      next.bottom !== this.inset.bottom ||
      next.top !== this.inset.top
    this.inset = next
    // The inset in force, for the e2e check that the view inset follows the inspector (#203).
    this.canvas.dataset['orreryInset'] =
      `${String(next.right)},${String(next.bottom)},${String(next.top)}`
    // The projection offset eases to it, over the panel's own slide-in; reduced motion cuts (#394).
    // The framing readers (freeShare, presetReserves, stopDistance, focusRoom) keep `this.inset`: they plan the
    // camera for where the view will end up, not for a frame part way.
    this.insetEase.retarget(next, performance.now(), this.reducedMotion || this.resizedSinceFrame)
    this.applyInset()
    // The picture moved by the sheet: a preset is fitted for where it now sits.
    if (changed) this.refitPreset()
    if (changed) this.refitStop()
    // The inspector opens after a looked-up object, a close approach, L1 or an L1/L2 craft
    // is focused: refit it to the room left (#133), keeping its side unless that fails. Not while it is hidden (past its samples): bodyPosition would
    // answer the Sun's origin and the camera would swing there; it holds instead, as
    // followFocus does (#186).
    const focus = this.focusBody
    if (changed && this.focusFramed && focus && this.drawnPosition(focus) !== null) {
      if (this.lookup.has(focus) || this.small.has(focus)) {
        this.focusLookup(focus, this.reducedMotion, false)
      } else if (this.mode !== 'proportional' && this.isNearEarthFocus(focus)) {
        this.focusNear(focus, this.reducedMotion, undefined, true)
      }
    }
    this.markDirty()
  }

  /** Sets the projection window from the inset being drawn, which trails `inset` while it eases. */
  private applyInset(): void {
    const { right, bottom, top } = this.insetEase.value
    if (right === 0 && bottom === top) this.camera.clearViewOffset()
    else
      this.camera.setViewOffset(
        this.width,
        this.height,
        right / 2,
        (bottom - top) / 2,
        this.width,
        this.height,
      )
    this.camera.updateProjectionMatrix()
  }

  setOnFrame(cb: ((items: readonly ProjectedBody[]) => void) | null): void {
    this.onFrame = cb
    this.markDirty()
  }

  setScaleMode(mode: ScaleMode): void {
    if (mode === this.mode) return
    // From the visitor's own view, not the fly-in's: what follows moves from there (#268).
    this.endFly(true)
    // Keep the same framing: refit the current preset in the new mode.
    this.mode = mode
    this.canvas.dataset['orreryScale'] = mode
    this.orbitJd = Number.NaN
    this.craft.rebuildTrajectory()
    this.updateBodies(true)
    // The Earth presets also set focusBody (Earth), so the preset wins; focusOn clears it (#187).
    if (this.preset) this.applyPreset(this.preset, true, KEEP_LANDING)
    else if (this.focusBody) this.focusOn(this.focusBody, true)
    else this.applyPreset(DEFAULT_PRESET, true)
  }

  setVisibility(v: Visibility): void {
    this.visibility = v
    this.bodyGroup.visible = v.planets
    this.orbitGroup.visible = v.orbits
    this.moons.setOrbitsVisible(v.planets)
    // Out-of-plane stalks are orbit furniture: the same switch (#93).
    this.craft.setStalksVisible(v.orbits)
    this.markDirty()
  }

  /**
   * Frame a region around the Sun so its edge orbit nearly fills the stage (framing.ts).
   * Heliosphere also holds every deep-space craft drawn, in 3D and above the time bar
   * (#93: Voyager 2, 90 au south of the ecliptic, fell below a ring-only frame).
   */
  applyPreset(
    preset: FocusPreset,
    instant = this.reducedMotion,
    landing: SceneKey | null | typeof KEEP_LANDING = null,
  ): void {
    // A preset that is not a pick (home, a lesson) is not a landing: the mark goes (#349).
    // A refit (a resize, a scale change) is not a new pick: it leaves the mark alone, so
    // observers of it see no remove and add.
    if (landing !== KEEP_LANDING) this.beginLanding(landing)
    // Back at the visitor's own view first, so the preset's flight starts there: from the
    // fly-in's spot a few metres off the craft it swung up to 160 degrees (owner, 2026-11-20).
    this.endFly(true)
    // A frame is not a stop: the arrival distance of the stop before it must not refit the camera
    // out of this frame when the panel changes size (the Moon after Earth, #301).
    this.stop = null
    if (preset === 'earth' || preset === 'orbit') {
      this.applyEarthPreset(preset, instant)
      return
    }
    this.preset = preset
    this.presetPristine = true
    this.focusBody = null
    this.models.show(null, null)
    this.canvas.dataset['orreryFocus'] = preset
    this.fitJd = this.lastJd
    const view = this.sunPresetView(preset)
    this.flyTo(view.position, view.target, instant, true)
  }

  /** A Sun-centred preset's framing for the craft and stage as they are now. */
  private sunPresetView(preset: Exclude<FocusPreset, 'earth' | 'orbit'>) {
    const points =
      preset === 'heliosphere'
        ? this.craft
            .visible()
            .filter((c) => c.group === 'deep-space')
            .map((c) => c.mesh.position.clone())
        : []
    return frameView(preset, this.width / Math.max(1, this.height), this.sceneRadius, {
      points,
      ...this.presetReserves(),
    })
  }

  /** A Sun-centred preset's camera as plain numbers: the opening's start and end views (#280). */
  viewFor(preset: 'outer' | 'heliosphere'): {
    position: [number, number, number]
    target: [number, number, number]
  } {
    const { position: p, target: t } = this.sunPresetView(preset)
    return { position: [p.x, p.y, p.z], target: [t.x, t.y, t.z] }
  }

  /**
   * Hand the clock and the camera to the opening sweep (#280). The camera is nowhere in
   * particular until `openingPose` places it, so no preset, focus or flight is in force.
   */
  startOpening(driver: OpeningDriver): void {
    this.endFly(true)
    this.flight = null
    this.focusBody = null
    this.beginLanding(null)
    this.preset = null
    this.canvas.dataset['orreryFocus'] = ''
    this.models.show(null, null)
    this.opening = driver
    this.clock = { simTime: driver.simTime, motion: this.liveClock.motion }
    this.markDirty()
  }

  openingPose(position: readonly number[], target: readonly number[]): void {
    this.camera.position.set(position[0] ?? 0, position[1] ?? 0, position[2] ?? 0)
    this.controls.target.set(target[0] ?? 0, target[1] ?? 0, target[2] ?? 0)
    this.reportTrails()
  }

  /** `data-orrery-trails`: the opening's trails and how many points they draw (e2e). */
  private reportTrails(): void {
    const stats = this.craft.trailStats()
    if (this.canvas.dataset['orreryTrails'] !== stats) this.canvas.dataset['orreryTrails'] = stats
  }

  /** Craft whose paths draw out as trails while the sweep runs (A1 only), or none. */
  setOpeningTrails(keys: readonly string[]): void {
    this.craft.setTrails(keys)
    this.reportTrails()
    this.markDirty()
  }

  /**
   * The sweep is over (it finished, or was skipped): the clock is the page's again, the trails
   * go, and the camera takes the home view as an arrival, which frees the drift.
   */
  endOpening(driver: OpeningDriver): void {
    if (this.opening !== driver) return
    this.opening = null
    this.clock = this.liveClock
    this.craft.setTrails([])
    this.reportTrails()
    if (!this.disposed) {
      // The bodies are still where the sweep date put them: place them at now before the home
      // view is framed round the craft (the heliosphere frame holds the deep-space craft).
      this.updateBodies(true)
      this.applyPreset(DEFAULT_PRESET, true)
      this.drift.arrive(performance.now())
    }
    this.markDirty()
  }

  /**
   * Earth–Moon/L1 (#92): aimed at Earth from beside the Sun–Earth line, close enough that
   * the Earth frame is open, holding L2. Earth orbit (#98): the same, closer, holding the
   * geostationary ring with the satellites as points. Both follow Earth as the clock runs.
   */
  private applyEarthPreset(preset: 'earth' | 'orbit', instant: boolean): void {
    // (Also reached from `focusOn` for a satellite pick, which does not go through applyPreset.)
    this.stop = null
    this.preset = preset
    this.presetPristine = true
    this.focusBody = 'Earth'
    this.following = true
    this.models.show(null, null)
    this.canvas.dataset['orreryFocus'] = preset
    this.updateBodies(true)
    const view = this.earthView(preset)
    this.flyTo(view.position, view.target, instant, true)
  }

  /** The Earth–Moon/L1 framing (#92), also the distance for focusing Earth; or Earth orbit. */
  private earthView(preset: 'earth' | 'orbit' = 'earth') {
    const km = preset === 'orbit' ? GEO_KM : L1_DISTANCE_KM
    const extent =
      this.mode === 'proportional'
        ? (km / AU_KM) * LINEAR_K * 1.1
        : EARTH_FRAME_UNIT * (preset === 'orbit' ? ORBIT_PRESET_RADII : EARTH_PRESET_RADII)
    return earthPresetView(
      this.bodyPosition('Earth'),
      this.bodyPosition('Sun'),
      this.width / Math.max(1, this.height),
      extent,
      (2 * this.reserveBottomPx) / Math.max(1, this.height),
      // Inside the open frame, whatever the time bar covers (#243); the proportional mode
      // has no Earth frame to stay inside.
      this.mode === 'proportional'
        ? Infinity
        : EARTH_FRAME_UNIT * EARTH_FRAME_OPEN_CAMERA.open * NEAR_OPEN_MARGIN,
    )
  }

  /** The stage's bottom strip the time bar covers, px: framing keeps craft above it. */
  setFrameReserve(bottomPx: number): void {
    if (Math.abs(bottomPx - this.reserveBottomPx) < 1) return
    this.reserveBottomPx = Math.max(0, bottomPx)
    this.refitPreset()
  }

  /**
   * The strips of the stage presets must keep craft out of, as shares of NDC height. The
   * time bar covers the bottom; a phone's sheet covers more of it and a guide bar covers
   * the top (#159). Those overlays also shift the picture to centre it in what they leave
   * (applyInset), so the shift is counted here: 0.12 is FILL's own margin.
   */
  private presetReserves(): { bottomReserveNdc: number; topReserveNdc: number } {
    const h = Math.max(1, this.height)
    const { bottom, top } = this.inset
    if (bottom === 0 && top === 0) {
      return { bottomReserveNdc: (2 * this.reserveBottomPx) / h, topReserveNdc: 0 }
    }
    const margin = 1 - 0.88
    const shift = (bottom - top) / h
    const blocked = Math.max(this.reserveBottomPx, bottom)
    return {
      bottomReserveNdc: Math.max(0, (2 * blocked) / h - shift - margin),
      topReserveNdc: Math.max(0, shift + (2 * top) / h - margin),
    }
  }

  /** Refit the current preset while the user hasn't moved the camera. */
  private refitPreset(): void {
    if (!this.preset || !this.presetPristine) return
    // The drift's angle survives the refit: otherwise a resize, or the heliosphere's refit as
    // craft move, would snap the picture back mid-drift (#279).
    this.refitting = true
    try {
      // A refit is not a new pick: it keeps the landing it is part of (#349).
      this.refitPresetNow(this.preset)
    } finally {
      this.refitting = false
    }
  }

  /**
   * A ship's flight is under way (the preview's, #336). A refit that comes then re-aims it from
   * where the camera is, to the framing for the stage as it now is, instead of cutting to the end
   * (flyTo keeps the plan going). At rest, and in the classic site's 0.9 s blends, a refit is a cut
   * as ever.
   */
  private shipFlightRuns(): boolean {
    return !this.reducedMotion && this.flight?.plan != null
  }

  /** The re-aim that was held back (the last one asked for) once its gap has passed (#336). */
  private flushReaim(): void {
    const preset = this.reaimPending
    if (preset === null) return
    // The visitor took the camera, or another view was chosen, in the meantime: nothing to refit.
    if (this.preset !== preset || !this.presetPristine) {
      this.reaimPending = null
      return
    }
    if (performance.now() - this.reaimAt < REAIM_GAP_MS) {
      this.markDirty()
      return
    }
    this.refitPresetNow(preset)
  }

  /** A preset refit while a ship flight runs: `flyTo` re-aims it (or keeps it, if its end holds). */
  private refitPresetNow(preset: FocusPreset): void {
    const reaim = this.shipFlightRuns()
    if (reaim) {
      // Each re-aim restarts the flight's ease from rest, so a stage that changes size over several
      // frames must not re-aim on each: one per REAIM_GAP_MS, the last one asked for wins (#336).
      const now = performance.now()
      if (now - this.reaimAt < REAIM_GAP_MS) {
        this.reaimPending = preset
        this.markDirty()
        return
      }
      this.reaimAt = now
    }
    this.reaimPending = null
    this.reaiming = reaim
    try {
      this.applyPreset(preset, !reaim, KEEP_LANDING)
    } finally {
      this.reaiming = false
    }
  }

  /**
   * Fly to a body or craft and keep following it as it moves. `landing` is the key the landed mark
   * names when the flight is in (#349): the pick, which for a moon is not the planet it frames.
   */
  focusOn(name: SceneKey, instant = this.reducedMotion, landing: SceneKey = name): void {
    // The fly-in's own craft stays as it is; anything else ends the fly-in (#268).
    if (this.fly) {
      if (this.fly.key === name) return
      this.endFly(true)
    }
    // A satellite (#98): the camera stays where the points are pickable (a tap chose it
    // there); otherwise (search) the Earth orbit view. Its marker shows which one.
    this.beginLanding(landing)
    if (isSatKey(name)) {
      if (!this.sats.pickable()) this.applyEarthPreset('orbit', instant)
      // Where the points are pickable the camera stays: nowhere to fly, so it has landed.
      else this.land()
      return
    }
    this.updateBodies(true)
    // The preview arrives at some objects by a frame, not a flight to the object (#286): the Moon
    // is seen in the Earth-Moon frame, the deep-space craft in the heliosphere. It comes before
    // the check below because the Moon is a moon, not a craft, and has no position of its own to
    // fly to. The preset ends any fly-in and models (as `applyPreset` does), and the pick stays
    // the page's selection.
    const frame = arrivalPlan(this.arrivals.get(name))
    if (frame.kind === 'frame') {
      this.applyPreset(frame.preset, instant, landing)
      return
    }
    // Near Earth, aim where the object sits once the flight is in, with the frame open.
    const nearEarth = this.isNearEarthFocus(name)
    if (nearEarth && this.mode !== 'proportional') this.placeEarthFrame(true)
    // A craft or close approach with no data at this date is hidden: nowhere to fly to.
    if (
      !isBody(name) &&
      !this.craft.position(name) &&
      !this.nearPosition(name) &&
      !this.lookupPosition(name) &&
      !this.small.position(name)
    ) {
      // Nowhere to fly to: the pick has landed where the camera is.
      this.land()
      return
    }
    this.focusBody = name
    this.following = true
    this.preset = null
    this.canvas.dataset['orreryFocus'] = name
    // A focused craft draws as its 3D model (#115); anything else drops the model.
    const craftNaif = isBody(name) ? null : this.craft.naifIdOf(name)
    this.models.show(craftNaif ? name : null, craftNaif)
    if (this.lookup.has(name) || this.small.has(name)) {
      this.focusLookup(name, instant)
      return
    }
    // A craft with a model is seen three-quarter on, so its shape reads (#115).
    const facing = craftNaif ? this.craftFacing(name) : null
    if (nearEarth && this.mode !== 'proportional') {
      const v = facing ? threeQuarterView(facing) : null
      this.focusNear(name, instant, v ? new Vector3(v.x, v.y, v.z) : undefined)
      return
    }
    const target = this.bodyPosition(name)
    const r = this.radiusOf(name)
    // A craft is a marker, not a body: stand back far enough that it stays a few px and
    // its trajectory reads around it (#93), instead of filling the view.
    // Earth is seen from the Earth–Moon/L1 distance, where the Earth frame is open (#92):
    // its Moon and the L1 craft show apart from it.
    const arrival = arrivalPlan(this.arrivals.get(name))
    const distance =
      isBody(name) && arrival.kind === 'px'
        ? this.stopDistance(name, arrival.px, arrival.halo)
        : name === 'Earth'
          ? this.earthView().position.distanceTo(target)
          : isBody(name)
            ? Math.max(r * FOCUS_RADII, FOCUS_MIN_DISTANCE)
            : CRAFT_FOCUS_DISTANCE[this.mode]
    // A stop arrived at by px keeps what stands in front of it from covering it (#347).
    this.stop =
      isBody(name) && arrival.kind === 'px'
        ? { name, distance, px: arrival.px, halo: arrival.halo, fits: this.flightStyle === 'ship' }
        : null

    // The ship flies straight in (#279): it arrives on the line in from where the camera is,
    // not on the sunlit side or three-quarter on, which swing it round the target (owner,
    // 2026-11-20). A cut and the classic flight keep those framings. A stop in the preview is
    // the exception to "the visitor's angle": it is seen from STOP_ELEVATION_DEG above the orbit
    // plane, keeping the compass side (#348, ADR 0038 addendum 2026-11-30), cut or flight.
    const ship = this.flightStyle === 'ship' && !instant
    const lift = this.flightStyle === 'ship' && this.stop !== null
    let dir = this.camera.position
      .clone()
      .sub(ship ? target : this.controls.target)
      .normalize()
    if (dir.lengthSq() === 0) dir.set(0, 0.5, 1).normalize()
    const sunPosition = this.bodyPosition('Sun')
    if (lift) {
      // A stop: lifted once, then turned by as little as it takes to face the sunlit hemisphere
      // with the Sun's corona off the planet, judged on the lifted line (the Sun's own stop has
      // neither to keep). The visitor's side is kept when it already does: no swing. The old
      // sunlit fallback picked a side at its own height, which a lift after it could undo.
      const clear = this.sunClearance(distance)
      const isSun = name === 'Sun'
      dir = liftedClearDirection(
        dir,
        STOP_ELEVATION_DEG,
        (d) => isSun || sunClearOfTarget(target, sunPosition, d, clear),
        isSun ? undefined : sunPosition.clone().sub(target).normalize(),
      )
    } else if (facing && !ship) {
      const v = threeQuarterView(facing)
      dir.set(v.x, v.y, v.z)
    } else if (isBody(name) && name !== 'Sun') {
      // A planet is approached from its sunlit side (#116); the Sun keeps the view.
      // The camera stays outside the Sun's drawn corona: near Mercury, the sunward view
      // otherwise sat inside the Sun and its live image filled the stage.
      const clear = this.sunClearance(distance)
      // The ship keeps its line in unless the Sun's corona would sit on the planet there.
      if (!ship || !sunClearOfTarget(target, sunPosition, dir, clear)) {
        dir = sunlitFocusDirection(target, sunPosition, dir, clear)
      }
    }
    this.flyTo(target.clone().add(dir.multiplyScalar(distance)), target, instant, true)
  }

  /**
   * The camera distance at which a stop looks `px` big, fitted to the stage the panels leave in
   * the ship style (#301, `stopFitPx`): the preview's Expand widens the panel over most of the
   * stage. The classic page never arrives by px, so it is unchanged.
   */
  private stopDistance(name: BodyName, px: number, halo?: Halo): number {
    const fitted =
      this.flightStyle === 'ship'
        ? stopFitPx(
            px,
            { width: this.width, height: this.height },
            this.inset,
            this.reserveBottomPx,
            halo && { halo, heightPx: this.height, fovDeg: FOV },
          )
        : px
    return arrivalDistance(this.arrivalRadius(name), fitted, this.height, FOV)
  }

  /**
   * The panel's width changed (Expand or Collapse) under a stop the camera has landed at: bring the
   * camera in or out along its own line so the body is whole in the stage that is left (#301). A
   * cut under reduced motion, otherwise one eased blend (the refit path every inspector opening
   * uses). It never starts a landing: the mark and the panel stay as they are (#349). Not while a
   * flight or the fly-in runs, nor after the visitor has moved the camera themselves. A change
   * that comes while a flight runs (a Collapse inside the Expand's blend, an Expand during an
   * arrival) is not lost: the stop remembers the distance it last asked for (`stop.distance`),
   * and the frame loop calls this again when the flight lands. A window resize calls it too.
   */
  private refitStop(): void {
    const stop = this.stop
    if (!stop?.fits || this.focusBody !== stop.name || !this.following) return
    if (this.flight || this.fly) return
    const target = this.controls.target
    const offset = this.camera.position.clone().sub(target)
    const now = offset.length()
    const want = this.stopDistance(stop.name, stop.px, stop.halo)
    if (!(now > 0) || Math.abs(want - stop.distance) / stop.distance < STOP_REFIT_TOLERANCE) return
    stop.distance = want
    this.flyTo(
      target.clone().add(offset.multiplyScalar(want / now)),
      target.clone(),
      this.reducedMotion,
    )
  }

  /** What a camera `distance` from a body must keep clear: the Sun's drawn corona (#116). */
  private sunClearance(distance: number): { distance: number; sunClearance: number } {
    const sun = this.bodies.get('Sun')
    const sunClearance =
      (sun?.scale.x ?? this.radiusOf('Sun')) *
      (SUVI_FRAME.crop / SUVI_FRAME.discRadius) *
      SUN_CLEARANCE_MARGIN
    return { distance, sunClearance }
  }

  /**
   * A looked-up object (#145), comet or interstellar object (#99) is seen with the Sun,
   * and Earth when within a few au, apart on screen in the part of the stage the
   * inspector and time bar leave free: alone, a far visitor like 3I/ATLAS at 13 au read
   * as nowhere.
   */
  private focusLookup(name: SceneKey, instant: boolean, ship = true): void {
    const others = [this.bodyPosition('Sun')]
    const helio = this.small.has(name) ? this.small.helio(name) : this.lookup.helioNow()
    if (helio) {
      const e = earthState(this.earthTrack, this.lastJd).position
      if (Math.hypot(helio.x - e.x, helio.y - e.y, helio.z - e.z) <= LOOKUP_WITH_EARTH_AU) {
        others.push(this.bodyPosition('Earth'))
      }
    }
    const aspect = this.width / Math.max(1, this.height)
    const view = lookupFocusView(this.bodyPosition(name), others, aspect, this.focusRoom())
    this.flyTo(view.position, view.target, instant, ship, !ship)
    this.focusFramed = true
  }

  /** A close approach, L1 or an L1/L2 craft: drawn in the Earth frame (#92). */
  private isNearEarthFocus(name: SceneKey): boolean {
    return (
      this.near.asteroids.has(name) ||
      name === L1_KEY ||
      this.craft.visible().some((c) => c.key === name && c.group === 'l1')
    )
  }

  /**
   * A close approach, L1 or an L1/L2 craft (#133) is seen with Earth's disc, both in the
   * part of the stage the inspector and time bar leave free, from the camera's own side
   * (a modelled craft's three-quarter view, `prefer`) where that works. At a fixed 40 frame
   * units, Earth (15.6 units from a 0.04 au pass, 12.8 from L2) fell under the inspector
   * or off the stage. It fits the frame as it will be on arrival, forced open. Without
   * `prefer` it is a refit or a fresh focus from where the camera is (or is flying to).
   */
  private focusNear(name: SceneKey, instant: boolean, prefer?: Vector3, refit = false): void {
    // A refit can come mid-flight, with the frame half open: fit where things will be.
    this.placeEarthFrame(true)
    const target = this.bodyPosition(name)
    const from = this.flight ? this.flight.toPos : this.camera.position
    const view = nearFocusView({
      target,
      earth: this.bodyPosition('Earth'),
      earthRadius: EARTH_FRAME_UNIT,
      current:
        prefer ?? from.clone().sub(this.flight ? this.flight.toTarget : this.controls.target),
      refit,
      aspect: this.width / Math.max(1, this.height),
      room: this.focusRoom(),
      minDistance: EARTH_FRAME_UNIT * NEAR_FOCUS_UNITS,
      // A little inside the fully open distance, so the frame stays open on arrival.
      maxEarthDistance: EARTH_FRAME_UNIT * EARTH_FRAME_OPEN_CAMERA.open * NEAR_OPEN_MARGIN,
    })
    this.flyTo(view.position, view.target, instant, !refit)
    this.focusFramed = true
  }

  /** The focus view was fitted for the inspector as it was: refit when it changes. */
  private focusFramed = false

  /** How far the free part of the stage reaches from a focus centred in it, NDC (#145). */
  private focusRoom(): FocusRoom {
    const w = Math.max(1, this.width)
    const h = Math.max(1, this.height)
    const { right, bottom, top } = this.inset
    // The time bar, or the phone's sheet over it, whichever reaches higher.
    const blocked = Math.max(bottom, this.reserveBottomPx)
    // applyInset centres the focus in the band between the top and bottom insets (#133:
    // the top one, a phone's guide bar, was left out, so the room above was overstated).
    const band = h - bottom - top
    const floor = 0.2
    return {
      x: Math.max(floor, (w - right) / w),
      up: Math.max(floor, band / h),
      down: Math.max(floor, (band / 2 - (blocked - bottom)) / (h / 2)),
    }
  }

  /**
   * Move the camera to a view: a cut when `instant`, else one flight. With `ship` (a pick, a
   * preset: not a refit) and the ship style it turns and flies (shipFlight.ts); otherwise it is
   * the classic 0.9 s blend, as ever.
   */
  private flyTo(
    toPos: Vector3,
    toTarget: Vector3,
    instant: boolean,
    ship = false,
    reapplyDrift = false,
  ): void {
    if (instant) {
      this.flight = null
      this.camera.position.copy(toPos)
      this.controls.target.copy(toTarget)
      // A refit keeps the drift's angle, so the picture does not jump back (shipDrift.ts).
      if (this.refitting) rotateAbout(this.camera.position, toTarget, this.drift.angle)
      else this.drift.resetAngle()
      this.syncMinDistance()
      this.controls.update()
      this.land()
      this.markDirty()
      return
    }
    // A pick starts over from no drift. A refit (the inspector opening or closing) at rest keeps
    // it: a view that does not carry the camera's side (`reapplyDrift`) is turned by the angle so
    // far, or opening the inspector mid-orbit would swing the camera back. A refit while a ship
    // plan runs re-aims that plan from where the camera is; it never swaps it for a blend.
    const planActive = this.flight?.plan != null
    // A refit that asks for the end the flight is already bound for (within a share of the
    // framing's distance) leaves it be: a refit that comes often (the heliosphere's, as the clock
    // runs) must not restart its turn each time (#336).
    if (planActive && this.reaiming && this.flight && sameEnd(this.flight, toPos, toTarget)) return
    const asShip = usesShipFlight(this.flightStyle, ship, planActive)
    if (ship || planActive) this.drift.resetAngle()
    else if (reapplyDrift) toPos = refitPose(toPos, toTarget, this.drift.angle)
    const fromPos = this.camera.position.clone()
    const fromTarget = this.controls.target.clone()
    const plan = asShip
      ? planShipFlight(
          { position: fromPos, target: fromTarget },
          { position: toPos, target: toTarget },
          this.shipKeepouts(fromTarget),
        )
      : null
    // Where the followed object is drawn now: a pick has placed it (and opened the Earth frame
    // for a near one) to aim at it, so this is the place the end was framed on (#295).
    const key = this.following ? this.focusBody : null
    const anchor = key ? this.drawnPosition(key) : null
    this.flight = {
      fromPos,
      toPos,
      fromTarget,
      toTarget,
      start: performance.now(),
      ms: plan ? shipDuration(plan) : 900,
      plan,
      follow: key && anchor ? { key, anchor } : null,
      shift: new Vector3(),
    }
    this.markDirty()
  }

  /**
   * The followed object's motion since the flight began, times `weight` (`followWeight`: 0 at the
   * start, 1 on arrival), for the frame to add to the camera and its target (#295). It reads where
   * the object was last drawn, never ahead. Not drawn now: the last shift holds, so the end does
   * not snap back to the pick's.
   */
  private followedMotion(
    f: { follow: { key: SceneKey; anchor: Vector3 } | null; shift: Vector3 },
    weight: number,
  ): Vector3 {
    const drawn = f.follow ? this.drawnPosition(f.follow.key) : null
    if (f.follow && drawn) followedShift(f.follow.anchor, drawn, weight, f.shift)
    return f.shift
  }

  /**
   * What a ship's straight way must keep out of: the Sun's drawn corona (never the Sun's own
   * view), and the body it is leaving, half its present range round (a drifted orbit can put
   * the camera behind it, and the straight way home would cross it).
   */
  private shipKeepouts(leaving: Vector3): Keepout[] {
    const out: Keepout[] = []
    const sun = this.bodies.get('Sun')
    if (sun) {
      const radius = sun.scale.x * (SUVI_FRAME.crop / SUVI_FRAME.discRadius) * SUN_CLEARANCE_MARGIN
      out.push({ center: sun.position.clone(), radius })
    }
    if (this.focusBody && this.following) {
      out.push({ center: leaving.clone(), radius: this.camera.position.distanceTo(leaving) * 0.5 })
    }
    return out
  }

  /** syncMinDistance's per-frame list in Proportional, reused (#271). */
  private readonly trueNear: { distance: number; radius: number }[] = []

  /** Near Earth the camera may come in close; elsewhere it keeps the general limit (#98). */
  private syncMinDistance(): void {
    // Proportional draws bodies at true size: the camera may come in to theirs (#271).
    if (this.placeMode() === 'proportional') {
      const target = this.controls.target
      const near = this.trueNear
      near.length = 0
      for (const [name, mesh] of this.bodies)
        near.push({
          distance: mesh.position.distanceTo(target),
          radius: modeRadius('proportional', name),
        })
      this.controls.minDistance = trueMinDistance(near)
      return
    }
    const earth = this.bodies.get('Earth')
    this.controls.minDistance = cameraMinDistance(
      earth ? earth.position.distanceTo(this.controls.target) : Number.POSITIVE_INFINITY,
    )
  }

  /** The user turned or zoomed: stop any flight, and stop refitting the preset. */
  private readonly onUserCamera = () => {
    // A drag or zoom in the fly-in's flight stops it where it is; in the way back, finishes it.
    if (this.fly && this.fly.interrupt() === 'done') this.endFly(true)
    // A drag or zoom that cancels a pick's flight lands it where the camera is (#349).
    if (this.flight) this.land()
    this.flight = null
    // Any input holds the drift until the next arrival (shipDrift.ts, #279).
    this.drift.hold(performance.now())
    this.presetPristine = false
    this.focusFramed = false
    // Their own view: Expand no longer refits it (#301).
    if (this.stop) this.stop.fits = false
    this.pan.begin(this.controls.target)
  }

  private readonly onUserCameraEnd = () => {
    this.pan.end()
  }

  /**
   * A slide lets go of the followed focus (#259): followFocus put the target back every
   * frame, so the view could never be panned. Checked on the controls' own change event,
   * which also fires inside the update() their pointer handler runs when damping is off
   * (reduced motion), before any frame.
   */
  private readonly onControlsChange = () => {
    this.pan.note(this.controls.target)
    // The fly-in holds its craft: there is no slide to let go with (pan is off) (#268).
    if (!this.focusBody || !this.following || this.fly) return
    const depth = this.camera.position.distanceTo(this.controls.target)
    if (this.pan.released(this.unitsPerPx(depth))) this.following = false
  }

  /** The visitor's slide in the current gesture (#259). */
  private readonly pan = new PanTracker()
  /** The fingers on the canvas, screen px, for a pinch's midpoint (#264). */
  private readonly touchPoints = new Map<number, { x: number; y: number }>()

  private readonly onTouchPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return
    if (e.type === 'pointermove' && !this.touchPoints.has(e.pointerId)) return
    this.touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const [a, b] = [...this.touchPoints.values()]
    if (a && b) this.pan.touches({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  }

  private readonly onTouchLift = (e: PointerEvent) => {
    // Before the controls' own pointerup, which re-starts a one-finger gesture.
    if (this.touchPoints.delete(e.pointerId) && this.touchPoints.size < 2) this.pan.untouch()
  }

  /** Nearest body or craft to a canvas point within `radius` px, or null. */
  pick(x: number, y: number, radius = 12): SceneKey | null {
    let best: SceneKey | null = null
    let bestD = radius
    for (const item of this.project()) {
      if (!item.visible || item.kind === 'ring') continue
      const d = Math.hypot(item.x - x, item.y - y)
      if (d <= bestD) {
        bestD = d
        best = item.name
      }
    }
    // A satellite wins only when it is nearer the tap than any body (#98).
    const sat = this.sats.pick(x, y, bestD, (v) => {
      this.scratch.copy(v).project(this.camera)
      if (this.scratch.z > 1) return null
      return {
        x: ((this.scratch.x + 1) / 2) * this.width,
        y: ((1 - this.scratch.y) / 2) * this.height,
      }
    })
    return sat ?? best
  }

  private projectOne(
    mesh: Object3D,
  ): Pick<ProjectedBody, 'x' | 'y' | 'visible' | 'behind' | 'behindEarth' | 'radiusPx' | 'depth'> {
    const depth = mesh.position.distanceTo(this.camera.position)
    this.scratch.copy(mesh.position).project(this.camera)
    const x = ((this.scratch.x + 1) / 2) * this.width
    const y = ((1 - this.scratch.y) / 2) * this.height
    const behind = this.scratch.z > 1
    const visible = !behind && x >= 0 && x <= this.width && y >= 0 && y <= this.height
    // A sphere's scale is its radius; a sprite's is its full width (#115).
    const radius = mesh instanceof Sprite ? mesh.scale.x / 2 : mesh.scale.x
    const radiusPx = depth > 0 ? radius / this.unitsPerPx(depth) : 0
    return { x, y, visible, behind, behindEarth: this.hiddenByEarth(mesh), radiusPx, depth }
  }

  /**
   * Whether Earth as drawn this frame hides a mesh from the camera (#219), by the test the
   * chosen satellite's ring dims with (#140, behindEarth). Labels draw over the scene, so
   * one on the far side would sit over Earth at full strength. Allocates nothing.
   */
  private hiddenByEarth(mesh: Object3D): boolean {
    const earth = this.bodies.get('Earth')
    if (!earth || mesh === earth || !this.visibility.planets) return false
    const radius = Number.isNaN(this.occluderRadius) ? earth.scale.x : this.occluderRadius
    return labelBehindEarth(mesh.position, earth.position, radius, this.camera.position)
  }

  /** Earth's radius this frame as the satellites were placed with it (earthFrameRadius). */
  private occluderRadius = Number.NaN

  private project(): ProjectedBody[] {
    const out: ProjectedBody[] = []
    if (this.visibility.planets) {
      for (const [name, mesh] of this.bodies) {
        const p = this.projectOne(mesh)
        // The live Sun draws its corona past the sphere, nearer the camera: its label and
        // the disc other labels keep off are what is drawn (#253).
        const drawn =
          name === 'Sun' && this.skins.hasSunImage && p.depth > 0
            ? sunDrawnReach(mesh.scale.x, p.depth)
            : null
        const radiusPx = drawn ? drawn.radius / this.unitsPerPx(drawn.depth) : p.radiusPx
        out.push({ name, label: name, kind: 'body', ...p, radiusPx })
      }
      for (const m of this.moons.visible()) {
        out.push({
          name: m.key,
          label: m.label,
          kind: 'moon',
          parent: m.parent,
          ...this.projectOne(m.mesh),
        })
      }
    }
    for (const c of this.craft.visible()) {
      out.push({
        name: c.key,
        label: c.label,
        kind: 'craft',
        sunAu: c.sunAu,
        group: c.group,
        naifId: c.naifId,
        ...this.projectOne(c.mesh),
      })
    }
    this.projectNear(out)
    const anchor = this.visibility.orbits ? this.heliopauseAnchor() : null
    if (anchor) {
      out.push({
        name: 'heliopause',
        label: HELIOPAUSE_LABEL,
        kind: 'ring',
        ...anchor,
        visible: true,
        behind: false,
        behindEarth: false,
        radiusPx: 0,
        depth: 0,
      })
    }
    return out
  }

  /** The selected object (setTrajectory), for the close-approach labels. */
  private chosen: SceneKey | null = null

  /**
   * Close approaches and L1 (#92). With the Earth frame mostly closed they sit on Earth's
   * dot, so their labels wait until it opens; a chosen one always shows.
   */
  private projectNear(out: ProjectedBody[]): void {
    const open = this.near.openness() >= NEAR_LABEL_OPEN
    const chosen = this.chosenApproach()
    for (const a of this.near.asteroids.visible()) {
      if (!open && a.key !== chosen) continue
      out.push({
        name: a.key,
        label: a.label,
        kind: 'asteroid',
        pha: a.pha,
        // Chosen through its looked-up twin (#216): the page ranks this label as chosen.
        chosen: a.key === chosen && chosen !== this.chosen,
        ...this.projectOne(a.mesh),
      })
    }
    if (this.near.l1.visible && (open || this.chosen === L1_KEY)) {
      out.push({ name: L1_KEY, label: L1_KEY, kind: 'marker', ...this.projectOne(this.near.l1) })
    }
    const looked = this.lookup.labelled()
    if (looked) {
      out.push({
        name: looked.key,
        label: looked.label,
        kind: 'lookup',
        ...this.projectOne(this.lookup.marker),
      })
    }
    for (const s of this.small.visible()) {
      out.push({
        name: s.key,
        label: s.label,
        kind: 'smallbody',
        group: s.group,
        ...this.projectOne(s.mesh),
      })
    }
    const sat = this.sats.selectedLabel()
    if (sat) {
      out.push({
        name: sat.key,
        label: sat.label,
        kind: 'satellite',
        ...this.projectOne(this.sats.marker),
      })
    }
    // A ringed re-entry object carries a label too (#154), unless it is the chosen one.
    for (const r of this.sats.reentryLabels()) {
      if (satKey(r.noradId) === sat?.key) continue
      out.push({
        name: reentryKey(r.noradId),
        label: r.name,
        kind: 'reentry',
        ...this.projectOne(r.ring),
      })
    }
  }

  private readonly markDirty = () => {
    this.dirty = true
    this.schedule()
  }

  /** The clock changed (a scrub, a rate, play or pause): draw the new moment. */
  invalidate(): void {
    this.markDirty()
  }

  /**
   * The only place a frame is requested, so there is never more than one pending (#91).
   * Before this, frame() requested its successor directly while controls.update()'s
   * 'change' event had already scheduled one: each camera move doubled the loop, and
   * a soak of 30 preset/drag cycles left 12,361 loops running.
   */
  private schedule(): void {
    if (!this.attached || this.disposed || this.frameId !== 0) return
    this.clearTick()
    this.frameId = requestAnimationFrame(this.frame)
  }

  /** A 1x clock moves nothing visibly between frames: wake once a second instead of looping. */
  private tickTimer: ReturnType<typeof setTimeout> | null = null

  private clearTick(): void {
    if (this.tickTimer !== null) clearTimeout(this.tickTimer)
    this.tickTimer = null
  }

  private scheduleTick(): void {
    if (!this.attached || this.disposed || this.tickTimer !== null || this.frameId !== 0) return
    this.tickTimer = setTimeout(() => {
      this.tickTimer = null
      this.markDirty()
    }, SLOW_CLOCK_REDRAW_MS)
  }

  private lastJd = Number.NaN
  /** The sim date Heliosphere was last fitted at: craft drift, so it refits when far. */
  private fitJd = Number.NaN
  private reserveBottomPx = 0

  private updateBodies(force = false): void {
    // The fly-in holds the epoch while its camera moves (#268), so a fast clock can't move
    // the bodies under its planned path.
    const jd = this.fly?.frozenJd ?? jdFromDate(new Date(this.clock.simTime()))
    const mode = this.placeMode()
    const e = this.blend()
    if (mode !== this.placedMode || e !== this.placedBlend) {
      // The fly-in moved the scale (#268): the planets' orbits and the craft's path follow it,
      // rewritten in place through the ease; the other lines are hidden through the ease and
      // rebuilt at either end.
      const rebuild = mode !== this.placedMode || e === 0 || e >= 1
      this.placedMode = mode
      this.placedBlend = e
      this.orbitJd = Number.NaN
      if (rebuild) {
        this.craft.rebuildTrajectory()
        this.lineEpoch += 1
      } else this.craft.retraceTrajectory()
      this.easeHidden.visible = e === 0 || e >= 1
      force = true
    }
    if (!force && jd === this.lastJd) return
    this.lastJd = jd
    if (!(Math.abs(jd - this.orbitJd) < ORBIT_RESAMPLE_DAYS)) this.sampleOrbits(jd)
    this.placeBodies(jd)
    this.placeEarthFrame()
    if (this.preset === 'heliosphere' && !(Math.abs(jd - this.fitJd) < HELIOSPHERE_REFIT_DAYS)) {
      this.refitPreset()
    }
  }

  /**
   * Keep the camera on the focused body as it moves: with the clock, and near Earth also
   * as the Earth frame opens or closes with the camera's distance (#92).
   */
  private followFocus(): void {
    if (!this.focusBody || !this.following || this.flight || this.fly?.scripted()) return
    const target = this.drawnPosition(this.focusBody)
    // Not drawn (hidden, or past its samples): hold the camera, not pull it to the Sun (#186).
    const shift = followShift(target, this.controls.target)
    if (!target || !shift) return
    this.camera.position.add(shift)
    this.controls.target.copy(target)
    this.pan.moved(target)
  }

  /** The ship's pose each frame of a flight (shipPoseAt writes it), kept to avoid garbage. */
  private readonly shipPose = { position: new Vector3(), target: new Vector3() }

  /** True while the frame itself runs controls.update(): its 'change' is judged by the frame (#310). */
  private updatingControls = false

  /**
   * The controls' 'change' asks for a frame, except inside the frame's own update(), where
   * float noise at a distance limit also says "changed". Input handlers call update() outside
   * the frame, so a drag, wheel or pinch still draws.
   */
  private readonly onControlsChangeDraw = () => {
    if (!this.updatingControls) this.markDirty()
  }

  /** The camera and target before controls.update(), to tell a move from float noise (#310). */
  private readonly settle = { position: new Vector3(), target: new Vector3() }

  /** Times the frame's controls.update(), so a glide lasts as long at 120 Hz as at 60 (#275). */
  private readonly dampingClock = new DampingClock(ORBIT_DAMPING_60)

  /** Where a drift would run now: round the body the camera is at, or at the solar-system view. */
  private driftContext(): DriftContext {
    if (this.focusBody && this.following) return 'arrival'
    if (!this.focusBody && this.preset && this.presetPristine) return 'home'
    return null
  }

  /**
   * One step of the slow drift (#279), or false when it is not wanted. The answer is also what
   * keeps the loop alive (`animating`), so the loop stops the moment input held it, the page
   * went hidden, a flight began, the clock left real time at home, or reduced motion is on.
   * Steps come at most every DRIFT_STEP_MS (shipDrift.ts): at 60 Hz a drifting page redraws at
   * 30 fps, the cap a fast clock has too (MIN_FRAME_MS), not at the display's rate. After
   * DRIFT_IDLE_MS with no input it stops until the next arrival.
   */
  private stepDrift(now: number): boolean {
    const context = this.drift.enabled ? this.driftContext() : null
    if (context === null) return this.drift.step(now, NO_DRIFT_WORLD).wanted
    const { wanted, rad } = this.drift.step(now, {
      hidden: document.visibilityState === 'hidden',
      flying: this.flight !== null,
      flyIn: this.fly !== null,
      context,
      realTime:
        context === 'home' && isRealTime(this.clock.motion(), this.clock.simTime(), Date.now()),
    })
    if (rad !== 0) {
      rotateAbout(this.camera.position, this.controls.target, rad)
      this.dirty = true
    }
    return wanted
  }

  /**
   * Where the focus and Earth were drawn, "x,y,radiusPx" in canvas px, for the e2e check
   * that a close approach's framing keeps both clear of the inspector and time bar (#133).
   */
  private reportFramed(projected: readonly ProjectedBody[]): void {
    const at = (name: SceneKey | null) => {
      const p = name ? projected.find((q) => q.name === name) : undefined
      return p && !p.behind
        ? `${p.x.toFixed(0)},${p.y.toFixed(0)},${p.radiusPx.toFixed(1)}`
        : 'none'
    }
    const data = this.canvas.dataset
    const focus = at(this.focusBody)
    const earth = at('Earth')
    if (data['orreryFocusPx'] !== focus) data['orreryFocusPx'] = focus
    if (data['orreryEarthPx'] !== earth) data['orreryEarthPx'] = earth
  }

  private readonly frame = (now: number) => {
    this.frameId = 0
    if (!this.attached || this.disposed) return
    // The opening sweep (#280) sets the sim time and the camera for each frame it runs.
    const opening = this.opening
    if (opening) {
      if (opening.frame()) this.dirty = true
      else this.endOpening(opening)
    }
    this.flushReaim()
    // The panel's inset eases in (#394): each step moves the projection window and is drawn. The
    // step that lands on the target answers true too, so the settled view is drawn; the frame after
    // it finds nothing moving and the loop stops.
    this.resizedSinceFrame = false
    const insetMoving = this.insetEase.step(now)
    if (insetMoving) {
      this.applyInset()
      this.dirty = true
    }
    const clock = this.clock.motion()
    const moving = clock.playing && clock.rate > 1
    const flying = this.flight !== null
    if (flying && this.flight) {
      const f = this.flight
      if (f.plan) {
        // The ship: turn, then fly straight (or fly, then turn): one animator, two legs. It carries
        // the followed object's motion, all of it by arrival, so the follow goes on from there.
        const elapsed = now - f.start
        const done = shipPoseAt(f.plan, elapsed, this.shipPose)
        const shift = this.followedMotion(f, done ? 1 : followWeight(elapsed, f.ms))
        this.camera.position.copy(this.shipPose.position).add(shift)
        this.controls.target.copy(this.shipPose.target).add(shift)
        if (done) {
          this.flight = null
          this.land()
          // Arrived: the drift may run again, from here (input since the last arrival held it).
          this.drift.arrive(now)
          // A panel change that came while it flew was held back (#301): catch up.
          this.refitStop()
        }
      } else {
        const t = Math.min(1, (now - f.start) / f.ms)
        const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
        const shift = this.followedMotion(f, k)
        this.camera.position.lerpVectors(f.fromPos, f.toPos, k).add(shift)
        this.controls.target.lerpVectors(f.fromTarget, f.toTarget, k).add(shift)
        if (t >= 1) {
          this.flight = null
          this.land()
          // Any arrival frees the drift (a classic blend too); a refit blend keeps the angle.
          this.drift.arrive(now, true)
          this.refitStop()
        }
      }
    }
    this.stepFly(now)
    // The slow drift (#279): a step of the camera round its target, only while it is wanted.
    this.drifting = this.stepDrift(now)
    // The fly-in sets its own camera limits (flyInDriver.ts).
    if (!this.fly) this.syncMinDistance()
    // update() says "changed" for float noise when the camera sits on a distance limit: only a
    // real move keeps the loop going (cameraSettle.ts, #310).
    this.settle.position.copy(this.camera.position)
    this.settle.target.copy(this.controls.target)
    // Its 'change' event would also ask for a frame (markDirty): not for noise, so the frame's own
    // call is judged here and only a real move is drawn.
    this.updatingControls = true
    this.controls.dampingFactor = this.dampingClock.factorAt(now)
    let changed: boolean
    try {
      changed = this.controls.update()
    } finally {
      // A throw must not leave input unable to ask for a frame.
      this.updatingControls = false
    }
    const damping =
      changed &&
      cameraMoved(
        this.settle.position,
        this.camera.position,
        this.settle.target,
        this.controls.target,
      )
    if (damping) this.dirty = true
    // The fly-in's timeline (or its wait for the model) moves things every frame.
    const flyMoving = this.fly !== null && this.fly.phase !== 'arrived'
    if (
      this.dirty ||
      moving ||
      flying ||
      damping ||
      flyMoving ||
      this.lineEasing ||
      this.fadeEasing ||
      this.layerWants
    ) {
      if (
        now - this.lastDraw >= MIN_FRAME_MS ||
        this.dirty ||
        flying ||
        flyMoving ||
        this.lineEasing ||
        this.fadeEasing
      ) {
        this.updateBodies()
        const fly = this.fly
        if (fly) {
          if (!fly.placeCamera()) {
            // The craft has no place now (past its data): the fly-in ends where it is.
            this.endFly(false)
          } else {
            if (fly.scripted()) this.pan.moved(this.controls.target)
            // Arrived, the follow moves the camera with the craft: before the fade and the
            // floors are judged from it (a fast clock moves it far in one frame).
            else this.followFocus()
            this.stars.position.copy(this.camera.position)
            fly.measure((d) => this.unitsPerPx(d), CRAFT_MODEL_PX)
            this.applyDecor(fly.decor)
          }
        }
        this.applyMinPixelSize()
        this.followFocus()
        this.runSceneLayer(now)
        this.drawScene()
        this.lastDraw = now
        this.dirty = false
        this.draws += 1
        this.reportStats()
        const projected = this.project()
        // Which bodies are in view, for e2e checks of what each preset frames.
        this.canvas.dataset['orreryOnscreen'] = projected
          .filter((p) => p.visible)
          .map((p) => p.name)
          .join(',')
        this.reportFramed(projected)
        // In the fly-in the labels go with the rest of the furniture (#268); the craft's own
        // is the target bracket. Hidden labels are not on the page to tab to or tap.
        const flyKey = this.fly?.key
        // A ship's flight hides them too, until it arrives (#279).
        const labels =
          this.visibility.labels && this.decorShown > DECOR_HIDDEN && !this.flight?.plan
            ? flyKey
              ? projected.filter((p) => p.name !== flyKey)
              : projected
            : []
        if (this.onFrame) this.onFrame(labels)
        this.emitFly()
      }
    }
    // Loop only while something moves on screen. When it settles, stop; a 1x clock
    // then wakes the renderer once a second, and nothing else runs.
    // The drift is the one thing that keeps it running at rest, and only while stepDrift
    // finds it wanted (not held, hidden, reduced, flying or off): `drifting` is that answer.
    const animating =
      moving ||
      flying ||
      damping ||
      this.dirty ||
      flyMoving ||
      this.lineEasing ||
      this.fadeEasing ||
      this.drifting ||
      this.layerWants ||
      insetMoving ||
      this.opening !== null
    this.canvas.dataset['orreryAnimating'] = String(animating)
    const drifting = String(this.drifting)
    if (this.canvas.dataset['orreryDrifting'] !== drifting) {
      this.canvas.dataset['orreryDrifting'] = drifting
    }
    if (animating) this.schedule()
    else if (clock.playing) this.scheduleTick()
  }

  /** Draws so far; with renderer.info, mirrored on the canvas for the soak test (#91). */
  private draws = 0

  private reportStats(): void {
    const { memory, programs, render } = this.renderer.info
    const d = this.canvas.dataset
    d['orreryDraws'] = String(this.draws)
    // The craft the camera is at its closest to, for the zoom-to-enter e2e (#261).
    d['orreryClosest'] = this.closestCraft() ?? ''
    // The fly-in (#268): its phase, how far it has eased to true scale, and the decoration.
    d['orreryFly'] = this.fly?.phase ?? ''
    d['orreryFlyTrue'] = this.fly ? this.fly.trueness.toFixed(2) : ''
    d['orreryFlyDecor'] = this.decorShown.toFixed(2)
    // The camera's range to its target, km, and the model's robust radius at true size, m.
    const fly = this.fly
    d['orreryFlyKm'] = fly
      ? ((this.camera.position.distanceTo(this.controls.target) / LINEAR_K) * AU_KM).toFixed(3)
      : ''
    d['orreryFlyModelM'] =
      fly && fly.robustUnits > 0 ? ((fly.robustUnits / LINEAR_K) * AU_KM * 1000).toFixed(4) : ''
    d['orreryGeometries'] = String(memory.geometries)
    d['orreryTextures'] = String(memory.textures)
    d['orreryPrograms'] = String(programs?.length ?? 0)
    d['orreryCalls'] = String(render.calls)
    // Craft drawn now, and the selected craft's path split (#93), for the e2e checks.
    d['orreryCraft'] = String(this.craft.visible().length)
    // Each planet's drawn radius, px, and the moons drawn now, by name (#107 e2e checks).
    d['orrerySizes'] = [...this.bodies]
      .map(([name, mesh]) => {
        const depth = mesh.position.distanceTo(this.camera.position)
        return `${name}:${(mesh.scale.x / this.unitsPerPx(depth)).toFixed(1)}`
      })
      .join(',')
    d['orreryMoonOrbits'] = String(this.visibility.orbits ? this.moons.drawnOrbits() : 0)
    d['orreryMoons'] = this.moons
      .visible()
      .map((m) => m.label)
      .join(',')
    const path = this.craft.trajectoryCounts()
    d['orreryTrajectory'] = path ? `${String(path.past)},${String(path.future)}` : ''
    // The focused craft's 3D model: loading:, model:, simplified: or failed:<naif> (#115).
    d['orreryModel'] = this.models.state()
    // The chosen satellite's model: loading:, model:, simplified: or failed:sat:<norad> (#194).
    d['orrerySatModel'] = this.satModels.state()
    // Earth's neighbourhood (#92): how open the frame is, approaches drawn, the chosen
    // one's path points, and whether L1 is drawn.
    d['orreryEarthFrame'] = this.near.openness().toFixed(2)
    d['orreryAsteroids'] = String(this.near.asteroids.visible().length)
    d['orreryAsteroidPath'] = String(this.near.asteroids.pathPoints())
    d['orreryL1'] = String(this.near.l1.visible)
    // The looked-up object (#145): its key while drawn, and its orbit line's points.
    d['orreryLookup'] = this.lookup.labelled()?.key ?? ''
    d['orreryLookupPath'] = String(this.lookup.pathPoints())
    // Its pass near Earth through the open Earth frame (#151).
    d['orreryLookupNearPath'] = String(this.lookup.nearPathPoints())
    // Comets and interstellar objects (#99): markers drawn, lines drawn, and their keys.
    const small = this.small.counts()
    d['orrerySmallBodies'] = String(small.drawn)
    d['orrerySmallBodyPaths'] = String(small.paths)
    d['orrerySmallBodyKeys'] = this.small
      .visible()
      .map((s) => s.key)
      .join(',')
    // Satellites (#98): how they show, objects loaded, drawn and hidden past their epoch
    // window, the groups loaded, and the last worker pass (the phone target is ≤ 300 ms).
    const sats = this.sats.snapshot()
    d['orrerySatMode'] = this.sats.mode()
    d['orrerySatDistance'] = this.sats.distance().toFixed(1)
    // The camera's true distance from Earth's centre, km, in Proportional (#271).
    const earthMesh = this.bodies.get('Earth')
    d['orreryCameraEarthKm'] =
      earthMesh && this.placeMode() === 'proportional'
        ? ((earthMesh.position.distanceTo(this.camera.position) / LINEAR_K) * AU_KM).toFixed(0)
        : ''
    // The camera's offset from its target, then the target, scene units: the offset on its
    // own keeps its precision when the camera is metres from a craft au from the Sun.
    const ct = this.controls.target
    const off = this.camera.position.clone().sub(ct)
    d['orreryCamera'] = [off.x, off.y, off.z, ct.x, ct.y, ct.z]
      .map((v) => v.toPrecision(6))
      .join(',')
    d['orrerySatTotal'] = String(sats.total)
    d['orrerySatDrawn'] = String(sats.drawn)
    d['orrerySatHidden'] = String(sats.outOfWindow)
    d['orrerySatReentries'] = String(this.sats.flagRings().length)
    d['orrerySatGroups'] = Object.entries(sats.groups)
      .filter(([, g]) => g.status === 'loaded')
      .map(([id]) => id)
      .join(',')
    d['satPropagateMs'] = sats.passMs === null ? '' : sats.passMs.toFixed(1)
    d['satEngine'] = sats.engine ?? ''
  }

  private readonly handleContextLost = (e: Event) => {
    e.preventDefault()
    this.onContextLost()
  }

  private earthHook: EarthHook | null = null
  /** The preview's arrival settings, by scene key (see `setArrival`). Empty on the classic page. */
  private readonly arrivals = new Map<SceneKey, Arrival>()

  /**
   * Preview seam (#283, ADR 0040): a layer that draws on the orrery's own Earth. The hook runs
   * on every drawn frame, before the draw, so it never requests one itself (`schedule()` stays
   * the only place, #91). Pass null to remove it.
   */
  setEarthHook(hook: EarthHook | null): void {
    this.earthHook = hook
    this.markDirty()
  }

  /**
   * Preview seam (#296, ADR 0040): draw the night side (city lights and the terminator) of every
   * skin whose imagery has a night map (today Earth). The classic page never calls it, so it
   * fetches no night map and its Earth is as it was; the preview turns it off when it goes.
   */
  setSkinNight(on: boolean): void {
    this.skins.setNightSides(on)
    if (!on) delete this.canvas.dataset['orreryNight']
    this.markDirty()
  }

  /**
   * Preview seam (#283, #285, #286): how a pick of this key arrives, in place of the classic
   * framing. A number is the body's radius on screen, px (Earth at the Earth frame's own unit, any
   * other body at `r` times the distance that gives it); a preset name is that frame, with the
   * camera placed by `applyPreset`. Null or a non-positive number removes it. The classic page
   * sets none, and the preview clears them when it goes.
   */
  setArrival(name: SceneKey, arrival: Arrival | null): void {
    if (arrival === null || (typeof arrival === 'number' && !(arrival > 0))) {
      this.arrivals.delete(name)
    } else {
      this.arrivals.set(name, arrival)
    }
  }

  private sceneLayer: SceneLayer | null = null
  /** The layer is animating (it said so on the last frame): the loop keeps going for it. */
  private layerWants = false

  /**
   * Preview seam (#287, ADR 0040): one layer that draws its own objects in the scene (the Today
   * hub's news pulse and Deep Space Network lines). It is added to the scene here and removed when
   * cleared; `frame` runs on every drawn frame, so it never requests one (`schedule()` stays the
   * only place, #91). Pass null to remove it. The classic page sets none, and the preview clears it
   * when it goes.
   */
  setSceneLayer(layer: SceneLayer | null): void {
    if (this.sceneLayer) this.scene.remove(this.sceneLayer.object)
    this.sceneLayer = layer
    this.layerWants = false
    if (layer) this.scene.add(layer.object)
    else {
      delete this.canvas.dataset['orreryNews']
      delete this.canvas.dataset['orreryDsn']
    }
    this.markDirty()
  }

  private runSceneLayer(now: number): void {
    const layer = this.sceneLayer
    if (!layer) return
    this.layerWants = layer.frame({
      now,
      camera: this.camera,
      position: (key) => this.drawnPosition(key),
      unitsPerPx: (depth) => this.unitsPerPx(depth),
      radiusPx: (key) => {
        const mesh = isBody(key) ? this.bodies.get(key) : undefined
        return mesh ? this.drawnPx(mesh) : 0
      },
      live:
        this.opening === null && isRealTime(this.clock.motion(), this.clock.simTime(), Date.now()),
      animate: !this.reducedMotion && !this.motionPaused && document.visibilityState !== 'hidden',
      // Paused by the visitor (#294): a layer freezes what it shows instead of looping.
      still: this.motionPaused && !this.reducedMotion && document.visibilityState !== 'hidden',
      report: (name, value) => {
        // `news` is `data-orrery-news`; the dataset name is camel case.
        const key = `orrery${name.charAt(0).toUpperCase()}${name.slice(1)}`
        if (this.canvas.dataset[key] !== value) this.canvas.dataset[key] = value
      },
    })
  }

  /** Removes every arrival setting: the classic framings are back. */
  clearArrivals(): void {
    this.arrivals.clear()
  }

  /** Whether a pick of this key arrives by a preview setting (the page keeps a moon's own key). */
  hasArrival(name: SceneKey): boolean {
    return this.arrivals.has(name)
  }

  private runEarthHook(): void {
    const earth = this.bodies.get('Earth')
    if (!this.earthHook || !earth) return
    this.earthHook({
      skin: this.skins.earthSkin(),
      camera: this.camera,
      pixelScale:
        ((this.height * this.renderer.getPixelRatio()) /
          (2 * Math.tan(((FOV / 2) * Math.PI) / 180))) *
        earth.scale.x,
      width: this.width,
      height: this.height,
    })
  }

  dispose(): void {
    this.earthHook = null
    this.sceneLayer = null
    this.layerWants = false
    this.disposed = true
    this.listenForDrift(false)
    this.stopPixelWatch()
    cancelAnimationFrame(this.frameId)
    this.clearTick()
    this.controls.dispose()
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost)
    for (const type of ['pointerdown', 'pointermove'] as const) {
      this.canvas.removeEventListener(type, this.onTouchPointer, { capture: true })
    }
    for (const type of ['pointerup', 'pointercancel'] as const) {
      this.canvas.removeEventListener(type, this.onTouchLift, { capture: true })
    }
    for (const mesh of this.bodies.values()) {
      mesh.geometry.dispose()
      ;(mesh.material as MeshBasicMaterial).dispose()
    }
    for (const line of this.orbits.values()) {
      line.geometry.dispose()
      ;(line.material as LineBasicMaterial).dispose()
    }
    for (const { path } of this.neonOrbits.values()) path.dispose()
    this.craft.dispose()
    this.near.dispose()
    this.lookup.dispose()
    this.small.dispose()
    this.sats.dispose()
    this.models.dispose()
    this.nearPass.dispose()
    disposeStars(this.stars)
    this.satModels.dispose()
    this.moons.dispose()
    this.sunImage.stop()
    this.skins.dispose()
    this.heliopause.geometry.dispose()
    this.heliopause.material.dispose()
    this.renderer.dispose()
    this.canvas.remove()
  }
}

const BODY_NAMES = new Set<string>(['Sun', ...PLANETS])
const ORIGIN = new Vector3()

/** A flight is already bound for this end, to within a share (`STOP_REFIT_TOLERANCE`) of its distance. */
function sameEnd(
  flight: { toPos: Vector3; toTarget: Vector3 },
  toPos: Vector3,
  toTarget: Vector3,
): boolean {
  const reach = flight.toPos.distanceTo(flight.toTarget)
  const tolerance = reach * STOP_REFIT_TOLERANCE
  return (
    flight.toPos.distanceTo(toPos) <= tolerance && flight.toTarget.distanceTo(toTarget) <= tolerance
  )
}

/** A body's (or a craft marker's) radius in scene units in a mode, before any px floor. */
function modeRadius(mode: ScaleMode, name: SceneKey): number {
  if (!isBody(name)) return CRAFT_RADIUS[mode]
  if (mode === 'exaggerated') return EXAGGERATED_RADIUS[name]
  if (mode === 'log') return EXAGGERATED_RADIUS[name] * LOG_SIZE_FACTOR
  return (TRUE_RADIUS_KM[name] / AU_KM) * LINEAR_K
}

/** A planet or the Sun (drawn from the elements), as opposed to a craft key. */
function isBody(name: SceneKey): name is BodyName {
  return BODY_NAMES.has(name)
}

/** Orbital period from Kepler's third law, years, using Table 1's semi-major axis. */
function periodYears(planet: PlanetName): number {
  const a = ELEMENTS[planet].a[0]
  return Math.sqrt(a * a * a)
}
