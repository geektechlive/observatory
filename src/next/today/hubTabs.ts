import type { StopDef } from '../destination/registry'
import { lazyTab } from '../lazyTab'

const Today = lazyTab(() => import('./tabs/TodayTab').then((m) => ({ default: m.TodayTab })))
// One tab for the Earth orbit stop and this hub (#284, #287): nothing in it knows its place.
const Launches = lazyTab(() =>
  import('../shared/LaunchesTab').then((m) => ({ default: m.LaunchesTab })),
)
const News = lazyTab(() => import('./tabs/NewsTab').then((m) => ({ default: m.NewsTab })))
const Picture = lazyTab(() => import('./tabs/PictureTab').then((m) => ({ default: m.PictureTab })))

/**
 * The Today hub on home (#287, ADR 0040): Today (the feed), Launches, News and the Picture of the
 * day. It is a stop in the registry's own shape, so the coverage test reads what each tab mounts,
 * but it is not one of `STOPS`: it claims no scene key (`matches` is never true), because home is
 * where it shows, not a place the orrery flies to. Its tab is local to the hub, not in the address.
 *
 * The old ticker and the console voice lines are not mounted: the feed reads their sources and
 * writes their sentences (`todayFeed.ts`), so their components stay with the classic site until the
 * flip (#292).
 */
export function todayHubStop(): StopDef {
  return {
    id: 'today',
    label: 'Today',
    matches: () => false,
    tabs: [
      {
        id: 'today',
        label: 'Today',
        Content: Today,
        // Every source the feed reads is presented in full by the stop that owns it.
        mounts: { sources: [], panels: [] },
      },
      {
        id: 'launches',
        label: 'Launches',
        Content: Launches,
        mounts: { sources: ['launches'], panels: ['LaunchPanel'] },
      },
      {
        id: 'news',
        label: 'News',
        Content: News,
        mounts: { sources: ['space-news'], panels: ['SpaceNewsPanel'] },
      },
      {
        id: 'picture',
        label: 'Picture of the day',
        Content: Picture,
        mounts: { sources: ['apod'], panels: ['ApodCard'] },
      },
    ],
  }
}
