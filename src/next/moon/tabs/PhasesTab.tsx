import { useNow } from '@/hooks/useNow'
import { formatPhaseTime, nextPhases } from '@/lib/moonPhases'

import { useExpanded } from '../../destination/destinationStore'
import { MOON_KEY } from '../../destination/placeKeys'
import earth from '../../earth/earth.module.css'

/** One lunation of principal phases beside the panel, three in Expand. */
const PHASES = 4
const PHASES_EXPANDED = 12
const DAY_MS = 86_400_000

const NOW_REFRESH_MS = 60_000

const days = (ms: number, now: number) => {
  const d = Math.round((ms - now) / DAY_MS)
  return d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${String(d)} days`
}

/**
 * Next phases (#286): the new moon, first quarter, full moon and last quarter to come, each at the
 * visitor's own day and time. Worked out from Meeus's algorithm (`moonPhases.ts`), not fetched:
 * USNO's service names only the closest phase, and this list keeps working when it does not
 * answer. Expand lists twelve, three months' worth.
 */
export function PhasesTab() {
  const expanded = useExpanded(MOON_KEY)
  const now = useNow(NOW_REFRESH_MS).getTime()
  const phases = nextPhases(now, expanded ? PHASES_EXPANDED : PHASES)
  return (
    <div className={earth.tab ?? ''}>
      <section className={earth.section ?? ''} aria-label="Next phases">
        <h3 className={earth.sectionHead ?? ''}>Next phases</h3>
        <ol className={earth.list ?? ''}>
          {phases.map((p) => (
            <li key={p.ms} className={earth.row ?? ''}>
              <span className={earth.rowText ?? ''}>{p.phase}</span>
              <span className={earth.rowText ?? ''}>{formatPhaseTime(p.ms)}</span>
              <span className={earth.rowMeta ?? ''}>{days(p.ms, now)}</span>
            </li>
          ))}
        </ol>
      </section>
      <p className={earth.source ?? ''}>
        Worked out from Meeus’s Astronomical Algorithms, good to a minute or two, at your own day
        and time.
      </p>
    </div>
  )
}
