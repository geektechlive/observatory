import { type KeyboardEvent, type ReactNode, useRef } from 'react'

import styles from './destination.module.css'

export interface TabSpec {
  id: string
  label: string
}

interface TabsProps {
  /** The tablist's accessible name: the place the tabs belong to. */
  label: string
  /** Makes the ids unique when more than one set of tabs is on the page. */
  idBase: string
  tabs: readonly TabSpec[]
  active: string
  onChange: (id: string) => void
  /** The panel's id, when something else (the Facts toggle) must point at it. */
  panelId?: string | undefined
  /** Extra class on the panel, for the page's own styling of the body. */
  panelClassName?: string | undefined
  children: ReactNode
}

const tabDomId = (idBase: string, id: string) => `${idBase}-tab-${id}`
const panelDomId = (idBase: string) => `${idBase}-panel`

/**
 * The WAI-ARIA tabs pattern (#281), with automatic activation: one tab stop (roving tabindex),
 * Left and Right (wrapping), Home and End move focus and select, the panel is labelled by its tab.
 * Up, Down, Esc and the rest are left to the page. On a phone the row scrolls sideways (CSS);
 * the browser scrolls a focused tab into view.
 */
export function Tabs({
  label,
  idBase,
  tabs,
  active,
  onChange,
  panelId,
  panelClassName,
  children,
}: TabsProps) {
  const panel = panelId ?? panelDomId(idBase)
  const refs = useRef(new Map<string, HTMLButtonElement>())
  // An active id that is not a tab still leaves one tab stop.
  const current = tabs.find((t) => t.id === active) ?? tabs[0]

  const go = (id: string | undefined) => {
    if (id === undefined) return
    onChange(id)
    refs.current.get(id)?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const at = tabs.findIndex((t) => t.id === current?.id)
    let to: number
    if (e.key === 'ArrowRight') to = (at + 1) % tabs.length
    else if (e.key === 'ArrowLeft') to = (at - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') to = 0
    else if (e.key === 'End') to = tabs.length - 1
    else return
    e.preventDefault()
    go(tabs[to]?.id)
  }

  return (
    <>
      <div
        role="tablist"
        aria-label={label}
        className={styles.tabList ?? ''}
        data-destination-tabs=""
      >
        {tabs.map((t) => {
          const selected = t.id === current?.id
          return (
            <button
              key={t.id}
              ref={(el) => {
                if (el) refs.current.set(t.id, el)
                else refs.current.delete(t.id)
              }}
              type="button"
              role="tab"
              id={tabDomId(idBase, t.id)}
              aria-selected={selected}
              aria-controls={panel}
              tabIndex={selected ? 0 : -1}
              onKeyDown={onKeyDown}
              className={styles.tab ?? ''}
              onClick={() => {
                onChange(t.id)
              }}
            >
              {t.label}
            </button>
          )
        })}
      </div>
      <div
        role="tabpanel"
        id={panel}
        aria-labelledby={current ? tabDomId(idBase, current.id) : undefined}
        tabIndex={0}
        className={`${styles.tabPanel ?? ''} ${panelClassName ?? ''}`}
        data-destination-panel=""
      >
        {children}
      </div>
    </>
  )
}
