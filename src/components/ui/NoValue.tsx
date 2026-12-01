import { NO_VALUE, NO_VALUE_LABEL } from '@/lib/noValue'

/** A missing value in a table cell: the en dash, spoken as "no data" (#297). */
export function NoValue() {
  return (
    <span role="img" aria-label={NO_VALUE_LABEL}>
      {NO_VALUE}
    </span>
  )
}
