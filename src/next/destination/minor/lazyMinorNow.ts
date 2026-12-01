import { lazyTab } from '../../lazyTab'

/**
 * The minor-object card (#345), loaded when it is first shown. The registry's Now tab and the Earth
 * orbit stop's Now tab (#359) both use this one component, so its code stays in a single lazy chunk
 * and nothing imports `MinorNowTab` statically.
 */
export const MinorNowLazy = lazyTab(() =>
  import('./MinorNowTab').then((m) => ({ default: m.MinorNowTab })),
)
