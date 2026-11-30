import { useState } from 'react'

import { DataAge } from '@/components/ui/DataAge'
import { GlassPanel } from '@/components/ui/GlassPanel'
import { PanelState } from '@/components/ui/PanelState'
import { useNeo } from '@/hooks/useNeo'
import { useScrollMore } from '@/hooks/useScrollMore'
import { formatDiameter, formatKm, formatLunarDistance, formatVelocity } from '@/lib/format'
import { STATUS_HEX } from '@/lib/palette'
import { panelView } from '@/lib/panelView'
import type { NeoObject } from '@/schemas/neo'

import styles from './asteroid-table.module.css'

/** The rows the console shows; Expand in the redesign shows every one. */
const CONSOLE_ROWS = 12

type SortKey = 'missKm' | 'velocity' | 'diameter' | 'hazardous'
type SortDir = 'asc' | 'desc'

interface FlatNeo {
  id: string
  name: string
  isHazardous: boolean
  date: string
  missKm: number
  missLd: number
  velocityKps: number
  diameterMin: number
  diameterMax: number
}

function flattenNeos(record: Record<string, NeoObject[]>): FlatNeo[] {
  const all: FlatNeo[] = []
  for (const dateNeos of Object.values(record)) {
    for (const neo of dateNeos) {
      const approach = neo.close_approach_data[0]
      if (!approach) continue
      all.push({
        id: neo.id,
        name: neo.name,
        isHazardous: neo.is_potentially_hazardous_asteroid,
        date: approach.close_approach_date,
        missKm: parseFloat(approach.miss_distance.kilometers) || Infinity,
        missLd: parseFloat(approach.miss_distance.lunar) || Infinity,
        velocityKps: parseFloat(approach.relative_velocity.kilometers_per_second) || 0,
        diameterMin: neo.estimated_diameter.kilometers.estimated_diameter_min,
        diameterMax: neo.estimated_diameter.kilometers.estimated_diameter_max,
      })
    }
  }
  return all
}

/** Ascending sort value per column; hazardous objects sort first. */
const SORT_VALUE: Record<SortKey, (n: FlatNeo) => number> = {
  missKm: (n) => n.missKm,
  velocity: (n) => n.velocityKps,
  diameter: (n) => (n.diameterMin + n.diameterMax) / 2,
  hazardous: (n) => (n.isHazardous ? 0 : 1),
}

function sortNeos(neos: FlatNeo[], key: SortKey, dir: SortDir): FlatNeo[] {
  const value = SORT_VALUE[key]
  return [...neos].sort((a, b) => {
    const diff = value(a) - value(b)
    return dir === 'asc' ? diff : -diff
  })
}

interface LunarScaleProps {
  missLd: number
  maxLd: number
  hazard: boolean
}

/**
 * Tiny shared-scale rail: Earth at 0, a Moon tick at 1 lunar distance, and a dot
 * for the asteroid's closest approach — so "how close" reads at a glance. All rows
 * share `maxLd` so bars are directly comparable.
 */
