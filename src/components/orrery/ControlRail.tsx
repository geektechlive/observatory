import type { ReactNode, Ref } from 'react'

import { SOURCES } from '@/lib/orrery/sources'

import type { CatalogItem } from './catalog'
import { FoldGroup } from './FoldGroup'
import { GoToDate } from './GoToDate'
import styles from './orrery.module.css'
import { countReadout } from './railFolds'
import { SearchBox } from './SearchBox'
import { Switch } from './Switch'
import type { CraftFilter, FocusPreset, ScaleMode, Visibility } from './three/OrreryRenderer'

const PRESETS: { id: FocusPreset; label: string }[] = [
  { id: 'sun', label: 'Sun' },
  { id: 'inner', label: 'Inner' },
  { id: 'outer', label: 'Outer' },
  { id: 'heliosphere', label: 'Heliosphere' },
  { id: 'earth', label: 'Earth–Moon' },
  { id: 'orbit', label: 'Earth orbit' },
]
/**
 * Spec Part 10's scale modes. Near Earth the Earth frame (#92) takes over on its own as you
 * zoom in, and inside geostationary orbit it is true scale, which is the Earth-orbit
 * scale the satellites (#98) are drawn at.
 */
const SCALES: { id: ScaleMode; label: string; hint: string }[] = [
  { id: 'exaggerated', label: 'Big bodies', hint: 'Log distances, enlarged bodies' },
  { id: 'log', label: 'Log distance', hint: 'Log distances, small bodies' },
  { id: 'proportional', label: 'Proportional', hint: 'True distances; bodies marked' },
]

interface ControlRailProps {
  open: boolean
  /** The guide drawer (#159): whether it is open, how to open it, and its button's ref. */
  guideOpen?: boolean | undefined
  onGuide?: (() => void) | undefined
  guideRef?: Ref<HTMLButtonElement> | undefined
  visibility: Visibility
  onVisibility: (v: Visibility) => void
  scale: ScaleMode
  onScale: (s: ScaleMode) => void
  preset: FocusPreset | null
  onPreset: (p: FocusPreset) => void
  onSelect: (key: string) => void
  /** What search can find (#93: planets, Moon and craft). */
  items?: readonly CatalogItem[] | undefined
  craftFilter?: CraftFilter | undefined
  onCraftFilter?: ((f: CraftFilter) => void) | undefined
  /** How the craft data is doing: a count once loaded, or why there is none. */
  craftStatus?: string | undefined
  /** Craft in DSN contact now. */
  dsnCount?: number | undefined
  /** The Near Earth group (#92, #273): close approaches, Scout, the Sun–Earth line. */
  nearEarth?: ReactNode
  /** The Earth orbit group (#98): the satellite switches. */
  earthOrbit?: ReactNode
  /** The Small bodies group (#99, #273): dwarf planets, comets, asteroids, interstellar. */
  smallBodies?: ReactNode
  /**
   * The redesign's corner chrome carries Find and the Guide button (#288), so the rail leaves
   * them out: two comboboxes named "Find a body" would be one too many. The classic rail is the
   * default.
   */
  corner?: boolean | undefined
}

/**
 * The orrery's controls (#91), grouped as in spec Part 19 and showing only the groups
 * that have something in them. Left rail from 900px, a bottom sheet below. Learn, Find
 * and View stay open; the layer groups fold (#273).
 */
