import { type ComponentType, type ReactNode, type Ref, useId } from 'react'

import { Label } from '@/components/ui/Label'
import { Readout } from '@/components/ui/Readout'
import type { DsnLink } from '@/lib/dsn'
import { formatLightTime, jdFromDate, PLANETS } from '@/lib/orrery'
import { shortName } from '@/lib/orrery/asteroids'
import { type BodyName, describePlanet, ORRERY_BODIES } from '@/lib/orrery/bodies'
import { describeCraft } from '@/lib/orrery/craftState'
import { entryState, type OrreryEntry } from '@/lib/orrery/dwarfView'
import { isLookupKey } from '@/lib/orrery/lookupTrack'
import type { ModelDescriptor } from '@/lib/orrery/modelDescriptor'
import type { MoonBody } from '@/lib/orrery/moonState'
import { isSatKey } from '@/lib/orrery/satView'
import type { SatcatEntry } from '@/lib/spacetrack'
import type { OrreryTrack } from '@/schemas/orreryBodies'
import type { OrreryNeo } from '@/schemas/orreryNeo'
import type { Discos, Reentry } from '@/schemas/spaceTrack'

import { L1_KEY } from './catalog'
import {
  approachContext,
  craftContext,
  L1_CONTEXT,
  moonContext,
  planetContext,
  smallBodyContext,
} from './contextLine'
import { CraftFacts } from './CraftFacts'
import { Distance } from './Distance'
import { DwarfFacts } from './DwarfFacts'
import { DwarfMoonFacts } from './DwarfMoonFacts'
import { ImageryFacts } from './ImageryFacts'
import { LookupFacts } from './LookupFacts'
import { MoonFacts } from './MoonFacts'
import { AsteroidFacts, type L1Cme, L1Facts, type L1Wind, ScoutFacts } from './NearFacts'
import styles from './orrery.module.css'
import { SatFacts } from './SatFacts'
import { formatSimUtc } from './simDate'
import { SmallBodyFacts } from './SmallBodyFacts'
import { Term } from './Term'
import type { SatInfo } from './three/OrreryRenderer'
import type { SunImageState } from './three/sunImage'
import type { LookupView } from './useLookupTrack'

/** The "Look closer" button (#203): the page passes it only for an object with a model. */
export interface LookCloser {
  onOpen: () => void
  /** The detail view is open on this object. */
  open: boolean
  /** The id of the view the button opens, while it exists (aria-controls). */
  controls?: string | undefined
}

function LookCloserButton({
  lookCloser,
  buttonRef,
}: {
  lookCloser: LookCloser | undefined
  buttonRef: Ref<HTMLButtonElement> | undefined
}) {
  if (!lookCloser) return null
  return (
    <button
      ref={buttonRef}
      type="button"
      className={`${styles.chipBtn ?? ''} ${styles.lookCloser ?? ''}`}
      aria-expanded={lookCloser.open}
      aria-controls={lookCloser.controls}
      onClick={lookCloser.onOpen}
    >
      Look closer
    </button>
  )
}

/**
 * The "Facts" toggle (#205): while Look closer is open on a phone, the sheet folds to its
 * header row and this button opens it. The page passes it only while the view is open; the
 * button shows only under 900px.
 */
export interface FactsToggle {
  /** The facts are showing (the sheet is expanded). */
  open: boolean
  onToggle: () => void
}

const factsState = (facts: FactsToggle | undefined) =>
  facts ? (facts.open ? 'open' : 'collapsed') : undefined

function FactsButton({
  facts,
  controls,
}: {
  facts: FactsToggle | undefined
  /** The id of the region the button folds: the sheet's body, under the header row. */
  controls: string
}) {
  if (!facts) return null
  return (
    <button
      type="button"
      className={`${styles.chipBtn ?? ''} ${styles.factsToggle ?? ''}`}
      aria-expanded={facts.open}
      aria-controls={controls}
      onClick={facts.onToggle}
    >
      Facts
    </button>
  )
}

