import { DataAge } from '@/components/ui/DataAge'
import { GlassPanel } from '@/components/ui/GlassPanel'
import { PanelState } from '@/components/ui/PanelState'
import { useSpaceNews } from '@/hooks/useSpaceNews'
import { formatRelativeTime } from '@/lib/format'
import { httpsHref } from '@/lib/httpsHref'
import { panelView } from '@/lib/panelView'

import styles from './space-news-panel.module.css'

/** The console's list is the newest seven; the Function sends eight (`functions/api/space-news.ts`). */
const CONSOLE_ARTICLES = 7

/**
 * Mission Intel. `all` lists every article the Function sends, for the preview hub's Expand (#309);
 * the default is the console's own cut, so the classic site is unchanged.
 */
export function SpaceNewsPanel({ all = false }: { all?: boolean }) {
  const query = useSpaceNews()
  const view = panelView(query, 'space-news')

  if (view.kind === 'loading') {
    return (
      <GlassPanel variant="tile" label="Mission Intel">
        <PanelState kind="loading" />
      </GlassPanel>
    )
  }

  if (view.kind === 'unavailable' || view.data.articles.length === 0) {
    return (
      <GlassPanel variant="tile" label="Mission Intel">
        <PanelState kind="unavailable" detail="The space news feed did not answer" />
      </GlassPanel>
    )
  }

  const { data, age } = view

  return (
    <GlassPanel variant="tile" label="Mission Intel">
      <DataAge {...age} />
      <ol className={styles.list ?? ''}>
        {(all ? data.articles : data.articles.slice(0, CONSOLE_ARTICLES)).map((a, i) => (
          <li key={`${a.url}-${i}`} className={styles.item ?? ''}>
            <a
              href={httpsHref(a.url)}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.link ?? ''}
            >
              <span className={styles.title ?? ''}>{a.title}</span>
              <span className={styles.meta ?? ''}>
                {a.site}
                {a.publishedAt && (
                  <span className={styles.time ?? ''}> · {formatRelativeTime(a.publishedAt)}</span>
                )}
              </span>
            </a>
          </li>
        ))}
      </ol>
    </GlassPanel>
  )
}
