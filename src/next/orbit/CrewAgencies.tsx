import { PanelState } from '@/components/ui/PanelState'
import { usePeopleInSpace } from '@/hooks/usePeopleInSpace'
import { panelView } from '@/lib/panelView'

import styles from '../earth/earth.module.css'
import { agencyCounts } from './crew'

/**
 * How many of the people in space belong to each agency (#284). The console's panel shows each
 * person's country and days in space but not their agency, which the feed carries.
 */
export function CrewAgencies() {
  const view = panelView(usePeopleInSpace(), 'people-in-space')
  if (view.kind === 'loading') return <PanelState kind="loading" />
  if (view.kind === 'unavailable') return null // the panel above already says so
  const counts = agencyCounts(view.data.people)
  if (counts.length === 0) return null
  return (
    <section className={styles.section ?? ''} aria-label="People in space by agency">
      <h3 className={styles.sectionHead ?? ''}>By agency</h3>
      <dl className={styles.facts ?? ''}>
        {counts.map((c) => (
          <div key={c.agency}>
            <dt>{c.agency}</dt>
            <dd>{c.count}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