export interface InspectorProps {
  /** The page measures the drawer to keep the focused body out from under it. */
  ref?: Ref<HTMLElement> | undefined
  /** A planet's name, 'Sun', or a craft or Moon id (`naif:-31`). */
  body: string
  simMs: number
  onClose: () => void
  /** Craft, Earth and Moon from /api/orrery-bodies (#93). */
  tracks?: readonly OrreryTrack[] | undefined
  /** Craft DSN is talking to now, by NAIF id. */
  dsn?: ReadonlyMap<string, DsnLink> | undefined
  /** The live Sun image's state (#105). */
  sun?: SunImageState | undefined
  /** Drawn moons (#107), Earth's Moon among them. */
  moons?: readonly MoonBody[] | undefined
  /** Close approaches, Scout and ESA (#92). */
  neo?: OrreryNeo | null | undefined
  /** The solar wind at L1 and the CME forecast, for the L1 marker (#92). */
  wind?: L1Wind | null | undefined
  cme?: L1Cme | null | undefined
  /** The chosen satellite's details (#98), or null while its group loads. */
  satellite?: SatInfo | null | undefined
  /** An object looked up at JPL and shown (#145), and how to remove it. */
  lookup?: LookupView | undefined
  onRemoveLookup?: (() => void) | undefined
  /** ESA DISCOS facts for craft and some satellites (#101). */
  discos?: Discos | null | undefined
  /** Space-Track's re-entry predictions (#101). */
  reentries?: readonly Reentry[] | undefined
  /** The chosen satellite's Space-Track catalogue entry, once its shard loads (#101). */
  satCatalog?: SatcatEntry | null | undefined
  /** Present when this object has a 3D model to look at (#203). */
  lookCloser?: LookCloser | undefined
  /** The button's ref, so the page can return focus to it when the view closes. */
  lookCloserRef?: Ref<HTMLButtonElement> | undefined
  /** The model the scene draws for the chosen satellite, if it has one of its own (#194). */
  sceneModel?: ModelDescriptor | undefined
  /** Present while the detail view is open: the phone sheet folds and this opens it (#205). */
  facts?: FactsToggle | undefined
  /** The selected comet, interstellar object or dwarf planet (#99), when that is what `body` names. */
  smallBody?: OrreryEntry | undefined
  /** What is drawn round the facts; today's drawer unless the redesign preview passes its own (#281). */
  frame?: InspectorFrame | undefined
}

const BODY_NAMES = new Set<string>(['Sun', ...PLANETS])
const isBodyName = (key: string): key is BodyName => BODY_NAMES.has(key)

/** The drawer's class names (`orrery.module.css`). */
export interface InspectorClasses {
  inspector: string
  head: string
  title: string
  body: string
  button: string
}

const CLASSES: InspectorClasses = {
  inspector: styles.inspector ?? '',
  head: styles.inspectorHead ?? '',
  title: styles.inspectorTitle ?? '',
  body: styles.inspectorBody ?? '',
  button: styles.chipBtn ?? '',
}

/** What a frame is given to draw round the facts (#281): the title, the buttons and the body. */
export interface InspectorFrameProps {
  /** The page measures the frame to keep the focused body out from under it. */
  ref?: Ref<HTMLElement> | undefined
  title: string
  headingId: string
  /** The id the Facts toggle points at: the element holding the body. */
  bodyId: string
  /** The Facts toggle, or null when the detail view is not open. */
  factsButton: ReactNode
  factsState: 'open' | 'collapsed' | undefined
  /** One line of context under the name: what the object is, and where it is. The redesign's frame draws it. */
  context?: string | undefined
  /** The scene key of the chosen object. */
  objectKey: string
  /**
   * The drawer's own class names, so a frame in another chunk wears them without importing the
   * page's stylesheet (which would split it into a chunk the classic page also loads, #281).
   */
  classes: InspectorClasses
  onClose: () => void
  children: ReactNode
}

export type InspectorFrame = ComponentType<InspectorFrameProps>

/** Today's frame: a titled aside with a Close button, round the facts. */
function ClassicFrame({
  ref,
  title,
  headingId,
  bodyId,
  factsButton,
  factsState: state,
  onClose,
  children,
}: InspectorFrameProps) {
  return (
    <aside
      ref={ref}
      className={styles.inspector ?? ''}
      aria-labelledby={headingId}
      data-facts={state}
    >
      <div className={styles.inspectorHead ?? ''}>
        <h2 id={headingId} className={styles.inspectorTitle ?? ''}>
          {title}
        </h2>
        {factsButton}
        <button type="button" className={styles.chipBtn ?? ''} onClick={onClose}>
          Close
        </button>
      </div>
      <div id={bodyId} className={styles.inspectorBody ?? ''}>
        {children}
      </div>
    </aside>
  )
}

/**
 * What the orrery knows about the selected body (#91; spec Parts 10 and 16). Concise
 * first, with the state vector behind a disclosure. Planet positions are a model
 * (JPL's approximate elements), and the panel says so.
 *
 * `frame` is what is drawn round the facts. The default is today's drawer; the redesign's
 * preview passes its destination panel (#281), so the facts stay one component.
 */
