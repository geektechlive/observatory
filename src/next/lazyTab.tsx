import { type ComponentType, lazy, Suspense } from 'react'

import type { TabContentProps, TabDef } from './destination/registry'
import styles from './earth/earth.module.css'

/**
 * A tab whose code loads when it is first shown, so the preview's first chunk holds none of the
 * panels (and the classic site's chunks are not reshuffled around them). The tab gets the same
 * props the frame gives any tab: the Inspector's card as `children`, and the object's key.
 */
export function lazyTab(
  load: () => Promise<{ default: ComponentType<TabContentProps> }>,
): TabDef['Content'] {
  const Tab = lazy(load)
  return function LazyTab(props: TabContentProps) {
    return (
      <Suspense fallback={<p className={styles.loading ?? ''}>Loading…</p>}>
        <Tab {...props} />
      </Suspense>
    )
  }
}
