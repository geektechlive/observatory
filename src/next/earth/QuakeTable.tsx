import { useState } from 'react'

import { DataAge } from '@/components/ui/DataAge'
import { PanelState } from '@/components/ui/PanelState'
import { useNow } from '@/hooks/useNow'
import { useQuakes } from '@/hooks/useQuakes'
import { httpsHref } from '@/lib/httpsHref'
import { panelView } from '@/lib/panelView'
import { quakeStatus } from '@/lib/severity'

import styles from './earth.module.css'
import { recentQuakes, type SortKey, SORTS } from './quakeLead'

const SHORT = 6
const EVERY_ROW = Number.POSITIVE_INFINITY
const CLOCK_TICK_MS = 60_000

const ago = (ms: number) => {
  const h = Math.floor(ms / 3_600_000)
  if (h < 1) return `${String(Math.max(1, Math.floor(ms / 60_000)))} min ago`
  return `${String(h)} h ago`
}

/**
 * Every quake of the last 24 hours with what the console's panel leaves out (#283): its depth,
 * its tsunami flag and its USGS page. Sortable by strength, depth and time. A tsunami flag is a
 * diamond and words, and strength is the number; colour only repeats them.
 */
export function QuakeTable({ all }: { all: boolean }) {
  const [sort, setSort] = useState<SortKey>('mag')
  const view = panelView(useQuakes(), 'quakes')
  const now = useNow(CLOCK_TICK_MS).getTime()
  if (view.kind === 'loading') return <PanelState kind="loading" />
  if (view.kind === 'unavailable') {
    return <PanelState kind="unavailable" detail="The USGS earthquake feed did not answer" />
  }
  const rows = recentQuakes(view.data.quakes, now, sort).slice(0, all ? EVERY_ROW : SHORT)
  return (
    <section className={styles.section ?? ''} aria-label="Quakes in the last 24 hours">
      <h3 className={styles.sectionHead ?? ''}>Quakes in the last 24 hours</h3>
      <DataAge {...view.age} />
      <div role="group" aria-label="Sort quakes by" className={styles.switches ?? ''}>
        {SORTS.map((s) => (
          <button
            key={s.key}
            type="button"
            className={styles.switch ?? ''}
            aria-pressed={sort === s.key}
            onClick={() => {
              setSort(s.key)
            }}
          >
            {s.label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <PanelState kind="empty" detail="No quakes in the last 24 hours" />
      ) : (
        <table className={styles.table ?? ''}>
          <thead>
            <tr>
              <th scope="col" className={styles.num ?? ''}>
                Mag
              </th>
              <th scope="col">Place</th>
              <th scope="col" className={styles.num ?? ''}>
                Depth
              </th>
              <th scope="col" className={styles.num ?? ''}>
                When
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((q) => {
              const href = httpsHref(q.url)
              const hazard = q.mag !== null && quakeStatus(q.mag) === 'hazard'
              return (
                <tr key={q.id}>
                  <td className={`${styles.num ?? ''} ${hazard ? (styles.hazard ?? '') : ''}`}>
                    {q.mag === null ? '?' : `M${q.mag.toFixed(1)}`}
                  </td>
                  <td>
                    {href ? (
                      <a href={href} target="_blank" rel="noreferrer">
                        {q.place}
                      </a>
                    ) : (
                      q.place
                    )}
                    {q.tsunami && (
                      <span className={styles.hazard ?? ''} data-tsunami="">
                        {' '}
                        <span aria-hidden="true">◆</span> Tsunami flag
                      </span>
                    )}
                  </td>
                  <td className={styles.num ?? ''}>
                    {q.depthKm === null ? 'unknown' : `${q.depthKm.toFixed(0)} km`}
                  </td>
                  <td className={styles.num ?? ''}>{ago(now - q.time)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
