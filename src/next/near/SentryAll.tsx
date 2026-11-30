import { PanelState } from '@/components/ui/PanelState'
import { useSentry } from '@/hooks/useSentry'
import { formatImpactProbability, formatPalermo } from '@/lib/format'

import earth from '../earth/earth.module.css'
import { byPalermo } from './sentryOrder'

/** The shared formatters write a missing value as an em dash; look A writes an en dash. */
const noDash = (text: string) => (text === '\u2014' ? '\u2013' : text)

/**
 * Every object in the Sentry list the site carries (#286). The console's panel shows the top eight;
 * the Function stores JPL's 50 highest by Palermo scale (`functions/api/sentry.ts`), so that is
 * what Expand lists, not all 2,000 JPL monitors. First-load code composes `SentryPanel` untouched
 * and this table stands in for it when the panel is expanded.
 */
export function SentryAll() {
  const { data, isLoading, error } = useSentry()
  if (isLoading) return <PanelState kind="loading" />
  if (error || !data) {
    return <PanelState kind="unavailable" detail="The Sentry risk list is unavailable right now" />
  }
  if (data.data.length === 0) {
    return <PanelState kind="empty" detail="No objects in the Sentry catalog" />
  }
  const rows = byPalermo(data.data)
  return (
    <div className={earth.section ?? ''} role="region" aria-label="Every object in the Sentry list">
      <table className={earth.table ?? ''}>
        <caption className={earth.sectionHead ?? ''}>
          Impact risk · all {String(rows.length)} listed, highest Palermo first
        </caption>
        <thead>
          <tr>
            <th scope="col">Designation</th>
            <th scope="col" className={earth.num ?? ''}>
              Palermo
            </th>
            <th scope="col" className={earth.num ?? ''}>
              Impact %
            </th>
            <th scope="col" className={earth.num ?? ''}>
              Count
            </th>
            <th scope="col" className={earth.num ?? ''}>
              Years
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.des}>
              <td>{o.fullname ?? o.name ?? o.des}</td>
              <td className={earth.num ?? ''}>{noDash(formatPalermo(o.ps_cum))}</td>
              <td className={earth.num ?? ''}>{noDash(formatImpactProbability(o.ip))}</td>
              <td className={earth.num ?? ''}>{o.n_imp ?? '–'}</td>
              <td className={earth.num ?? ''}>{o.range ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
