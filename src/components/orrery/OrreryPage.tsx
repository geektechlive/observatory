import {
  type CSSProperties,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { useDsn } from '@/hooks/useDsn'
import { useNow } from '@/hooks/useNow'
import { useOrreryBodies } from '@/hooks/useOrreryBodies'
import { useReducedMotion } from '@/hooks/useReducedMotion'
import { useDiscos, useSatcatEntry } from '@/hooks/useSatelliteFacts'
import { useSpaceTrack } from '@/hooks/useSpaceTrack'
import { fetchOrrerySatsBody } from '@/lib/api/orrerySats'
import { dsnContactsById } from '@/lib/dsn'
import { loadSatWorker } from '@/lib/orbit/bulk/loadSatWorker'
import {
  heliocentric,
  HELIOPAUSE_LABEL,
  jdFromDate,
  type PlanetName,
  PLANETS,
  rangeRateKmS,
} from '@/lib/orrery'
import { dwarfNotice, type OrreryEntryGroup } from '@/lib/orrery/dwarfView'
import { forwardWheel } from '@/lib/orrery/forwardWheel'
import { handPinchToCanvas } from '@/lib/orrery/labelPinch'
import { isLookupKey } from '@/lib/orrery/lookupTrack'
import { modelForKey, sceneModel } from '@/lib/orrery/modelDescriptor'
import { moonBodies } from '@/lib/orrery/moonState'
import { reentryBrief, reentryElementRows } from '@/lib/orrery/reentryElements'
import { isSatKey, reentryKey, satKey } from '@/lib/orrery/satView'
import { PinchGate, swallowWheelUntilQuiet, wheelPx, ZoomGate } from '@/lib/orrery/zoomGate'
import { reentriesWithin } from '@/lib/spaceTrackText'
import { voiceFor, type VoiceInput } from '@/lib/voice'
import type { OrreryMoon, OrreryTrack } from '@/schemas/orreryBodies'
import { simTimeAt, useOrreryClock } from '@/store/orreryClock'
import { useOrreryView } from '@/store/orreryView'

import { CanvasClick, escDeselects } from './canvasClick'
import { buildCatalog, L1_KEY, noDataNotice } from './catalog'
import { ControlRail } from './ControlRail'
import { type CraftFilter, DEFAULT_CRAFT_FILTER } from './craftFilter'
import { DEFAULT_PRESET } from './defaultView'
import type { DestinationSlot, SatPanelInputs } from './destinationSlot'
import { DetailLoading } from './DetailLoading'
import { DETAIL_VIEW_ID } from './detailViewId'
import { flyInOptions, orreryJdNow } from './flyIn'
import { FlyInOverlay, type FlyInOverlayHandle } from './FlyInOverlay'
import { focusTarget } from './focusTarget'
import { GuideChip } from './GuideChip'
import { Inspector } from './Inspector'
import {
  asteroidLabelKeys,
  bodyLabelReach,
  farBeyondFocus,
  LABEL_CHAR_PX,
  labelOrder,
  type LabelPlacement,
  labelRankKey,
  layoutStage,
  panelInset,
  rimPoint,
  SMALL_STAGE_PX,
} from './labelLayout'
import { type FocusResolver, stepFocus } from './linkFocus'
import { useLookupStore } from './lookupStore'
import { NeoControls } from './NeoControls'
import styles from './orrery.module.css'
import { LazySatBrowser, SatControls } from './SatControls'
import {
  ALL_SAT_TOGGLES_ON,
  DEFAULT_SAT_TOGGLES,
  enabledSatGroups,
  satHiddenNotice,
  satStatusText,
  type SatToggles,
  toggleForFieldGroup,
  withToggleOn,
} from './satToggles'
import { SearchBox } from './SearchBox'
import { SmallBodyControls } from './SmallBodyControls'
import type { DetailStats } from './three/DetailScene'
import type { LineStyle } from './three/neonLines'
import type {
  FocusPreset,
  OrreryRenderer,
  ProjectedBody,
  SatViewState,
  SceneKey,
  SunImageState,
  Visibility,
} from './three/OrreryRenderer'
import type { FlightStyle } from './three/shipFlight'
import { TimeBar } from './TimeBar'
import { useDetailViewModule } from './useDetailViewModule'
import { useGuide } from './useGuide'
import { useLookupTrack } from './useLookupTrack'
import { useNearEarth } from './useNearEarth'
import { useOrreryLink } from './useOrreryLink'
import { useSimTime } from './useSimTime'
import { useSmallBodies } from './useSmallBodies'

/** Clear space kept under a phone's guide bar for the labels of what the lesson shows. */
const GUIDE_BAR_GAP_PX = 28

/** What labels keep off: marked furniture, and the preview's panels, found by their own marks. */
const PANELS = '[data-today-hub], aside[data-destination]'
const LABEL_OBSTACLES = `[data-label-obstacle], ${PANELS}`

/** The guide drawer (#159) loads on first open, never with the page. */
const OrreryGuide = lazy(() =>
  import('./guide/OrreryGuide').then((m) => ({ default: m.OrreryGuide })),
)

/**
 * One renderer for the page's lifetime (the GlobeHost pattern, #46): leaving the tab
 * detaches its canvas, coming back re-attaches it. Rebuilding a WebGL context per visit
 * would churn GPU memory. `lost` is WebGL that never started (no retry). A context lost
 * later (phones drop it in the background, #238) disposes that renderer; a new one starts
 * on "Restart the 3D view" or the next visit, at most MAX_CONTEXT_RESTARTS times within
 * LOSS_WINDOW_MS of each other, so a failing GPU cannot loop while a long session that
 * backgrounds the tab now and then keeps recovering.
 */
let shared: Promise<OrreryRenderer> | null = null
let lost = false
let contextLosses = 0
let lastLossAt = Number.NEGATIVE_INFINITY
const MAX_CONTEXT_RESTARTS = 2
const LOSS_WINDOW_MS = 10 * 60_000

/** The renderer reads the clock each frame through this, rather than importing the store. */
const CLOCK_READER = {
  simTime: () => simTimeAt(useOrreryClock.getState(), Date.now()),
  motion: () => {
    const { playing, rate } = useOrreryClock.getState()
    return { playing, rate }
  },
}

/** The satellites' data (#98): the stored CelesTrak groups and the shared SGP4 worker. */
const SAT_SOURCE = { fetchGroup: fetchOrrerySatsBody, worker: loadSatWorker }

/**
 * The live page's context-loss handler. The renderer outlives the page and was given only
 * the first mount's callback, so a loss after a tab round trip reached a dead page (#190):
 * each mount overwrites this, and the renderer calls through `contextLost`.
 */
let pageOnLost: (() => void) | null = null

function contextLost() {
  // Dispose the dead renderer: its loop, tick and GPU objects go, and its canvas with it.
  const dying = shared
  shared = null
  const now = Date.now()
  contextLosses = now - lastLossAt > LOSS_WINDOW_MS ? 1 : contextLosses + 1
  lastLossAt = now
  void dying?.then((r) => {
    r.dispose()
  })
  pageOnLost?.()
}

/** Whether a lost context may be started again (#238). */
const canRestart = () => contextLosses <= MAX_CONTEXT_RESTARTS

/** The redesign preview's looks (#278, #279); each defaults to today's behaviour. */
interface Look {
  lineStyle?: LineStyle | undefined
  flightStyle?: FlightStyle | undefined
  drift?: boolean | undefined
}

/**
 * What the page tells the redesign's opening (#280): whether the 3D view is up, is not coming
 * (WebGL unavailable, or a context lost) and whether the craft data has arrived or failed. The
 * renderer is the one the page drew with, for the sweep to drive.
 */
export interface OrreryStage {
  mode: 'loading' | 'webgl' | 'unavailable'
  renderer: OrreryRenderer | null
  craft: 'pending' | 'ready' | 'failed'
}

interface OrreryPageProps extends Look {
  /** The redesign's destination panel and its address (#281); classic when absent. */
  destination?: DestinationSlot | undefined
  /** The opening sweep is running (#280): the page's own chrome keeps out of its way. */
  opening?: boolean | undefined
  /**
   * Hold back what the first frame does not need, while the preview home's poster is up (#333):
   * the live Sun image and the close approaches. Nothing the poster's lift waits on is held (the
   * renderer, the craft data), so it cannot stay up for them. Absent on the default site.
   */
  deferExtras?: boolean | undefined
  onStage?: ((stage: OrreryStage) => void) | undefined
}

/** The look the shared renderer was built with: its lines and flights are fixed at construction. */
let sharedLook = ''

function acquire(width: number, height: number, reducedMotion: boolean, look: Look = {}) {
  const { lineStyle, flightStyle, drift } = look
  // A page that asks for a different look than the shared renderer was built with (the preview
  // after the default site, or the reverse) gets a new one: the old one is retired, its canvas
  // and GPU objects with it (review of #279). Reduced motion is not part of the look: the page
  // sets it on the renderer when it changes (setReducedMotion).
  const lookKey = `${lineStyle ?? 'classic'}|${flightStyle ?? 'classic'}|${String(drift === true)}`
  if (shared && sharedLook !== lookKey) {
    const old = shared
    shared = null
    void old.then((r) => {
      r.detach()
      r.dispose()
    })
  }
  sharedLook = lookKey
  if (!shared) {
    shared = import('./three/OrreryRenderer').then(
      ({ OrreryRenderer }) =>
        new OrreryRenderer({
          width,
          height,
          reducedMotion,
          ...(lineStyle ? { lineStyle } : {}),
          ...(flightStyle ? { flightStyle } : {}),
          ...(drift ? { drift } : {}),
          onContextLost: contextLost,
          clock: CLOCK_READER,
          satSource: SAT_SOURCE,
        }),
    )
  }
  return shared
}

/** The view store's setters are stable: the page uses them like state setters. */
const { setSelected, setScale, setPreset, setStopPreset, openDetail, closeDetail } =
  useOrreryView.getState()
const clearSelection = () => {
  setSelected(null)
}
/** A panel that says which side it takes (the redesign's expanded drawer, #281). */
const panelSide = (el: HTMLElement | null): 'right' | undefined =>
  el?.dataset.side === 'right' ? 'right' : undefined

const PAGE_REFRESH_MS = 1000
/** How far the clock may sit from the wall clock and still read as "real time". */
const REAL_TIME_SLACK_MS = 2000
/** Re-entry predictions are judged against the wall clock, a minute at a time (#101). */
const REENTRY_REFRESH_MS = 60_000
/** Rim markers sit this far in from the stage edge, px. */
const RIM_INSET = 14
/** Below this stage width the heliopause ring keeps its line but drops its label, px. */
const RING_LABEL_MIN_WIDTH = 600
const LOADING = { state: 'loading' } as const
const NO_TRACKS: readonly OrreryTrack[] = []
const NO_MOONS: readonly OrreryMoon[] = []
const NO_GROUP_STATES: SatViewState['groups'] = {}
const NO_NAMES: Readonly<Record<string, string>> = {}
/** Each small-body group's label ink (#99): comets ice blue, visitors violet, dwarfs rose. */
const LABEL_CLASS: Record<OrreryEntryGroup, string | undefined> = {
  comets: styles.cometLabel,
  interstellar: styles.interstellarLabel,
  asteroids: styles.brightAsteroidLabel,
  dwarfs: styles.dwarfLabel,
}
const VOICE_EMPTY: VoiceInput = {
  quakes: LOADING,
  kp: LOADING,
  xray: LOADING,
  wind: LOADING,
  moon: LOADING,
  neo: LOADING,
  people: LOADING,
  launch: LOADING,
  nearest: LOADING,
}

/** The planet nearest Earth at a moment, for the voice line. */
function nearestPlanet(simMs: number) {
  const jd = jdFromDate(new Date(simMs))
  const earth = heliocentric('Earth', jd)
  let best: { name: PlanetName; au: number } | null = null
  for (const p of PLANETS) {
    if (p === 'Earth') continue
    const pos = heliocentric(p, jd)
    const au = Math.hypot(pos.x - earth.x, pos.y - earth.y, pos.z - earth.z)
    if (!best || au < best.au) best = { name: p, au }
  }
  if (!best) return null
  const name = best.name
  return {
    name,
    au: best.au,
    rateKmS: rangeRateKmS(
      (t) => heliocentric(name, t),
      (t) => heliocentric('Earth', t),
      jd,
    ),
    model: !earth.outOfRange,
  }
}

/** The craft list's status line in the controls: count and age, or why there are none. */
function craftStatusText(
  status: 'pending' | 'error' | 'success',
  count: number,
  ageSeconds: number | null,
  degraded: boolean,
): string {
  if (status === 'pending') return 'Loading spacecraft from JPL Horizons…'
  if (status === 'error') return 'Spacecraft positions are unavailable right now.'
  const age =
    ageSeconds === null
      ? ''
      : `, sampled ${String(Math.max(1, Math.round(ageSeconds / 3600)))} h ago`
  return `${String(count)} spacecraft from JPL Horizons${age}${degraded ? ' (older than usual)' : ''}.`
}

/**
 * The full-page orrery (#91, #93): the Sun and planets from JPL's approximate elements,
 * spacecraft from JPL Horizons samples, a simulation clock, search, focus presets, scale
 * modes and an inspector. Lazy-loaded, so none of this is in the first load.
 */
export function OrreryPage({
  lineStyle,
  flightStyle,
  drift,
  opening,
  deferExtras = false,
  onStage,
  destination,
}: OrreryPageProps = {}) {
  const root = useRef<HTMLDivElement>(null)
  // Renders so far, on the page root: the soak test checks camera drags cause none (#91).
  useEffect(() => {
    const el = root.current
    if (el) el.dataset['orreryRenders'] = String(Number(el.dataset['orreryRenders'] ?? 0) + 1)
  })
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const labelNodes = useRef(new Map<SceneKey, HTMLButtonElement>())
  const ringNodes = useRef(new Map<SceneKey, HTMLSpanElement>())
  const ringLabel = useRef<HTMLSpanElement>(null)
  const reducedMotion = useReducedMotion()
  const [renderer, setRenderer] = useState<OrreryRenderer | null>(null)
  const [failed, setFailed] = useState(lost)
  // A context lost after it started (#238): not `failed`, it can be started again.
  const [contextGone, setContextGone] = useState(
    () => shared === null && contextLosses > 0 && !canRestart(),
  )
  const [attempt, setAttempt] = useState(0)
  // The view's controls live in a store: they outlive the page like the renderer does (#189).
  const selected = useOrreryView((s) => s.selected)
  const scale = useOrreryView((s) => s.scale)
  const preset = useOrreryView((s) => s.preset)
  const detail = useOrreryView((s) => s.detail)
  const [visibility, setVisibility] = useState<Visibility>({
    planets: true,
    orbits: true,
    labels: true,
  })
  const [craftFilter, setCraftFilter] = useState<CraftFilter>(DEFAULT_CRAFT_FILTER)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sun, setSun] = useState<SunImageState | undefined>(undefined)
  // Satellites (#98): which kinds are switched on, and what the renderer has of them.
  const [satToggles, setSatToggles] = useState<SatToggles>(DEFAULT_SAT_TOGGLES)
  const [satState, setSatState] = useState<SatViewState | null>(null)
  // Space-Track and ESA DISCOS (#101): re-entries, the Box Score, physical facts.
  const { data: spaceTrack } = useSpaceTrack()
  const { data: discos, isPending: discosPending, failureCount: discosFailures } = useDiscos()
  const wallNow = useNow(REENTRY_REFRESH_MS).getTime()
  const reentries = useMemo(
    () => (spaceTrack?.tip ? reentriesWithin(spaceTrack.tip.reentries, wallNow, 7) : []),
    [spaceTrack, wallNow],
  )
  // The voice line and inspector change slowly: once a second is plenty, and keeps the
  // whole page from re-rendering at the time bar's 4 Hz (it has its own readout).
  const { sim } = useSimTime(PAGE_REFRESH_MS)
  // The clock sits on the real moment and keeps in step with it (the redesign's corner clock).
  const realTime = useOrreryClock(
    (c) => c.rate === 1 && c.playing && Math.abs(c.anchorSim - c.anchorWall) < REAL_TIME_SLACK_MS,
  )
  const nearest = useMemo(() => nearestPlanet(sim), [sim])
  const subject = nearest?.name ?? null

  // Craft, Earth and Moon from JPL Horizons (#93), and who DSN is talking to now.
  const bodies = useOrreryBodies()
  const tracks = bodies.data?.bodies ?? NO_TRACKS
  const craftTracks = useMemo(
    () => tracks.filter((t) => t.category === 'spacecraft' || t.category === 'space_telescope'),
    [tracks],
  )
  // Moons (#107): the payload's planet-centred ones and Earth's Moon from Moon minus Earth.
  const payloadMoons = bodies.data?.moons ?? NO_MOONS
  const moons = useMemo(() => moonBodies(payloadMoons, tracks), [payloadMoons, tracks])
  const moonParent = useMemo(() => new Map(moons.map((m) => [m.key, m.parent])), [moons])
  const dsnQuery = useDsn()
  const dsn = useMemo(() => dsnContactsById(dsnQuery.data), [dsnQuery.data])
  const dsnIds = useMemo(() => new Set(dsn.keys()), [dsn])
  const dsnRef = useRef(dsnIds)
  const jdNow = jdFromDate(new Date(sim))
  // Close approaches, Scout, the Sun–Earth line and L1 (#92).
  const near = useNearEarth(renderer, jdNow, !deferExtras)
  const nearCatalog = near.catalog
  // Whole days are enough for "no data for this date" in the search list.
  const catalogDay = Math.floor(jdNow)
  // The space stations once their group has loaded (a new state each time one does).
  const stations = useMemo(
    () => (renderer && satState ? renderer.satellites('stations') : []),
    [renderer, satState],
  )
  const catalog = useMemo(
    () => buildCatalog(tracks, catalogDay + 0.5, moons, nearCatalog, stations),
    [tracks, catalogDay, moons, nearCatalog, stations],
  )
  // Comets and the interstellar objects (#99): fetched once a switch or a link asks.
  const small = useSmallBodies(renderer, catalogDay + 0.5)
  const showSmallGroupOf = small.showGroupOf

  // The label pass runs per drawn frame, outside React: it reads these through refs.
  const selectedRef = useRef<SceneKey | null>(null)
  /** A pick made with no renderer to fly (#349): the catch-up effect flies it once one is up. */
  const [pendingPick, setPendingPick] = useState<{ key: SceneKey } | null>(null)
  /** The pick the catch-up has flown (an object each time, so a pick of the same key is new). */
  const flownPick = useRef<{ key: SceneKey } | null>(null)
  // The redesign preview (it is the page that gets a destination slot) has panels over the scene.
  const previewPanels = destination !== undefined
  const subjectRef = useRef<SceneKey | null>(null)
  // Each close approach's hazard flag and miss distance, to rank its label (#130): built
  // when the approaches change, not every frame.
  const approachRank = useMemo(
    () =>
      new Map(
        near.approaches.map((a) => [
          a.id,
          { key: a.id, pha: a.pha, distAu: a.closeApproach.distAu },
        ]),
      ),
    [near.approaches],
  )
  const approachRankRef = useRef(approachRank)
  useEffect(() => {
    selectedRef.current = selected
    subjectRef.current = subject
    dsnRef.current = dsnIds
    approachRankRef.current = approachRank
    renderer?.invalidate()
  }, [selected, subject, dsnIds, approachRank, renderer])
  const inspectorRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (lost) return
    // Past the restarts a lost context stays down until a reload (#238); `contextGone`
    // started true for this case.
    if (shared === null && !canRestart()) return
    let cancelled = false
    const el = host.current
    if (!el) return
    const onLost = () => {
      setRenderer(null)
      setContextGone(true)
    }
    pageOnLost = onLost
    acquire(el.clientWidth || 800, el.clientHeight || 600, reducedMotion, {
      lineStyle,
      flightStyle,
      drift,
    })
      .then((r) => {
        if (cancelled || !host.current) return
        // The renderer outlives the page: the visitor's setting may have changed since it was built.
        r.setReducedMotion(reducedMotion)
        r.resize(host.current.clientWidth, host.current.clientHeight)
        // A new renderer after a loss (a restart, or an effect re-run): the notice goes.
        setContextGone(false)
        setRenderer(r)
      })
      .catch((error: unknown) => {
        console.warn('[orrery] WebGL unavailable:', error)
        lost = true
        shared = null
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      if (pageOnLost === onLost) pageOnLost = null
    }
  }, [reducedMotion, attempt, lineStyle, flightStyle, drift])

  const restart = useCallback(() => {
    setContextGone(false)
    setAttempt((n) => n + 1)
  }, [])

  // The detail view (#203) has a canvas of its own, so the orrery steps aside while it is
  // open: detach() stops the loop, the tick and the Sun image and takes the canvas off the
  // page, keeping the scene. This effect is the only owner of attach and detach, so a
  // page that unmounts with the view open leaves nothing attached.
  const detailDescriptor = useMemo(
    () => (detail ? modelForKey(detail, (key) => renderer?.satellite(key) ?? null) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- satState says a group loaded
    [detail, renderer, satState],
  )
  const detailOpen = detail !== null && detailDescriptor !== undefined
  // A spacecraft's close-up is the fly-in (#261, #268): true size among its true surroundings,
  // in the orrery itself.
  const flyIn = useMemo(
    () =>
      detail ? flyInOptions({ key: detail, tracks, moons, discos, jdNow: orreryJdNow }) : undefined,
    [detail, tracks, moons, discos],
  )
  // On a phone the sheet folds to its header row while the view is open and "Facts" opens it
  // (#205). It opens folded each time the view opens: reset when `detailOpen` changes.
  const [factsOpen, setFactsOpen] = useState(false)
  const [factsFor, setFactsFor] = useState(detailOpen)
  if (factsFor !== detailOpen) {
    setFactsFor(detailOpen)
    setFactsOpen(false)
  }
  // A spacecraft with a model flies in inside the orrery itself (#268): the orrery stays on
  // the page and eases to true scale. Until its track and DISCOS sizes are in (a cold link),
  // nothing opens, so the studio never mounts first and swaps; but only for DISCOS's first
  // try: once that fails the studio opens rather than wait out the retries. Anything else is
  // the studio.
  const flyInPending =
    detail !== null &&
    detail.startsWith('naif:') &&
    flyIn === undefined &&
    (bodies.status === 'pending' || (discosPending && discosFailures === 0))
  const flyInOn = detailOpen && flyIn !== undefined
  const studioOpen = detailOpen && !flyInOn && !flyInPending
  // The view's chunk loads on first open, never with the page (scripts/check-bundle.mjs).
  // If the fetch fails the view closes, so the orrery re-attaches and is never left detached.

  const DetailViewComponent = useDetailViewModule(studioOpen, closeDetail)
  // Declared before the attach below, so a hold is in place before `attach` asks for the Sun image.
  useEffect(() => {
    renderer?.holdSunImage(deferExtras)
  }, [renderer, deferExtras])
  useEffect(() => {
    const el = host.current
    if (!renderer || !el || studioOpen) return
    renderer.resize(el.clientWidth, el.clientHeight)
    renderer.attach(el)
    return () => {
      renderer.detach()
    }
  }, [renderer, studioOpen])

  // The fly-in (#268): the orrery eases to true scale and flies to the craft; closing flies
  // back out. The options are read when it starts (a refetch of the tracks must not restart it).
  const flyInLatest = useRef(flyIn)
  useEffect(() => {
    flyInLatest.current = flyIn
  })
  const flyOverlay = useRef<FlyInOverlayHandle>(null)
  const labelsLayer = useRef<HTMLDivElement>(null)
  const [flyTrue, setFlyTrue] = useState(false)
  // The moons near the craft with no data for the date: the credit says they are left out.
  const flyOmitted = useMemo(
    () => (flyInOn ? (flyIn.surroundings()?.omittedNear ?? []) : []),
    [flyInOn, flyIn],
  )
  useEffect(() => {
    const options = flyInLatest.current
    const labels = labelsLayer.current
    if (!renderer || !flyInOn || !detail || !options) return
    renderer.setOnFlyIn((state) => {
      if (state === null) {
        // It ended by itself (the craft left its data, a preset, a scale change): close.
        setFlyTrue(false)
        labels?.style.removeProperty('opacity')
        if (useOrreryView.getState().detail === detail) closeDetail()
        return
      }
      setFlyTrue(state.trueness > 0)
      labels?.style.setProperty('opacity', state.decor.toFixed(3))
      flyOverlay.current?.update(state)
    })
    if (!renderer.enterFlyIn(detail, options)) {
      renderer.setOnFlyIn(null)
      closeDetail()
      return
    }
    return () => {
      renderer.setOnFlyIn(null)
      setFlyTrue(false)
      labels?.style.removeProperty('opacity')
      renderer.leaveFlyIn()
    }
  }, [renderer, flyInOn, detail])

  // A wheel over a label zooms as it would over the canvas (#272): the labels are buttons that
  // take the pointer, so the wheel is handed to the canvas, through the host's zoom gates below
  // to the controls. Not passive, so the original can be cancelled when the canvas cancels it.
  useEffect(() => {
    const layer = labelsLayer.current
    if (!renderer || !layer) return
    const canvas = renderer.canvas
    const onWheel = (e: WheelEvent) => {
      forwardWheel(e, canvas)
    }
    layer.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      layer.removeEventListener('wheel', onWheel)
    }
  }, [renderer])

  // A pinch with a finger on a label zooms as it would on the canvas (#393).
  useEffect(() => {
    const layer = labelsLayer.current
    if (!renderer || !layer) return
    return handPinchToCanvas(layer, renderer.canvas)
  }, [renderer])

  // Zoom-to-enter (#261): a fresh zoom-in gesture at the closest zoom on the selected craft
  // opens its fly-in. Capture, so the gate reads the camera before the controls move it.
  useEffect(() => {
    const el = host.current
    if (!renderer || !el || detailOpen) return
    // The selected craft, when the camera is at its closest to it and it has a model.
    const readyCraft = (): SceneKey | null => {
      const key = renderer.closestCraft()
      return key !== null &&
        key === selectedRef.current &&
        modelForKey(key, (k) => renderer.satellite(k) ?? null) !== undefined
        ? key
        : null
    }
    const gate = new ZoomGate('in')
    const onWheel = (e: WheelEvent) => {
      const key = readyCraft()
      if (!gate.feed(wheelPx(e), key !== null, e.timeStamp) || key === null) return
      openDetail(key)
      if (useOrreryView.getState().detail !== key) return
      e.preventDefault()
      e.stopPropagation()
      swallowWheelUntilQuiet(window)
    }
    // A touch screen's pinch: spreading two fingers is zooming in.
    const pinch = new PinchGate()
    const touches = new Map<number, { x: number; y: number }>()
    const spread = () => {
      const [a, b] = [...touches.values()]
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
    }
    const onTouchDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size === 2) pinch.start(spread(), readyCraft() !== null)
      else pinch.end()
    }
    const onTouchMove = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size !== 2) return
      const key = readyCraft()
      if (pinch.move(spread(), key !== null) && key !== null) openDetail(key)
    }
    const onTouchUp = (e: PointerEvent) => {
      if (!touches.delete(e.pointerId)) return
      pinch.end()
    }
    el.addEventListener('wheel', onWheel, { capture: true, passive: false })
    el.addEventListener('pointerdown', onTouchDown, { capture: true })
    el.addEventListener('pointermove', onTouchMove, { capture: true })
    el.addEventListener('pointerup', onTouchUp, { capture: true })
    el.addEventListener('pointercancel', onTouchUp, { capture: true })
    return () => {
      el.removeEventListener('wheel', onWheel, { capture: true })
      el.removeEventListener('pointerdown', onTouchDown, { capture: true })
      el.removeEventListener('pointermove', onTouchMove, { capture: true })
      el.removeEventListener('pointerup', onTouchUp, { capture: true })
      el.removeEventListener('pointercancel', onTouchUp, { capture: true })
    }
  }, [renderer, detailOpen])

  const lookCloserRef = useRef<HTMLButtonElement>(null)
  // Closing the view returns focus to the button that opened it (#203).
  // Only after Back to orrery or Escape: a close from a link, a lost context or a new
  // selection must leave focus where the user put it.
  const wasDetailOpen = useRef(false)
  const returnFocus = useRef(false)
  useEffect(() => {
    if (detailOpen) {
      wasDetailOpen.current = true
    } else if (wasDetailOpen.current) {
      wasDetailOpen.current = false
      if (returnFocus.current) lookCloserRef.current?.focus()
      returnFocus.current = false
    }
  }, [detailOpen])
  const backToOrrery = useCallback(() => {
    returnFocus.current = true
    closeDetail()
  }, [])

  // Zooming out at the fly-in's wall (the model about 12 px) goes back: a fresh push out, as
  // zoom-to-enter takes a fresh push in (#261). Capture, so the gate reads the limit first.
  useEffect(() => {
    const el = host.current
    if (!renderer || !el || !flyInOn) return
    const gate = new ZoomGate('out')
    const onWheel = (e: WheelEvent) => {
      if (!gate.feed(wheelPx(e), renderer.flyInAtWall(), e.timeStamp)) return
      e.preventDefault()
      e.stopPropagation()
      swallowWheelUntilQuiet(window)
      backToOrrery()
    }
    el.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel, { capture: true })
    }
  }, [renderer, flyInOn, backToOrrery])
  // How many detail scenes and models are alive, on the page root, for the leak test.
  const reportDetailStats = useCallback((stats: DetailStats) => {
    const el = root.current
    if (!el) return
    el.dataset['orreryDetailScenes'] = String(stats.scenes)
    el.dataset['orreryDetailModels'] = String(stats.models)
    el.dataset['orreryDetailOpened'] = String(stats.opened)
    el.dataset['orreryDetailLeaked'] = String(stats.leaked)
    el.dataset['orreryDetailLeakedTextures'] = String(stats.leakedTextures)
  }, [])

  // Follow the stage's size.
  useEffect(() => {
    const el = host.current
    if (!renderer || !el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      renderer.resize(el.clientWidth, el.clientHeight)
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
    }
  }, [renderer])

  // The time bar covers the stage's bottom strip: presets keep craft above it (#93).
  useEffect(() => {
    const el = host.current
    const bar = stage.current?.querySelector<HTMLElement>('[aria-label="Simulation time"]')
    if (!renderer || !el || !bar || typeof ResizeObserver === 'undefined') return
    const measure = () => {
      renderer.setFrameReserve(
        Math.max(0, el.getBoundingClientRect().bottom - bar.getBoundingClientRect().top),
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    observer.observe(bar)
    return () => {
      observer.disconnect()
    }
  }, [renderer])

  useEffect(() => {
    renderer?.setTracks(tracks)
  }, [renderer, tracks])

  // Told after the tracks are set (effects run in order): the opening needs the craft in place.
  const stageMode = failed || contextGone ? 'unavailable' : renderer ? 'webgl' : 'loading'
  const stageCraft = bodies.data ? 'ready' : bodies.isPending ? 'pending' : 'failed'
  useEffect(() => {
    onStage?.({ mode: stageMode, renderer, craft: stageCraft })
  }, [onStage, stageMode, renderer, stageCraft])

  useEffect(() => {
    renderer?.setMoons(moons)
  }, [renderer, moons])

  // The live Sun's frame and time, for the inspector (#105).
  useEffect(() => {
    if (!renderer) return
    renderer.setOnSunImage(setSun)
    return () => {
      renderer.setOnSunImage(null)
    }
  }, [renderer])

  useEffect(() => {
    renderer?.setCraftFilter(craftFilter)
  }, [renderer, craftFilter])

  useEffect(() => {
    renderer?.setDsnIds(dsnIds)
  }, [renderer, dsnIds])

  useEffect(() => {
    renderer?.setSatGroups(enabledSatGroups(satToggles))
  }, [renderer, satToggles])

  useEffect(() => {
    renderer?.setReentries(reentries.map((r) => r.noradId))
  }, [renderer, reentries])

  // The listed objects' elements come with the Space-Track catalogue (#154), so they are
  // drawn and labelled whatever the satellite switches say. Checked here, in the orrery
  // chunk: the first-load schema lets the rows through unread.
  const reentryRows = useMemo(
    () => reentryElementRows(spaceTrack?.tip?.elements, new Set(reentries.map((r) => r.noradId))),
    [spaceTrack, reentries],
  )
  useEffect(() => {
    renderer?.setReentryElements(reentryRows)
  }, [renderer, reentryRows])

  useEffect(() => {
    if (!renderer) return
    renderer.setOnSatState(setSatState)
    return () => {
      renderer.setOnSatState(null)
    }
  }, [renderer])

  useEffect(() => {
    renderer?.setTrajectory(selected)
  }, [renderer, selected, tracks])

  // Labels are laid out only on drawn frames, so a panel that changes with the camera still (the
  // Today hub expanding or collapsing, its 200 ms rise, a destination panel coming or going) would
  // leave them under its old box (#343). Ask for one frame when such a panel changes size, ends an
  // animation or appears or goes. invalidate() goes through schedule(): no loop of its own.
  useEffect(() => {
    const box = stage.current
    if (!renderer || !box) return
    const redraw = () => {
      renderer.invalidate()
    }
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(redraw)
    const watch = () => {
      for (const el of box.querySelectorAll(PANELS)) resized?.observe(el)
    }
    const isPanel = (n: Node) =>
      n instanceof Element && (n.matches(PANELS) || n.querySelector(PANELS))
    // Only a panel coming or going: the labels' own text changes every frame and must not ask.
    const arrivals = new MutationObserver((records) => {
      if (records.some((r) => [...r.addedNodes, ...r.removedNodes].some(isPanel))) {
        watch()
        redraw()
      }
    })
    watch()
    arrivals.observe(box, { childList: true, subtree: true })
    // A panel's own animation ending (the hub's rise) moves its box; nothing else inside the stage
    // may ask (a label's or a chart's animation ending bubbles here too).
    const risen = (e: Event) => {
      if (e.target instanceof Element && e.target.matches(PANELS)) redraw()
    }
    box.addEventListener('animationend', risen)
    return () => {
      resized?.disconnect()
      arrivals.disconnect()
      box.removeEventListener('animationend', risen)
    }
  }, [renderer])

  // Labels: positioned from the renderer's own projection each drawn frame, through refs.
  useEffect(() => {
    if (!renderer) return
    // Last frame's placements: a label holds its slot while it is free (#132 review).
    let previous: ReadonlyMap<string, LabelPlacement> | undefined
    renderer.setOnFrame((projected: readonly ProjectedBody[]) => {
      // Every read (sizes, rects, widths) comes before every write, so a frame costs one
      // layout at most: a write between reads forced a synchronous reflow each frame.
      const ring = projected.find((i) => i.kind === 'ring')
      const items = projected.filter((i) => i.kind !== 'ring')
      const subjectNow = subjectRef.current
      const box = host.current
      const width = box?.clientWidth ?? 0
      const height = box?.clientHeight ?? 0
      // Rim markers keep clear of the time bar along the stage's bottom edge.
      const bar = stage.current?.querySelector<HTMLElement>('[aria-label="Simulation time"]')
      const bottomInset = bar ? height - bar.offsetTop + RIM_INSET : RIM_INSET
      // Stage furniture (the badge, the guide chip, the Controls and Guide buttons) and the
      // inspector, in the label layer's coordinates: rim markers and labels both move
      // around them (#118, #160, #132).
      const origin = box?.getBoundingClientRect()
      const local = (el: Element) => {
        const r = el.getBoundingClientRect()
        const ox = origin?.left ?? 0
        const oy = origin?.top ?? 0
        return { l: r.left - ox, r: r.right - ox, t: r.top - oy, b: r.bottom - oy }
      }
      const panelBox =
        selectedRef.current && inspectorRef.current ? local(inspectorRef.current) : null
      // A panel waiting for the flight to land (#349) is not displayed: it has no box, so no inset.
      const panel = panelBox && panelBox.r > panelBox.l ? panelBox : null
      // The redesign's panels (the Today hub, a destination's panel) are black at 78 percent over
      // the scene: a label under one competes with its text, so they are furniture too (#343).
      // The classic page has neither, so its labels lay out exactly as before.
      const furniture = [...(stage.current?.querySelectorAll<HTMLElement>(LABEL_OBSTACLES) ?? [])]
        .map(local)
        // A hidden button (Controls on a wide screen) has an empty box.
        .filter((b) => b.r > b.l && b.b > b.t)
      if (panel) furniture.push(panel)
      // A label stacked below a body near the time bar ran under it (#130, 390 px).
      if (bar) furniture.push(local(bar))
      // The inspector takes the right or the bottom of the stage: the rim runs inside what
      // it leaves, and what lies under it is out of view, like what lies under the time bar.
      const inset = panelInset({ width, height }, panel, panelSide(inspectorRef.current))
      const rimBottom = Math.max(bottomInset, inset.bottom + RIM_INSET)
      const freeRight = width - inset.right
      const inView = (i: ProjectedBody) =>
        i.visible && i.x < freeRight && i.y < height - rimBottom + RIM_INSET
      // Deep-space craft beyond the view become rim markers with their true distance,
      // slid apart along the rim when two would overlap, and off the furniture.
      const rim = items.filter((i) => i.kind === 'craft' && !inView(i) && i.group === 'deep-space')
      const rimEdges = new Map(
        rim.map((i) => [
          i.name,
          rimPoint(i.x, i.y, i.behind, freeRight, height, RIM_INSET, rimBottom),
        ]),
      )
      const rimMarkers = rim.map((i) => {
        const p = rimEdges.get(i.name) ?? { x: 0, y: 0, edge: 'top' as const }
        const node = labelNodes.current.get(i.name)
        return {
          key: i.name,
          text: `${i.label} · ${(i.sunAu ?? 0).toFixed(0)} au`,
          x: p.x,
          y: p.y,
          alongX: p.edge === 'top' || p.edge === 'bottom',
          edge: p.edge,
          // Measured when it was a rim marker last frame (the estimate runs short).
          widthPx: node?.dataset['rim'] ? node.offsetWidth : undefined,
        }
      })
      // Craft DSN is talking to, and the deep-space ones, win label room after the voice
      // subject: on a phone Voyager 1's label used to lose to Juno's.
      // So does an object the visitor looked up at JPL and asked to see (#145).
      const boosted = new Set(
        items
          .filter(
            (i) =>
              i.kind === 'lookup' ||
              (i.kind === 'craft' &&
                (i.group === 'deep-space' ||
                  (i.naifId !== undefined && dsnRef.current.has(i.naifId)))),
          )
          .map((i) => i.name),
      )
      // A looked-up object drawn by its close-approach twin ranks as that approach (#216).
      const rankKey = labelRankKey(items, selectedRef.current)
      const ordered = labelOrder(items, rankKey, subjectNow, boosted)
      // A craft in a close-up but far beyond the focus says how far it is, as a rim marker
      // does (#126: Voyager 2 beside Venus in Parker's view read as nearby). The layout
      // sizes it from last frame's width plus the suffix's change; the write comes last.
      const focusDepth = items.find((i) => i.name === selectedRef.current)?.depth
      const farText = (i: ProjectedBody) =>
        i.kind === 'craft' &&
        !rimEdges.has(i.name) &&
        inView(i) &&
        i.name !== selectedRef.current &&
        farBeyondFocus(i.depth, focusDepth)
          ? ` · ${(i.sunAu ?? 0).toFixed(0)} au`
          : ''
      const suffixes = new Map(items.map((i) => [i.name, farText(i)]))
      // On a small stage only the hazardous and closest close approaches in view keep a
      // label; the rest keep their dots (#130).
      const rankOf = approachRankRef.current
      const labelledAsteroids = asteroidLabelKeys(
        items
          .filter((i) => i.kind === 'asteroid' && inView(i))
          .map((i) => rankOf.get(i.name) ?? { key: i.name, pha: i.pha ?? false, distAu: Infinity }),
        rankKey,
        width,
      )
      // Planets' drawn discs (Saturn's with its rings, #119): craft and moon labels keep
      // off them (#107: Juno on Jupiter).
      const discs = items
        .filter((i) => i.kind === 'body' && i.visible)
        .map((i) => ({ key: i.name, x: i.x, y: i.y, r: bodyLabelReach(i.name, i.radiusPx) }))
      const placed = layoutStage({
        rim: rimMarkers,
        rimSpan: {
          left: RIM_INSET,
          right: freeRight - RIM_INSET,
          top: RIM_INSET,
          bottom: height - rimBottom,
        },
        labels: ordered.map((i) => {
          const node = labelNodes.current.get(i.name)
          // The button's own text (L1's carries the wind speed, #92), with this frame's
          // distance suffix in place of last frame's.
          const shownSuffix = node?.querySelector('[data-rim-distance]')?.textContent ?? ''
          const suffix = suffixes.get(i.name) ?? ''
          // A re-entry label on a small stage is just the name: the rest does not fit beside
          // a body in 390 px, and the inspector one tap away has it all (#154).
          const core = node?.querySelector('[data-core]')
          const full =
            i.kind === 'reentry' && width < SMALL_STAGE_PX
              ? (core?.textContent ?? i.label)
              : (node?.textContent ?? i.label)
          const text = full.slice(0, full.length - shownSuffix.length) + suffix
          // Measured when shown last frame (the estimate runs ~8% short in this font),
          // adjusted by the suffix's change in characters.
          const measured = node?.offsetWidth ?? 0
          const widthPx =
            measured > 0
              ? measured + (suffix.length - shownSuffix.length) * LABEL_CHAR_PX
              : undefined
          return {
            key: i.name,
            text,
            widthPx,
            x: i.x + bodyLabelReach(i.name, i.radiusPx),
            y: i.y,
            visible: inView(i) && (i.kind !== 'asteroid' || labelledAsteroids.has(i.name)),
            // A predicted re-entry is what the ring is for: its label shows, over a dot or
            // a crowded Earth if need be (#154).
            priority:
              i.name === 'Earth' || i.name === 'Sun' || i.name === rankKey || i.kind === 'reentry',
            mustShow: i.name === subjectNow,
            // Planets, the focused planet's moons and the deep-space craft try farther rungs
            // before hiding (#131). Voyager 2's label at 390 px had only a slot over the time
            // bar until the bar became furniture (#130); its near slots meet the guide chip.
            farRungs:
              i.kind === 'body' ||
              (i.kind === 'moon' && i.parent === selectedRef.current) ||
              (i.kind === 'craft' && i.group === 'deep-space'),
            avoidDiscs: i.kind !== 'body',
            reach: bodyLabelReach(i.name, i.radiusPx),
          }
        }),
        discs,
        furniture,
        // The preview's panels are black over the scene: the voice subject's label hides rather
        // than show through one (#369). The classic page forces it into its last slot as before.
        subjectYieldsTo: previewPanels ? furniture : undefined,
        bounds: { width, height },
        previous,
        // The heliopause note goes last, round everything else (#254). On a phone-width
        // stage it would run across the planets: the ring stays, its note goes.
        note:
          ring && width >= RING_LABEL_MIN_WIDTH
            ? {
                key: ring.name,
                text: HELIOPAUSE_LABEL,
                x: ring.x,
                y: ring.y,
                // Measured when shown last frame; hidden, it reads 0 and the estimate is used.
                widthPx: ringLabel.current?.offsetWidth || undefined,
              }
            : undefined,
      })
      const rimPlaces = placed.rim
      const shown = placed.labels
      previous = shown
      // Writes from here on.
      const ringNode = ringLabel.current
      if (ringNode) {
        const note = ring ? shown.get(ring.name) : undefined
        ringNode.hidden = !ring || !note
        if (ring && note) {
          ringNode.style.left = `${String(ring.x + (note.dx ?? 0))}px`
          ringNode.style.top = `${String(ring.y + note.dy)}px`
        }
      }
      const seen = new Set<SceneKey>()
      for (const item of items) {
        seen.add(item.name)
        const node = labelNodes.current.get(item.name)
        const ring = ringNodes.current.get(item.name)
        if (ring) {
          ring.hidden = !item.visible || !(item.naifId && dsnRef.current.has(item.naifId))
          ring.style.left = `${String(item.x)}px`
          ring.style.top = `${String(item.y)}px`
        }
        if (!node) continue
        // Behind Earth (#219) the label still sits where its object projects, over Earth:
        // it goes faint, as the chosen satellite's ring does. Written only when it changes.
        const occluded = item.behindEarth ? 'true' : ''
        if (node.dataset['occluded'] !== occluded) node.dataset['occluded'] = occluded
        if (item.kind === 'reentry') {
          const narrow = width < SMALL_STAGE_PX ? 'true' : ''
          if (node.dataset['narrow'] !== narrow) node.dataset['narrow'] = narrow
        }
        const distance = node.querySelector<HTMLElement>('[data-rim-distance]')
        const edge = rimEdges.get(item.name)
        const p = rimPlaces.get(item.name)
        if (edge && p) {
          node.style.left = `${String(p.x)}px`
          node.style.top = `${String(p.y)}px`
          node.dataset['rim'] = edge.edge
          node.dataset['stacked'] = ''
          node.dataset['side'] = ''
          if (distance) distance.textContent = ` · ${(item.sunAu ?? 0).toFixed(0)} au`
          node.hidden = false
          continue
        }
        node.dataset['rim'] = ''
        // A far craft carries its distance (#126); every other label none.
        const suffix = suffixes.get(item.name) ?? ''
        if (distance && distance.textContent !== suffix) distance.textContent = suffix
        if (item.kind === 'craft') node.dataset['far'] = suffix ? 'true' : ''
        const place = shown.get(item.name)
        node.style.left = `${String(item.x + bodyLabelReach(item.name, item.radiusPx) + (place?.dx ?? 0))}px`
        node.style.top = `${String(item.y + (place?.dy ?? 0))}px`
        // A stacked label carries a short rule back to its body (see .label[data-stacked]).
        node.dataset['stacked'] = place && place.dy !== 0 ? String(Math.sign(place.dy)) : ''
        node.style.setProperty('--leader', `${String(Math.abs(place?.dy ?? 0))}px`)
        // Left of its body when the right ran off the stage (#92): the leader moves too.
        node.dataset['side'] = place?.side ?? ''
        node.hidden = !place
      }
      for (const [name, node] of labelNodes.current) {
        if (!seen.has(name)) node.hidden = true
      }
      for (const [name, ring] of ringNodes.current) {
        if (!seen.has(name)) ring.hidden = true
      }
      // A label that had focus and was just hidden (a ship flight clears them all) would drop
      // focus to the page: hand it to the stage, so keyboard users keep their place (#279).
      const active = document.activeElement
      const stageEl = stage.current
      if (active instanceof HTMLElement && active.hidden && stageEl?.contains(active)) {
        if (stageEl.tabIndex === -1) stageEl.focus({ preventScroll: true })
      }
    })
    return () => {
      renderer.setOnFrame(null)
    }
  }, [renderer, previewPanels])

  useEffect(() => {
    renderer?.setVisibility(visibility)
  }, [renderer, visibility])

  // A scrub or a rate change while paused must still redraw.
  useEffect(() => {
    if (!renderer) return
    return useOrreryClock.subscribe(() => {
      renderer.invalidate()
    })
  }, [renderer])

  useEffect(() => {
    renderer?.setScaleMode(scale)
  }, [renderer, scale])
  const select = useCallback(
    (key: SceneKey) => {
      // No renderer to fly: the catch-up effect below does it once one is up (#349).
      if (!renderer) setPendingPick({ key })
      setSelected(key)
      setPreset(null)
      setStopPreset(null)
      setSheetOpen(false)
      // A satellite chosen in search or the browser needs its own group on (#98, #158); the
      // ISS is listed before its group loads, so an unloaded one is a station.
      if (isSatKey(key)) {
        const group = renderer?.satellite(key)?.group
        const toggle = group ? toggleForFieldGroup(group) : 'stations'
        if (toggle) setSatToggles((t) => withToggleOn(t, toggle))
      }
      // A comet or interstellar object chosen in search or by a link is drawn (#99).
      showSmallGroupOf(key)
      // A moon moves fast around its planet: the camera holds the planet's neighbourhood,
      // where the moon is drawn (#107). The preview's Moon stop arrives by the Earth-Moon frame
      // under its own key (#286): `hasArrival` is false on the classic page.
      if (renderer) {
        const { target, landing } = focusTarget(key, renderer.hasArrival(key), moonParent)
        renderer.focusOn(target, undefined, landing)
      }
    },
    [renderer, moonParent, showSmallGroupOf],
  )

  // An object looked up at JPL and shown (#145): drawn, searchable and linkable. Removing
  // it, from the search card or the inspector, closes its inspector.
  const lookup = useLookupTrack({
    renderer,
    simMs: sim,
    select,
    approaches: near.approaches,
    approachesSettled: near.approachesSettled,
  })
  const smallCatalog = small.catalog
  const items = useMemo(() => {
    const listed = [...catalog, ...smallCatalog]
    return lookup.item ? [...listed, lookup.item] : listed
  }, [catalog, smallCatalog, lookup.item])
  useEffect(
    () =>
      useLookupStore.subscribe((s, prev) => {
        if (prev.shown && !s.shown) setSelected((k) => (k && isLookupKey(k) ? null : k))
      }),
    [],
  )

  // Tap or click a body on the canvas to select it; tap or click empty space to deselect, as
  // the inspector's Close does (#265): the camera stays where it is. A drag (the camera
  // turning) and a two-finger gesture are neither. Keyboard users have the label buttons, the
  // search box and Esc. A fresh tracker each time the close-up closes: a pinch that opened
  // it lifted its fingers off a canvas no longer on the page.
  useEffect(() => {
    const el = host.current
    if (!renderer || !el || detailOpen) return
    const click = new CanvasClick()
    const onDown = (e: PointerEvent) => {
      click.down(e.pointerId, e.clientX, e.clientY, e.pointerType !== 'mouse' || e.button === 0)
    }
    const onUp = (e: PointerEvent) => {
      if (!click.up(e.pointerId, e.clientX, e.clientY)) return
      const box = el.getBoundingClientRect()
      const hit = renderer.pick(e.clientX - box.left, e.clientY - box.top)
      if (hit) select(hit)
      else if (useOrreryView.getState().selected !== null) setSelected(null)
    }
    const onCancel = (e: PointerEvent) => {
      click.cancel(e.pointerId)
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onCancel)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onCancel)
    }
  }, [renderer, select, detailOpen])

  const onPreset = (p: FocusPreset, landing?: string) => {
    setPreset(p)
    setStopPreset(null)
    // Earth–Moon/L1 is where the L1 & L2 craft show apart from Earth (#92): turn them on.
    if (p === 'earth') setCraftFilter((f) => (f.l1 ? f : { ...f, l1: true }))
    // On a phone the sheet covers the stage; close it so the new view can be seen.
    setSheetOpen(false)
    renderer?.applyPreset(p, undefined, landing ?? null)
  }

  // A pick made while there was no renderer (Find while the 3D chunk loads) is flown to once one is
  // up, so the destination panel's landing arrives (#349). Preview only. `select` records the pick
  // and this consumes it, so a renderer restarted after a lost context does not re-fly a pick
  // flown long ago.
  useEffect(() => {
    if (!renderer || !destination || pendingPick === null || flownPick.current === pendingPick) {
      return
    }
    flownPick.current = pendingPick
    const { key } = pendingPick
    if (selectedRef.current !== key) return
    const { target, landing } = focusTarget(key, renderer.hasArrival(key), moonParent)
    renderer.focusOn(target, undefined, landing)
  }, [renderer, destination, moonParent, pendingPick])

  // The preview's return to home (#304): the home view, through the same preset path as its chip
  // (a flight, or a cut under reduced motion). Not over a preset the visitor chose or a link
  // applied since the pick: the preset is null from a pick until one is chosen. The Earth orbit
  // stop applies `orbit` itself (`openOrbit`), which is no choice of the visitor's, so that one is
  // left too; a guide lesson's or a link's `orbit` is a choice, and stays.
  const flyHome = useCallback(() => {
    const { preset: now, stopPreset } = useOrreryView.getState()
    if (now !== null && now !== stopPreset) return
    setStopPreset(null)
    setPreset(DEFAULT_PRESET)
    setSheetOpen(false)
    renderer?.applyPreset(DEFAULT_PRESET)
  }, [renderer])

  // What a link to a satellite needs (#158): the Earth orbit view open so its groups load,
  // then (if it isn't in the groups switched on) every group switched on.
  const openOrbit = useCallback(
    (focus?: unknown) => {
      setPreset('orbit')
      setStopPreset('orbit')
      // A link to a satellite names it: its arrival IS this view, so the preset must not clear the
      // pick's landed mark, or the destination panel waits for a landing that never comes (#349).
      // The browser's button passes its click event, which is no focus.
      const landing = typeof focus === 'string' && isSatKey(focus) ? focus : null
      renderer?.applyPreset('orbit', undefined, landing)
    },
    [renderer],
  )
  // The preview's Earth orbit stop shows the satellite browser in its own tab (#284); the same
  // inputs the Earth orbit controls get. Null on the classic page, which has no destination.
  const satPanel = useMemo<SatPanelInputs | null>(
    () =>
      destination
        ? {
            state: satState,
            toggles: satToggles,
            onToggles: setSatToggles,
            reentries,
            reentryNames: spaceTrack?.names ?? NO_NAMES,
            reentriesAvailable: spaceTrack?.tip != null,
            select,
            openOrbit,
            Browser: LazySatBrowser,
          }
        : null,
    [destination, satState, satToggles, reentries, spaceTrack, select, openOrbit],
  )
  const widenedFrom = useRef<SatToggles | null>(null)
  const satLink = useMemo(
    () => ({
      has: (key: string) => renderer?.satellite(key) != null,
      // Every switched-on group has loaded or failed (a new switch reads 'off' until the
      // renderer has been told, so it counts as unsettled).
      settled:
        satState !== null &&
        [...enabledSatGroups(satToggles)].every((g) => {
          const status = satState.groups[g]?.status
          return status === 'loaded' || status === 'error'
        }),
      allOn: Object.values(satToggles).every(Boolean),
      version: satState,
      openOrbit,
      widen: () => {
        widenedFrom.current ??= satToggles
        setSatToggles(ALL_SAT_TOGGLES_ON)
      },
      // The switches as they were before widening, plus the found satellite's own group.
      restore: (focus: string | null) => {
        const before = widenedFrom.current
        widenedFrom.current = null
        if (!before) return
        const group = focus ? renderer?.satellite(focus)?.group : undefined
        const toggle = group ? toggleForFieldGroup(group) : null
        setSatToggles(toggle ? withToggleOn(before, toggle) : before)
      },
    }),
    [renderer, satState, satToggles, openOrbit],
  )

  // The address carries time, focus and preset, so a view can be shared (#108).
  // What a link naming an object needs to find it, shared with the preview's address (#281).
  const focusResolver: FocusResolver = {
    sats: satLink,
    catalog: items,
    settled: bodies.status === 'success' && near.settled,
    requestLookup: useLookupStore.getState().request,
    lookupFailed: lookup.failed,
    smallBodies: { request: small.request, settled: small.settled },
  }
  const applyLink = useOrreryLink({
    ...focusResolver,
    renderer,
    selected,
    preset,
    select,
    applyPreset: onPreset,
    // A `detail` link to an object with no model falls back to the focus alone.
    hasModel: (key) => modelForKey(key, (k) => renderer?.satellite(k) ?? null) !== undefined,
    clearSelection: () => {
      setSelected(null)
    },
  })

  const controlsButton = useRef<HTMLButtonElement>(null)
  // The guide (#159): lessons apply links through the same path a pasted address takes.
  const railGuideButton = useRef<HTMLButtonElement>(null)
  const stageGuideButton = useRef<HTMLButtonElement>(null)
  const guideFocus = useMemo(() => [railGuideButton, stageGuideButton], [])
  const guide = useGuide(applyLink, guideFocus)

  // The redesign's Controls panel (#288) comes before the stage in the page, so Tab from its button
  // would leave it behind: focus goes in when it opens, and Escape closes it and returns focus to the
  // button. Not on the classic page, whose sheet is as it was. On `document`, which runs before the
  // window's Esc-to-deselect below, and takes the key.
  const cornerChrome = destination !== undefined
  useEffect(() => {
    if (!cornerChrome || !sheetOpen) return
    const rail = root.current?.querySelector<HTMLElement>('[id="orrery-controls"]')
    const button = controlsButton.current
    rail?.querySelector<HTMLElement>('button')?.focus()
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      setSheetOpen(false)
      button?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      // A preset closes the panel with focus on a button that is then hidden: put it on Controls,
      // rather than letting it fall to the page.
      const active = document.activeElement
      if (active === document.body || rail?.contains(active) === true) button?.focus()
    }
  }, [cornerChrome, sheetOpen])

  // Esc deselects (#265) when nothing else uses it: the guide and the close-up take it to
  // close themselves, and in a text field or the Find box it dismisses the suggestions.
  const guideOpen = guide.mode !== 'closed'
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const t = e.target
      const inField =
        t instanceof HTMLElement && t.closest('input, textarea, select, [role="combobox"]') !== null
      const state = {
        key: e.key,
        defaultPrevented: e.defaultPrevented,
        inField,
        selected: useOrreryView.getState().selected !== null,
        guideOpen,
        detailOpen,
      }
      if (!escDeselects(state)) return
      e.preventDefault()
      setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [guideOpen, detailOpen])

  // The labels move round the stage furniture, read each drawn frame: when it changes
  // with nothing else moving (the Controls sheet or the guide chip, paused), ask for a
  // frame so the obstacles are not stale. invalidate() goes through schedule().
  useEffect(() => {
    renderer?.invalidate()
  }, [renderer, sheetOpen, guide.chipVisible, guide.mode])
  // The guide's collapsed bar grows with its tip; the inspector starts below it.
  const [barHeight, setBarHeight] = useState(0)
  const noticesRef = useRef<HTMLDivElement>(null)
  // A lesson's "Play at" (#163) does what the time bar's rate buttons do; the clock
  // subscription above redraws, so nothing here asks for a frame.
  const playAt = useCallback((rate: number) => {
    const clock = useOrreryClock.getState()
    clock.setRate(rate)
    if (!clock.playing) clock.play()
  }, [])

  // With the inspector open over the stage, centre the focus in the part it leaves free:
  // a drawer on the right on wide screens, a sheet along the bottom on phones. On a phone
  // the guide's bar also spans the top, so the free part is the band between them (#159).
  useEffect(() => {
    if (!renderer) return
    const panel = selected ? inspectorRef.current : null
    const box = stage.current
    if (!box) return
    const measure = () => {
      const s = box.getBoundingClientRect()
      const box0 = panel?.getBoundingClientRect()
      // A panel waiting for the flight to land (#349) is not displayed: no box, no inset. It opens
      // as a resize, which this observer sees, so the inset follows the reveal.
      const p = box0 && box0.width > 0 ? box0 : undefined
      const { right, bottom } = panelInset(
        { width: s.width, height: s.height },
        p
          ? { l: p.left - s.left, r: p.right - s.left, t: p.top - s.top, b: p.bottom - s.top }
          : null,
        panelSide(panel),
      )
      const bar = box.querySelector<HTMLElement>('[data-guide-bar]')
      const b = bar?.getBoundingClientRect()
      let top = 0
      if (b && b.width > s.width * 0.6) {
        // The notices sit under a spanning bar (#164): frame the focus below them too.
        const n = noticesRef.current?.getBoundingClientRect()
        const below = n && n.height > 0 ? Math.max(b.bottom, n.bottom) : b.bottom
        top = below - s.top + GUIDE_BAR_GAP_PX
      }
      // The redesign's corner block spans the top of a phone's stage (#288): with a sheet up, frame
      // the focus below it. Not while the block is hidden (an expanded sheet takes the screen).
      const corner = box.querySelector<HTMLElement>('[data-chrome]')
      if (corner && right === 0 && bottom > 0 && getComputedStyle(corner).visibility !== 'hidden') {
        top = Math.max(top, corner.getBoundingClientRect().bottom - s.top + GUIDE_BAR_GAP_PX)
      }
      renderer.setViewInset(right, bottom, top)
      // The detail view leaves this much free for the inspector (#203).
      box.style.setProperty('--inspector-right', `${String(right)}px`)
      box.style.setProperty('--inspector-bottom', `${String(bottom)}px`)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    if (panel) observer.observe(panel)
    observer.observe(box)
    // A notice that appears or goes once the lesson is showing changes the free band.
    if (noticesRef.current) observer.observe(noticesRef.current)
    return () => {
      observer.disconnect()
    }
  }, [renderer, selected, guide.mode, barHeight, detailOpen])

  const voice = voiceFor('orrery', {
    ...VOICE_EMPTY,
    nearest: nearest ? { state: 'ok', data: nearest } : { state: 'error' },
  })
  const outOfRange = heliocentric('Earth', jdNow)
  // Craft and moons outside their data spans hide; the stage says so (#114).
  const noData = bodies.status === 'success' ? noDataNotice(catalog) : null
  // Dwarf planets outside their JPL span (#99 item 8): marker hidden, orbit still drawn.
  const dwarfHidden = small.groups.dwarfs ? dwarfNotice(small.entries, jdNow, selected) : null
  // Satellites past ±3 days of their orbit data are hidden (#98); said while they'd show.
  const satHidden =
    satState && satState.mode !== 'hidden'
      ? satHiddenNotice(satState.outOfWindow, satState.total)
      : null
  const satellite = selected && isSatKey(selected) ? (renderer?.satellite(selected) ?? null) : null
  // Its Space-Track catalogue entry (#101), passed to the inspector with the rest.
  const satCatalog = useSatcatEntry(satellite?.noradId ?? null)
  // The button waits for a satellite's group to load, so it follows `satState` too.
  const lookDescriptor = useMemo(
    () => (selected ? modelForKey(selected, (k) => renderer?.satellite(k) ?? null) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- satState says a group loaded
    [selected, renderer, satState],
  )
  const detailTitle =
    (detail && isSatKey(detail) ? satellite?.name : tracks.find((t) => t.id === detail)?.name) ??
    detail ??
    ''
  const craftStatus = craftStatusText(
    bodies.status,
    craftTracks.length,
    bodies.dataAgeSeconds,
    bodies.degraded,
  )

  // The stage's Controls and Guide buttons. The classic page lays them over the stage's corner;
  // the redesign's chrome (#288) takes them as one group, so they are built once here.
  const controlsToggle = (
    <button
      ref={controlsButton}
      type="button"
      className={`${styles.chipBtn ?? ''} ${styles.sheetToggle ?? ''}`}
      data-label-obstacle=""
      aria-expanded={sheetOpen}
      aria-controls="orrery-controls"
      onClick={() => {
        setSheetOpen((o) => !o)
      }}
    >
      {sheetOpen ? 'Close controls' : 'Controls'}
    </button>
  )
  const guideToggle = (
    <button
      ref={stageGuideButton}
      type="button"
      className={`${styles.chipBtn ?? ''} ${styles.guideToggle ?? ''}`}
      data-label-obstacle=""
      aria-expanded={guide.mode !== 'closed'}
      aria-controls="orrery-guide"
      onClick={guide.open}
    >
      Guide
    </button>
  )

  return (
    <div
      ref={root}
      className={styles.page ?? ''}
      data-orrery-page=""
      data-opening={opening ? '' : undefined}
      data-detail={studioOpen ? 'open' : flyInOn ? 'fly-in' : undefined}
    >
      <div className={styles.voiceStrip ?? ''}>
        <p className={styles.voice ?? ''}>{voice}</p>
        <p className={styles.voiceSub ?? ''}>
          Solar system in 3D · planets from JPL approximate elements, spacecraft from JPL Horizons ·
          drag to turn, pinch or scroll to zoom, right-drag or two fingers to slide
        </p>
      </div>

      <ControlRail
        corner={destination !== undefined}
        open={sheetOpen}
        guideOpen={guide.mode !== 'closed'}
        onGuide={() => {
          // On a phone the sheet would sit under the guide: close it, as choosing a preset does.
          setSheetOpen(false)
          guide.open()
        }}
        guideRef={railGuideButton}
        visibility={visibility}
        onVisibility={setVisibility}
        scale={scale}
        onScale={setScale}
        preset={preset}
        onPreset={onPreset}
        onSelect={select}
        items={items}
        craftFilter={craftFilter}
        onCraftFilter={setCraftFilter}
        craftStatus={craftStatus}
        dsnCount={craftTracks.filter((t) => dsnIds.has(t.naifId)).length}
        smallBodies={
          <SmallBodyControls
            groups={small.groups}
            onGroups={small.setGroups}
            status={small.status}
            asteroidStatus={small.asteroidStatus}
            dwarfStatus={small.dwarfStatus}
          />
        }
        nearEarth={
          <NeoControls
            filter={near.filter}
            onFilter={near.setFilter}
            shown={near.shown}
            total={near.approaches.length}
            status={near.status}
            scout={near.scout}
            sunLine={near.sunLine}
            onSunLine={near.setSunLine}
            onSelect={select}
          />
        }
        earthOrbit={
          <SatControls
            toggles={satToggles}
            onToggles={setSatToggles}
            status={satState ? satStatusText(satState) : 'Loading…'}
            boxscore={spaceTrack?.boxscore}
            reentriesThisWeek={reentries.length}
            browse={{
              field: renderer && satState ? renderer.satField() : null,
              groups: satState?.groups ?? NO_GROUP_STATES,
              reentries,
              reentryNames: spaceTrack?.names ?? NO_NAMES,
              reentriesAvailable: spaceTrack?.tip != null,
              onChoose: select,
              onOpenOrbit: openOrbit,
            }}
          />
        }
      />

      <section
        ref={stage}
        className={styles.stage ?? ''}
        aria-label="Orrery"
        data-orrery-stage=""
        // A ship flight hides the labels: a focused one hands its focus here, so a keyboard
        // visitor keeps their place (#279). Only the ship style has labels vanish mid-view.
        tabIndex={flightStyle === 'ship' ? -1 : undefined}
        data-guide={guide.mode}
        data-detail={studioOpen ? 'open' : flyInOn ? 'fly-in' : undefined}
        style={{ '--guide-bar-h': `${String(barHeight)}px` } as CSSProperties}
      >
        <div
          ref={host}
          className={styles.canvasHost ?? ''}
          data-orrery-mode={failed || contextGone ? 'unavailable' : renderer ? 'webgl' : 'loading'}
        />
        {/* The redesign's corner block comes first in the document, so Tab reaches Find, Following,
            Controls, Guide and About before the fifteen or so label buttons below it (#344); it
            sits over them by its own z-index. The classic page keeps its controls where they were. */}
        {destination && (
          <destination.Chrome
            find={<SearchBox items={items} onSelect={select} />}
            actions={
              <>
                {controlsToggle}
                {guideToggle}
              </>
            }
            items={items}
            simMs={sim}
            realTime={realTime}
            selected={selected}
            renderer={renderer}
          />
        )}
        <div
          ref={labelsLayer}
          className={styles.labels ?? ''}
          aria-label="Bodies"
          role="group"
          data-orrery-labels=""
        >
          <span
            ref={ringLabel}
            hidden
            className={styles.ringLabel ?? ''}
            title="Approximate: the heliopause is neither a sphere nor fixed. NASA/JPL date Voyager 1's crossing to Aug. 25, 2012; JPL Horizons puts it 121.6 au from the Sun that day."
          >
            {HELIOPAUSE_LABEL}
          </span>
          {craftTracks.map((t) => (
            <span
              key={`ring-${t.id}`}
              hidden
              aria-hidden="true"
              className={styles.dsnRing ?? ''}
              ref={(el) => {
                if (el) ringNodes.current.set(t.id, el)
                else ringNodes.current.delete(t.id)
              }}
            />
          ))}
          {(['Sun', ...PLANETS] as string[]).map((name) => (
            <button
              key={name}
              type="button"
              hidden
              ref={(el) => {
                if (el) labelNodes.current.set(name, el)
                else labelNodes.current.delete(name)
              }}
              className={styles.label ?? ''}
              aria-pressed={selected === name}
              onClick={() => {
                select(name)
              }}
            >
              {name}
            </button>
          ))}
          {craftTracks.map((t) => (
            <button
              key={t.id}
              type="button"
              hidden
              data-kind="craft"
              data-dsn={dsnIds.has(t.naifId) ? 'contact' : undefined}
              ref={(el) => {
                if (el) labelNodes.current.set(t.id, el)
                else labelNodes.current.delete(t.id)
              }}
              className={`${styles.label ?? ''} ${styles.craftLabel ?? ''}`}
              aria-pressed={selected === t.id}
              onClick={() => {
                select(t.id)
              }}
            >
              {t.name}
              <span data-rim-distance="" />
            </button>
          ))}
          {near.approaches.map((a) => (
            <button
              key={a.id}
              type="button"
              hidden
              data-kind="asteroid"
              data-pha={a.pha}
              ref={(el) => {
                if (el) labelNodes.current.set(a.id, el)
                else labelNodes.current.delete(a.id)
              }}
              className={`${styles.label ?? ''} ${styles.asteroidLabel ?? ''}`}
              aria-pressed={selected === a.id}
              onClick={() => {
                select(a.id)
              }}
            >
              {catalog.find((i) => i.key === a.id)?.label ?? a.des}
            </button>
          ))}
          <button
            type="button"
            hidden
            data-kind="marker"
            ref={(el) => {
              if (el) labelNodes.current.set(L1_KEY, el)
              else labelNodes.current.delete(L1_KEY)
            }}
            className={`${styles.label ?? ''} ${styles.markerLabel ?? ''}`}
            aria-pressed={selected === L1_KEY}
            onClick={() => {
              select(L1_KEY)
            }}
          >
            L1
            {near.wind?.speed != null ? ` · ${String(Math.round(near.wind.speed))} km/s` : ''}
          </button>
          {satellite && (
            <button
              key={satellite.key}
              type="button"
              hidden
              data-kind="satellite"
              ref={(el) => {
                if (el) labelNodes.current.set(satellite.key, el)
                else labelNodes.current.delete(satellite.key)
              }}
              className={`${styles.label ?? ''} ${styles.moonLabel ?? ''}`}
              aria-pressed
              onClick={() => {
                select(satellite.key)
              }}
            >
              {satellite.name}
            </button>
          )}
          {reentries.map((r) => {
            const key = reentryKey(r.noradId)
            const name = spaceTrack?.names[r.noradId] ?? `NORAD ${r.noradId}`
            return (
              <button
                key={key}
                type="button"
                hidden
                data-kind="reentry"
                ref={(el) => {
                  if (el) labelNodes.current.set(key, el)
                  else labelNodes.current.delete(key)
                }}
                title={`${name}: predicted down ${reentryBrief(r)} (Space-Track.org)`}
                className={`${styles.label ?? ''} ${styles.reentryLabel ?? ''}`}
                onClick={() => {
                  select(satKey(r.noradId))
                }}
              >
                <span data-core>{name}</span>
                <span data-wide>{` · down ${reentryBrief(r)} · Space-Track.org`}</span>
              </button>
            )
          })}
          {lookup.key && (
            <button
              key={lookup.key}
              type="button"
              hidden
              data-kind="lookup"
              ref={(el) => {
                const k = lookup.key ?? ''
                if (el) labelNodes.current.set(k, el)
                else labelNodes.current.delete(k)
              }}
              className={`${styles.label ?? ''} ${styles.lookupLabel ?? ''}`}
              aria-pressed={selected === lookup.key}
              onClick={() => {
                if (lookup.key) select(lookup.key)
              }}
            >
              {lookup.label}
            </button>
          )}
          {small.entries.map((e) => (
            <button
              key={e.key}
              type="button"
              hidden
              data-kind="smallbody"
              ref={(el) => {
                if (el) labelNodes.current.set(e.key, el)
                else labelNodes.current.delete(e.key)
              }}
              className={`${styles.label ?? ''} ${LABEL_CLASS[e.group] ?? ''}`}
              aria-pressed={selected === e.key}
              onClick={() => {
                select(e.key)
              }}
            >
              {e.label}
            </button>
          ))}
          {moons.map((m) => (
            <button
              key={m.key}
              type="button"
              hidden
              data-kind="moon"
              ref={(el) => {
                if (el) labelNodes.current.set(m.key, el)
                else labelNodes.current.delete(m.key)
              }}
              className={`${styles.label ?? ''} ${styles.moonLabel ?? ''}`}
              aria-pressed={selected === m.key}
              onClick={() => {
                select(m.key)
              }}
            >
              {m.name}
            </button>
          ))}
        </div>
        <p
          className={styles.badge ?? ''}
          data-orrery-badge={destination ? '' : undefined}
          data-label-obstacle=""
          data-fly-badge={flyTrue ? '' : undefined}
        >
          {flyTrue
            ? 'TRUE SCALE'
            : scale === 'proportional'
              ? 'SIZES NOT TO SCALE'
              : 'NOT TO SCALE'}
        </p>
        <div
          ref={noticesRef}
          className={styles.notices ?? ''}
          data-orrery-notices={destination ? '' : undefined}
        >
          {failed && (
            <p className={styles.notice ?? ''} role="status">
              The 3D view needs WebGL, which this browser could not start. Reload to try again.
            </p>
          )}
          {!failed && contextGone && (
            <p className={styles.notice ?? ''} role="status">
              The 3D view lost its graphics: the browser took them back, which phones do in the
              background.{' '}
              {canRestart() ? (
                <button type="button" className={styles.chipBtn ?? ''} onClick={restart}>
                  Restart the 3D view
                </button>
              ) : (
                'It has lost them several times, so it stays off. Reload to try again.'
              )}
            </p>
          )}
          {!failed && (outOfRange.outOfRange || outOfRange.table === 2) && (
            <p className={styles.notice ?? ''} role="status">
              {outOfRange.outOfRange
                ? 'Outside 3000 BC – 3000 AD: no JPL table is valid, so positions are rough.'
                : 'Outside 1800–2050: using JPL’s long-window table (Table 2), a little less precise.'}
            </p>
          )}
          {!failed && noData && (
            <p className={styles.notice ?? ''} role="status" data-orrery-nodata="">
              {noData}
            </p>
          )}
          {!failed && dwarfHidden && (
            <p className={styles.notice ?? ''} role="status" data-orrery-dwarf-notice="">
              {dwarfHidden}
            </p>
          )}
          {!failed && satHidden && (
            <p className={styles.notice ?? ''} role="status" data-orrery-sat-notice="">
              {satHidden}
            </p>
          )}
        </div>
        {!destination && (
          <>
            {controlsToggle}
            {guideToggle}
          </>
        )}
        {guide.chipVisible && guide.mode === 'closed' && !flyInOn && (
          <GuideChip onOpen={guide.open} onDismiss={guide.dismissChip} />
        )}
        {guide.mode !== 'closed' && (
          <Suspense fallback={null}>
            <OrreryGuide
              mode={guide.mode}
              shown={guide.shown}
              onShow={guide.show}
              onPlay={playAt}
              onExpand={guide.expand}
              onClose={guide.close}
              onBarHeight={setBarHeight}
              corner={destination !== undefined}
            />
          </Suspense>
        )}
        {flyInOn && renderer && (
          <FlyInOverlay
            ref={flyOverlay}
            descriptor={detailDescriptor}
            title={detailTitle}
            omitted={flyOmitted}
            onBack={backToOrrery}
            onNudge={(dAzimuth, dPolar, zoom) => {
              renderer.nudgeCamera(dAzimuth, dPolar, zoom)
            }}
          />
        )}
        {studioOpen &&
          (DetailViewComponent ? (
            // eslint-disable-next-line react-hooks/static-components -- see above
            <DetailViewComponent
              key={detail}
              descriptor={detailDescriptor}
              title={detailTitle}
              reducedMotion={reducedMotion}
              onClose={(cause) => {
                if (cause === 'user') backToOrrery()
                else closeDetail()
              }}
              onStats={reportDetailStats}
            />
          ) : (
            <DetailLoading onClose={backToOrrery} />
          ))}
        {selected && (
          <Inspector
            ref={inspectorRef}
            frame={destination?.Frame}
            body={selected}
            simMs={sim}
            tracks={tracks}
            dsn={dsn}
            sun={sun}
            moons={moons}
            neo={near.neo}
            wind={near.wind}
            cme={near.cme}
            satellite={satellite}
            lookup={lookup}
            onRemoveLookup={useLookupStore.getState().clear}
            smallBody={small.find(selected)}
            discos={discos}
            reentries={reentries}
            satCatalog={satCatalog}
            lookCloser={
              lookDescriptor
                ? {
                    onOpen: () => {
                      openDetail(selected)
                    },
                    open: detailOpen,
                    controls: detailOpen ? DETAIL_VIEW_ID : undefined,
                  }
                : undefined
            }
            lookCloserRef={lookCloserRef}
            sceneModel={sceneModel(lookDescriptor)}
            facts={
              detailOpen
                ? {
                    open: factsOpen,
                    onToggle: () => {
                      setFactsOpen((open) => !open)
                    },
                  }
                : undefined
            }
            onClose={() => {
              setSelected(null)
            }}
          />
        )}
        {destination && satPanel && (
          <destination.Address
            sats={satPanel}
            approaches={near.approaches}
            selected={selected}
            select={select}
            clear={clearSelection}
            home={flyHome}
            step={(place, satOpened) => stepFocus(focusResolver, place, satOpened)}
            ready={renderer !== null}
            renderer={renderer}
          />
        )}
        <TimeBar />
      </section>
    </div>
  )
}