export function Inspector({
  ref,
  body,
  simMs,
  onClose,
  tracks,
  dsn,
  sun,
  moons,
  neo,
  wind,
  cme,
  satellite,
  lookup,
  onRemoveLookup,
  discos,
  reentries,
  satCatalog,
  lookCloser,
  lookCloserRef,
  sceneModel,
  facts,
  smallBody,
  frame: Frame = ClassicFrame,
}: InspectorProps) {
  const headingId = useId()
  const bodyId = useId()
  const jd = jdFromDate(new Date(simMs))
  const earthTrack = tracks?.find((t) => t.naifId === '399') ?? null
  const framed = (title: string, children: ReactNode, context?: string) => (
    <Frame
      ref={ref}
      title={title}
      context={context}
      headingId={headingId}
      bodyId={bodyId}
      factsButton={<FactsButton facts={facts} controls={bodyId} />}
      factsState={factsState(facts)}
      objectKey={body}
      classes={CLASSES}
      onClose={onClose}
    >
      {children}
    </Frame>
  )
  if (smallBody && smallBody.key === body) {
    return framed(
      smallBody.label,
      smallBody.group === 'dwarfs' && smallBody.kind === 'moon' ? (
        <DwarfMoonFacts entry={smallBody} simMs={simMs} />
      ) : smallBody.group === 'dwarfs' ? (
        <DwarfFacts entry={smallBody} simMs={simMs} />
      ) : (
        <SmallBodyFacts entry={smallBody} simMs={simMs} />
      ),
      smallBody.group === 'dwarfs' && smallBody.kind === 'moon'
        ? moonContext(smallBody.parent.label)
        : smallBodyContext(smallBody.group, sunDistance(entryState(smallBody, jd))),
    )
  }
  if (isLookupKey(body)) {
    return framed(
      lookup?.object?.name ?? 'Looked up at JPL',
      <LookupFacts
        object={lookup?.object ?? null}
        trajectory={lookup?.trajectory ?? null}
        closest={lookup?.closest ?? null}
        earth={tracks?.find((t) => t.naifId === '399') ?? null}
        simMs={simMs}
        problem={lookup?.problem ?? null}
        onRetry={lookup?.gaveUp ? lookup.retry : undefined}
        loading={lookup?.loading ?? false}
        onRemove={onRemoveLookup ?? onClose}
      />,
      'Looked up at JPL Horizons',
    )
  }
  if (isSatKey(body)) {
    return framed(
      satellite?.name ?? 'Satellite',
      <>
        <LookCloserButton lookCloser={lookCloser} buttonRef={lookCloserRef} />
        {satellite ? (
          <SatFacts
            info={satellite}
            simMs={simMs}
            catalog={satCatalog}
            physical={discos?.satellites[satellite.noradId] ?? null}
            reentry={reentries?.find((r) => r.noradId === satellite.noradId) ?? null}
            sceneModel={sceneModel}
          />
        ) : (
          <p className={styles.inspectorText ?? ''} role="status">
            Loading its orbit data from CelesTrak…
          </p>
        )}
      </>,
      satellite ? `Satellite, NORAD ${satellite.noradId}` : 'Satellite',
    )
  }
  const approach = neo?.approaches.find((a) => a.id === body)
  const scout = body.startsWith('scout:')
    ? neo?.scout?.objects.find((o) => `scout:${o.objectName}` === body)
    : undefined
  const near =
    body === L1_KEY ? (
      <L1Facts wind={wind ?? null} cme={cme ?? null} />
    ) : approach && neo ? (
      <AsteroidFacts approach={approach} neo={neo} earth={earthTrack} jd={jd} simMs={simMs} />
    ) : scout ? (
      <ScoutFacts object={scout} />
    ) : null
  const nearTitle =
    body === L1_KEY ? 'L1' : approach ? shortName(approach.name) : scout ? scout.objectName : null
  const nearContext =
    body === L1_KEY
      ? L1_CONTEXT
      : approach
        ? approachContext(approach.closeApproach.distAu)
        : 'New object on JPL Scout’s watch list'
  if (near) return framed(nearTitle ?? body, near, nearContext)
  if (!isBodyName(body)) {
    const moon = moons?.find((m) => m.key === body)
    const track = tracks?.find((t) => t.id === body)
    return framed(
      moon?.name ?? track?.name ?? body,
      <>
        {track && !moon && <LookCloserButton lookCloser={lookCloser} buttonRef={lookCloserRef} />}
        {moon ? (
          <MoonFacts moon={moon} jd={jd} simMs={simMs} />
        ) : track ? (
          <CraftFacts
            track={track}
            earth={earthTrack}
            jd={jd}
            simMs={simMs}
            link={dsn?.get(track.naifId)}
            physical={discos?.craft[track.naifId] ?? null}
          />
        ) : (
          <p className={styles.inspectorText ?? ''}>Not in the current data.</p>
        )}
      </>,
      moon
        ? moonContext(moon.parent)
        : track
          ? craftContext(track, sunDistance(describeCraft(track, earthTrack, jd)))
          : undefined,
    )
  }
  const object = ORRERY_BODIES.find((b) => b.name === body)?.object

  return framed(
    body,
    <>
      <p className={styles.inspectorMeta ?? ''}>
        <Label>{object?.category === 'star' ? 'Star' : 'Planet'}</Label>{' '}
        <Label>{object?.id ?? ''}</Label>
      </p>
      {body === 'Sun' ? (
        <p className={styles.inspectorText ?? ''}>
          The origin of this view: positions are heliocentric, measured from the Sun’s centre (the
          outer planets from the solar-system barycentre, within 0.01 au of it).
        </p>
      ) : (
        <PlanetFacts body={body} jd={jd} simMs={simMs} />
      )}
      {/* Only the redesign's frame draws the night side (#296), so only it credits the map. */}
      <ImageryFacts body={body} sun={sun} nightSide={Frame !== ClassicFrame} />
    </>,
    planetContext(body, body === 'Sun' ? null : describePlanet(body, jd).sunDistanceAu),
  )
}

