import { useContext } from 'react'

import styles from '../today.module.css'
import { TodayContext } from '../todayContext'
import type { FeedItem } from '../todayFeed'

const two = (n: number) => String(n).padStart(2, '0')

function Row({ item, onPick }: { item: FeedItem; onPick: (item: FeedItem) => void }) {
  // Everything here is text: the feed's words are untrusted and React escapes them.
  return (
    <li className={styles.row ?? ''}>
      <button
        type="button"
        className={styles.pick ?? ''}
        data-kind={item.kind}
        data-hazard={item.hazard ? '' : undefined}
        data-key={item.key}
        onClick={() => {
          onPick(item)
        }}
      >
        <span className={styles.lead ?? ''} data-hazard={item.hazard ? '' : undefined}>
          {item.lead ? (
            <>
              <span className={styles.figure ?? ''}>{item.lead.value}</span>
              {item.lead.unit && <span className={styles.unit ?? ''}>{item.lead.unit}</span>}
            </>
          ) : (
            <span className={styles.tag ?? ''}>{item.tag}</span>
          )}
        </span>
        <span className={styles.words ?? ''}>
          <span className={styles.title ?? ''}>
            {item.hazard && <span className="visually-hidden">Hazard: </span>}
            {item.followed && <span className="visually-hidden">Followed: </span>}
            {item.followed && (
              <span className={styles.star ?? ''} aria-hidden="true">
                ★{' '}
              </span>
            )}
            {item.title}
          </span>
          {item.detail && <span className={styles.detail ?? ''}>{item.detail}</span>}
        </span>
      </button>
    </li>
  )
}

/**
 * Today (#287): the ranked feed of what changed, from the sources the old ticker and the console
 * voice lines read. Picking a row flies to the place it names. The sources line credits the
 * feeds, Space-Track.org included, because re-entry predictions are its data.
 */
export function TodayTab() {
  const { items: ranked, all, ready, pick, expanded } = useContext(TodayContext)
  // Expand lists every ranked item; collapsed it is the top eight (#309).
  const items = expanded ? all : ranked
  return (
    <div className={styles.today ?? ''}>
      <p className={styles.count ?? ''}>
        <span className={styles.countNumber ?? ''} data-today-count="">
          {two(items.length)}
        </span>
        <span className={styles.countLabel ?? ''}>things to look at</span>
      </p>
      <p className={styles.intro ?? ''}>Pick one and we will fly there.</p>
      {items.length > 0 ? (
        <ol className={styles.list ?? ''} aria-label="What changed">
          {items.map((item) => (
            <Row key={item.id} item={item} onPick={pick} />
          ))}
        </ol>
      ) : (
        <p className={styles.empty ?? ''} role="status">
          {ready
            ? 'Nothing new right now. The instruments are listening.'
            : 'Reading the instruments…'}
        </p>
      )}
      <p className={styles.sources ?? ''}>Live from USGS, JPL, NASA, NOAA and Space-Track.org.</p>
    </div>
  )
}