function LunarScale({ missLd, maxLd, hazard }: LunarScaleProps) {
  const W = 120
  const H = 12
  const y = H / 2
  const moonX = Math.min(1, 1 / maxLd) * W
  const beyond = missLd > maxLd
  const astX = Math.min(1, missLd / maxLd) * W
  // Hazard is the watch step of the status scale; a plain approach is telemetry.
  const dotColor = hazard ? STATUS_HEX.watch : 'var(--signal)'

  return (
    <svg
      className={styles.scale ?? ''}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${missLd.toFixed(1)} lunar distances`}
      preserveAspectRatio="none"
    >
      <line x1={0} x2={W} y1={y} y2={y} stroke="var(--plate-edge)" strokeWidth={1} />
      <circle cx={2} cy={y} r={2.5} fill="var(--signal-2)" />
      <line
        x1={moonX}
        x2={moonX}
        y1={y - 3}
        y2={y + 3}
        stroke="var(--bone-faint)"
        strokeWidth={1}
      />
      <circle
        cx={beyond ? W - 1 : astX}
        cy={y}
        r={2.5}
        fill={dotColor}
        opacity={beyond ? 0.5 : 1}
      />
    </svg>
  )
}

interface SortableThProps {
  label: string
  sortKey: SortKey
  current: SortKey
  dir: SortDir
  align?: 'left' | 'right' | 'center'
  onSort: (key: SortKey) => void
}

function SortableTh({ label, sortKey, current, dir, align = 'left', onSort }: SortableThProps) {
  const active = current === sortKey
  const ariaSort = active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'
  const thClass = [
    styles.th ?? '',
    align === 'right' ? (styles.thRight ?? '') : '',
    align === 'center' ? (styles.thCenter ?? '') : '',
    styles.thSortable ?? '',
    active ? (styles.thActive ?? '') : '',
  ]
    .filter(Boolean)
    .join(' ')

  // A real button inside the header: a focusable th has no role, so screen readers
  // never announced it as actionable. aria-sort stays on the th, where it belongs.
  return (
    <th scope="col" className={thClass} aria-sort={ariaSort}>
      <button
        type="button"
        className={styles.sortBtn ?? ''}
        onClick={() => {
          onSort(sortKey)
        }}
      >
        {label}
        <span className={styles.sortIcon ?? ''} aria-hidden="true">
          {active ? (dir === 'asc' ? ' ↑' : ' ↓') : ' ↕'}
        </span>
      </button>
    </th>
  )
}

/** `all`: every close approach NeoWs lists for the week, not the 12 the console shows (#286). */
export function AsteroidTable({ all = false }: { all?: boolean } = {}) {
  const view = panelView(useNeo(), 'neo')
  const [sortKey, setSortKey] = useState<SortKey>('missKm')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [scrollRef, hasMore, onScroll] = useScrollMore<HTMLDivElement>(view.kind)

  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir(key === 'hazardous' ? 'desc' : 'asc')
    }
  }

  const renderContent = () => {
    if (view.kind === 'loading') {
      return <PanelState kind="loading" />
    }

    if (view.kind === 'unavailable') {
      return <PanelState kind="unavailable" detail="NASA NeoWs is not answering" />
    }

    const raw = flattenNeos(view.data.near_earth_objects)
    const sorted = sortNeos(raw, sortKey, sortDir)
    const neos = all ? sorted : sorted.slice(0, CONSOLE_ROWS)

    if (neos.length === 0) {
      return <PanelState kind="empty" detail="No close approaches in the next 7 days" />
    }

    // Shared domain for the lunar-distance rails: at least 5 LD, capped at 40.
    const finiteLds = neos.map((n) => n.missLd).filter((d) => isFinite(d))
    const maxLd = Math.min(40, Math.max(5, ...finiteLds))

    return (
      <table className={styles.table ?? ''}>
        <caption className={styles.caption ?? ''}>Near-Earth Objects · Next 7 days</caption>
        <thead>
          <tr>
            <th scope="col" className={styles.th ?? ''}>
              Name
            </th>
            <th scope="col" className={styles.th ?? ''}>
              Date
            </th>
            <SortableTh
              label="Miss Distance"
              sortKey="missKm"
              current={sortKey}
              dir={sortDir}
              align="right"
              onSort={handleSort}
            />
            <SortableTh
              label="Velocity"
              sortKey="velocity"
              current={sortKey}
              dir={sortDir}
              align="right"
              onSort={handleSort}
            />
            <SortableTh
              label="Diameter"
              sortKey="diameter"
              current={sortKey}
              dir={sortDir}
              align="right"
              onSort={handleSort}
            />
            <SortableTh
              label="⚠"
              sortKey="hazardous"
              current={sortKey}
              dir={sortDir}
              align="center"
              onSort={handleSort}
            />
          </tr>
        </thead>
        <tbody>
          {neos.map((neo) => (
            <tr key={neo.id}>
              <td
                className={`${styles.td ?? ''} ${neo.isHazardous ? (styles.nameHazard ?? '') : (styles.nameNormal ?? '')}`}
              >
                {neo.name.replace(/[()]/g, '')}
              </td>
              <td className={styles.td ?? ''}>{neo.date}</td>
              <td className={`${styles.td ?? ''} ${styles.tdRight ?? ''} ${styles.missKm ?? ''}`}>
                {formatKm(neo.missKm)}
                <span className={styles.missLd ?? ''}>{formatLunarDistance(neo.missLd)}</span>
                {isFinite(neo.missLd) && (
                  <LunarScale missLd={neo.missLd} maxLd={maxLd} hazard={neo.isHazardous} />
                )}
              </td>
              <td className={`${styles.td ?? ''} ${styles.tdRight ?? ''}`}>
                {formatVelocity(neo.velocityKps)}
              </td>
              <td className={`${styles.td ?? ''} ${styles.tdRight ?? ''}`}>
                {formatDiameter(neo.diameterMin, neo.diameterMax)}
              </td>
              <td className={`${styles.td ?? ''} ${styles.tdCenter ?? ''}`}>
                {neo.isHazardous && (
                  <span className={styles.hazardIcon ?? ''} aria-label="Potentially hazardous">
                    ⚠
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  return (
    <GlassPanel variant="panel" label="Close Approaches · 7 days" breathe>
      {view.kind === 'ready' && <DataAge {...view.age} />}
      <div
        ref={scrollRef}
        className={styles.asteroidTable ?? ''}
        role="region"
        aria-label="Close approaches table"
        // A sideways-scrolling region must be reachable by keyboard (#227).
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrollable region must be keyboard-reachable
        tabIndex={0}
        data-more={hasMore ? 'true' : 'false'}
        onScroll={onScroll}
      >
        {renderContent()}
      </div>
    </GlassPanel>
  )
}
