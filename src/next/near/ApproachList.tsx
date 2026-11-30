import earth from '../earth/earth.module.css'
import {
  APPROACH_ROWS,
  approachName,
  approachUtc,
  byMissDistance,
  canFlyTo,
  lunarDistance,
} from './approachRows'
import own from './near.module.css'
import { useNear } from './nearStore'

interface ApproachListProps {
  /** Expand: every approach, not the six closest. */
  all: boolean
}

/**
 * The orrery's close approaches (#286): the objects JPL's CAD lists for the fortnight, each placed
 * by Horizons and drawn round Earth. Closest first; a row is a button that flies to that object, as
 * choosing it in the orrery does. An object Horizons could not place is listed and cannot be chosen.
 * The page hands the data over (`useNearSync`); this fetches nothing.
 */
export function ApproachList({ all }: ApproachListProps) {
  const approaches = useNear((s) => s.approaches)
  const select = useNear((s) => s.select)
  if (approaches.length === 0) return null
  const rows = byMissDistance(approaches)
  const shown = all ? rows : rows.slice(0, APPROACH_ROWS)
  return (
    <section className={earth.section ?? ''} aria-label="Close approaches in the orrery">
      <h3 className={earth.sectionHead ?? ''}>In the orrery · closest first</h3>
      <ul className={earth.list ?? ''}>
        {shown.map((a) => (
          <li key={a.id} className={earth.row ?? ''}>
            <button
              type="button"
              className={own.pick ?? ''}
              disabled={!canFlyTo(a) || select === null}
              onClick={() => {
                select?.(a.id)
              }}
            >
              {approachName(a)}
            </button>
            <span className={earth.rowText ?? ''}>{approachUtc(a.closeApproach.date)}</span>
            <span className={earth.rowMeta ?? ''}>
              {lunarDistance(a.closeApproach.distAu)} LD{a.pha ? ' · hazardous class' : ''}
            </span>
          </li>
        ))}
      </ul>
      {!all && approaches.length > APPROACH_ROWS && (
        <p className={earth.source ?? ''}>
          {String(approaches.length - APPROACH_ROWS)} more in Expand. 1 LD is the Moon’s distance.
        </p>
      )}
    </section>
  )
}