/** How far a state is from the Sun, au, or null with no state. */
function sunDistance(
  state: { position: { x: number; y: number; z: number } } | { sunDistanceAu: number } | null,
): number | null {
  if (state === null) return null
  if ('sunDistanceAu' in state) return state.sunDistanceAu
  return Math.hypot(state.position.x, state.position.y, state.position.z)
}

function PlanetFacts({
  body,
  jd,
  simMs,
}: {
  body: Exclude<BodyName, 'Sun'>
  jd: number
  simMs: number
}) {
  const d = describePlanet(body, jd)
  const { state } = d

  return (
    <>
      <dl className={styles.facts ?? ''}>
        <dt>From the Sun</dt>
        <dd>
          <Distance au={d.sunDistanceAu} />
        </dd>
        {d.earthDistanceAu !== null && (
          <>
            <dt>From Earth</dt>
            <dd>
              <Distance au={d.earthDistanceAu} miles />
            </dd>
            <dt>
              <Term id="light-time">Light time</Term>
            </dt>
            <dd>
              <Readout value={formatLightTime(d.lightTimeFromEarthS ?? 0)} />
            </dd>
          </>
        )}
        {d.rangeRateKmS !== null && (
          <>
            <dt>
              <Term id="range-rate">Seen from Earth</Term>
            </dt>
            <dd>
              <Readout value={Math.abs(d.rangeRateKmS).toFixed(1)} unit="km/s" />{' '}
              <Label>{d.rangeRateKmS < 0 ? 'approaching' : 'receding'}</Label>
            </dd>
          </>
        )}
        <dt>Source</dt>
        <dd className={styles.inspectorText ?? ''}>{state.sourceProvider}</dd>
        <dt>
          <Term id="ephemeris">Position type</Term>
        </dt>
        <dd className={styles.inspectorText ?? ''}>
          Kepler approximation (a model, not an observation) · confidence {state.confidence}
        </dd>
        <dt>Sample time</dt>
        <dd className={styles.inspectorText ?? ''}>{formatSimUtc(simMs)}</dd>
      </dl>
      <ul className={styles.reasons ?? ''} aria-label="Why this confidence">
        {state.confidenceReasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <details className={styles.science ?? ''}>
        <summary>Scientific data</summary>
        <dl className={styles.facts ?? ''}>
          <dt>Frame</dt>
          <dd>
            {state.referenceFrame}, centre {state.referenceCenter}
          </dd>
          <dt>Time scale</dt>
          <dd>{state.timeScale}</dd>
          <dt>Julian date</dt>
          <dd>{jd.toFixed(5)}</dd>
          <dt>Position (au)</dt>
          <dd>
            x {state.positionAu.x.toFixed(6)} · y {state.positionAu.y.toFixed(6)} · z{' '}
            {state.positionAu.z.toFixed(6)}
          </dd>
          <dt>Accuracy</dt>
          <dd>{state.accuracyDescription}</dd>
        </dl>
      </details>
    </>
  )
}