export function ControlRail({
  open,
  guideOpen,
  onGuide,
  guideRef,
  visibility,
  onVisibility,
  scale,
  onScale,
  preset,
  onPreset,
  onSelect,
  items,
  craftFilter,
  onCraftFilter,
  craftStatus,
  dsnCount,
  nearEarth,
  earthOrbit,
  smallBodies,
  corner,
}: ControlRailProps) {
  const solarOn = [
    ...(visibility.planets ? ['Planets'] : []),
    ...(visibility.orbits ? ['Orbits'] : []),
    ...(visibility.labels ? ['Labels'] : []),
  ]
  // The DSN switch narrows the others rather than adding a layer, so it isn't counted.
  const craftOn = craftFilter
    ? [
        ...(craftFilter['deep-space'] ? ['Deep space'] : []),
        ...(craftFilter.mission ? ['Missions'] : []),
        ...(craftFilter.l1 ? ['L1 & L2 observatories'] : []),
      ]
    : []
  return (
    <div
      id="orrery-controls"
      className={styles.rail ?? ''}
      data-open={open}
      role="region"
      aria-label="Orrery controls"
    >
      {onGuide && !corner && (
        <section className={styles.group ?? ''} aria-labelledby="orrery-guide-group">
          <h2 id="orrery-guide-group" className={styles.groupTitle ?? ''}>
            Learn
          </h2>
          <button
            ref={guideRef}
            type="button"
            className={styles.chipBtn ?? ''}
            aria-expanded={guideOpen === true}
            aria-controls="orrery-guide"
            onClick={onGuide}
          >
            Guide
          </button>
        </section>
      )}

      {!corner && (
        <section className={styles.group ?? ''} aria-labelledby="orrery-find">
          <h2 id="orrery-find" className={styles.groupTitle ?? ''}>
            Find
          </h2>
          <SearchBox items={items} onSelect={onSelect} />
        </section>
      )}

      <section className={styles.group ?? ''} aria-labelledby="orrery-view">
        <h2 id="orrery-view" className={styles.groupTitle ?? ''}>
          View
        </h2>
        <div className={styles.chipRow ?? ''} role="group" aria-label="Focus">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={styles.chipBtn ?? ''}
              aria-pressed={preset === p.id}
              onClick={() => {
                onPreset(p.id)
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className={styles.chipRow ?? ''} role="group" aria-label="Scale">
          {SCALES.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={scale === s.id}
              title={s.hint}
              className={styles.rateBtn ?? ''}
              onClick={() => {
                onScale(s.id)
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </section>

      {/* On a phone the time bar has no room for it (#242); wide screens keep it there. */}
      <section
        className={`${styles.group ?? ''} ${styles.phoneOnly ?? ''}`}
        aria-labelledby="orrery-time"
      >
        <h2 id="orrery-time" className={styles.groupTitle ?? ''}>
          Time
        </h2>
        <GoToDate className={styles.dateField} />
      </section>

      <FoldGroup
        id="solar"
        title="Solar system"
        readout={countReadout(solarOn.length, 3)}
        off={solarOn.length === 0}
        onKeys={solarOn}
      >
        <Switch
          label="Planets"
          on={visibility.planets}
          onChange={(planets) => {
            onVisibility({ ...visibility, planets })
          }}
        />
        <Switch
          label="Orbits"
          on={visibility.orbits}
          onChange={(orbits) => {
            onVisibility({ ...visibility, orbits })
          }}
        />
        <Switch
          label="Labels"
          on={visibility.labels}
          onChange={(labels) => {
            onVisibility({ ...visibility, labels })
          }}
        />
      </FoldGroup>

      {craftFilter && onCraftFilter && (
        <FoldGroup
          id="craft"
          title="Spacecraft"
          readout={countReadout(craftOn.length, 3)}
          off={craftOn.length === 0}
          onKeys={craftOn}
        >
          <Switch
            label="Deep space"
            hint="Voyager 1 and 2 and New Horizons, beyond the planets"
            on={craftFilter['deep-space']}
            onChange={(on) => {
              onCraftFilter({ ...craftFilter, 'deep-space': on })
            }}
          />
          <Switch
            label="Missions"
            hint="Parker, Juno, Europa Clipper and four more"
            on={craftFilter.mission}
            onChange={(mission) => {
              onCraftFilter({ ...craftFilter, mission })
            }}
          />
          <Switch
            label="L1 & L2 observatories"
            hint="JWST, SOHO, DSCOVR, ACE and Wind"
            on={craftFilter.l1}
            onChange={(l1) => {
              onCraftFilter({ ...craftFilter, l1 })
            }}
          />
          <Switch
            label={`Only those talking to Earth now (${String(dsnCount ?? 0)})`}
            hint="Hides craft out of contact with NASA's Deep Space Network"
            on={craftFilter.dsnOnly}
            onChange={(dsnOnly) => {
              onCraftFilter({ ...craftFilter, dsnOnly })
            }}
          />
          {craftStatus && (
            <p className={styles.craftStatus ?? ''} role="status">
              {craftStatus}
            </p>
          )}
        </FoldGroup>
      )}

      {smallBodies}

      {nearEarth}

      {earthOrbit}

      <details className={styles.group ?? ''}>
        <summary className={styles.groupTitle ?? ''}>Data sources</summary>
        <ul className={styles.sources ?? ''}>
          {SOURCES.map((s) => (
            <li key={s.id} className={styles.source ?? ''}>
              <a href={s.docs} target="_blank" rel="noreferrer">
                {s.name}
              </a>
              <span className={styles.sourceNote ?? ''}>{s.gives}</span>
              {s.credit && <span className={styles.sourceCredit ?? ''}>{s.credit}</span>}
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
