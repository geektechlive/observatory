import type { ReactNode } from 'react'

import styles from './earth.module.css'

export interface LeadNumber {
  value: ReactNode
  /** What a screen reader says for a value that is drawn with markup (an exponent). */
  spoken?: string
  label: string
}

interface LeadProps {
  numbers: readonly LeadNumber[]
  /** One sentence under the numbers. */
  children?: ReactNode
}

/**
 * The top of a tab (build spec, "The panel"): the big numbers first, then one sentence. The
 * numbers follow live feeds, so they are Archivo with tabular figures, not Big Shoulders.
 */
export function Lead({ numbers, children }: LeadProps) {
  return (
    <div className={styles.section ?? ''} data-lead="">
      <p className={styles.lead ?? ''}>
        {numbers.map((n) => (
          <span key={n.label} className={styles.leadItem ?? ''}>
            <span
              className={styles.leadNumber ?? ''}
              {...(n.spoken === undefined ? {} : { role: 'img', 'aria-label': n.spoken })}
            >
              {n.value}
            </span>
            <span className={styles.leadLabel ?? ''}>{n.label}</span>
          </span>
        ))}
      </p>
      {children && <p className={styles.sentence ?? ''}>{children}</p>}
    </div>
  )
}
