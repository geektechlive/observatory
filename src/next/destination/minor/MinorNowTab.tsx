import { useId, useLayoutEffect, useRef, useState } from 'react'

import earth from '../../earth/earth.module.css'
import { Lead } from '../../earth/Lead'
import type { TabContentProps } from '../registry'
import { type Facts, NO_FACTS, readFacts } from './facts'
import { buildLead } from './lead'
import styles from './minor.module.css'

const sameFacts = (a: Facts, b: Facts) =>
  a.paragraphs.join('\n') === b.paragraphs.join('\n') &&
  a.rows.size === b.rows.size &&
  Array.from(a.rows).every(([k, v]) => b.rows.get(k)?.text === v.text)

/**
 * The card for every object without a stop of its own (#345): the big numbers first, one plain
 * sentence, a short table, then the source and credit line. The Inspector's whole card stays
 * behind "Details and sources", so nothing it shows is lost. The numbers are read back from that
 * card (`facts.ts`), so they are always the Inspector's own and the preview chunk imports none of
 * the orrery's code. With no numbers yet (loading, a lookup, no data for the date) the details
 * show open.
 */
export function MinorNowTab({ children, objectKey }: TabContentProps) {
  const detailRef = useRef<HTMLDivElement>(null)
  const [facts, setFacts] = useState<Facts>(NO_FACTS)
  // The visitor's own choice, for the object it was made on: another object starts closed again.
  const [choice, setChoice] = useState<{ key: string; open: boolean } | null>(null)
  const detailId = useId()

  // The card re-renders with the sim clock: read it again whenever it changes. A layout effect,
  // so the first read lands before paint and the card never flashes open, then closes.
  useLayoutEffect(() => {
    const el = detailRef.current
    if (!el) return
    const read = () => {
      const next = readFacts(el)
      setFacts((prev) => (sameFacts(prev, next) ? prev : next))
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(el, { subtree: true, childList: true, characterData: true })
    return () => {
      observer.disconnect()
    }
  }, [objectKey])

  const lead = buildLead(objectKey, facts)
  const hasLead = lead.numbers.length > 0
  const open = choice?.key === objectKey ? choice.open : !hasLead

  return (
    <div className={earth.tab ?? ''} data-minor-card="">
      {hasLead && (
        <>
          <Lead numbers={lead.numbers}>{lead.sentence}</Lead>
          {lead.table.length > 0 && (
            <dl className={styles.table ?? ''} aria-label="At a glance">
              {lead.table.map((row) => (
                <div key={row.label} className={styles.row ?? ''}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {lead.credits.length > 0 && (
            <div className={styles.credit ?? ''} data-credit="">
              {lead.credits.map((c) => (
                <span key={c.label}>
                  {`${c.label}: `}
                  {c.href ? (
                    <a href={c.href} target="_blank" rel="noreferrer">
                      {c.text}
                    </a>
                  ) : (
                    c.text
                  )}
                </span>
              ))}
            </div>
          )}
          <button
            type="button"
            className={styles.toggle ?? ''}
            aria-expanded={open}
            aria-controls={detailId}
            onClick={() => {
              setChoice({ key: objectKey, open: !open })
            }}
          >
            Details and sources
          </button>
        </>
      )}
      <div id={detailId} ref={detailRef} className={styles.detail ?? ''} data-open={open}>
        {children}
      </div>
    </div>
  )
}
