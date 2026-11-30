import { useId, useRef, useState } from 'react'

import type { CatalogItem } from '@/components/orrery/catalog'

import { useFollow } from '../destination/followStore'
import { pickItem } from '../today/pickItem'
import styles from './chrome.module.css'
import { followLabel } from './followLabel'
import { useDismiss } from './useDismiss'

/**
 * Following (#288): the places the visitor has starred, in the order followed, kept in this
 * browser (`followStore`). Picking one flies there through the address, as a pick in the Today
 * hub does (`pickItem`): the destination address hears the change, so the list needs no handle
 * on the renderer, Back returns to where the visitor was, and the pick is a link.
 */
export function Following({ items }: { items: readonly CatalogItem[] }) {
  const keys = useFollow((s) => s.keys)
  const toggle = useFollow((s) => s.toggle)
  const [open, setOpen] = useState(false)
  const listId = useId()
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useDismiss(open, panel, button, () => {
    setOpen(false)
  })

  return (
    <div className={styles.followWrap ?? ''}>
      <button
        ref={button}
        type="button"
        className={`${styles.button ?? ''} ${styles.following ?? ''}`}
        data-label-obstacle=""
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setOpen((o) => !o)
        }}
      >
        <span aria-hidden="true">{keys.length > 0 ? '★' : '☆'}</span>
        <span className={styles.followWord ?? ''}>Following</span>
        <span className={styles.count ?? ''}>{keys.length}</span>
      </button>
      {open && (
        <div
          ref={panel}
          id={listId}
          className={styles.followPanel ?? ''}
          role="region"
          aria-label="Following"
          data-label-obstacle=""
        >
          {keys.length === 0 ? (
            <p className={styles.empty ?? ''}>
              Nothing followed yet. Open a place and press its star, and it will be here.
            </p>
          ) : (
            <ul className={styles.followList ?? ''}>
              {keys.map((key) => {
                const label = followLabel(key, items)
                return (
                  <li key={key} className={styles.followRow ?? ''}>
                    <button
                      type="button"
                      className={styles.followGo ?? ''}
                      onClick={() => {
                        pickItem({ key, tab: null })
                        setOpen(false)
                      }}
                    >
                      {label}
                    </button>
                    <button
                      type="button"
                      className={styles.followStar ?? ''}
                      aria-label={`Stop following ${label}`}
                      onClick={() => {
                        toggle(key)
                      }}
                    >
                      <span aria-hidden="true">★</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
