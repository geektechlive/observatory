import type { SkyAddress } from '@/lib/sky/skyLink'
import { navigate, paramsOf, readLocation } from '@/lib/viewRoute'

import { homeSkyUrl, parseHomeSkyLink } from './homeSkyLink'
import { useSkyLinkFrom, withOrreryMark } from './useHomeSkyLink'

const snapshot = () => withOrreryMark(readLocation().view === 'earth' ? window.location.hash : '')
const parse = (hash: string) => parseHomeSkyLink(paramsOf(hash))

/**
 * Where the Tonight's sky tab keeps the sky view's state (ADR 0033, #283): the home address.
 * Same rules as the Sky console's: the address is the state, a row or a pasted link only writes
 * it, Back and Forward move between views, and the orrery's mark on the history entry is read.
 */
export const HOME_SKY_ADDRESS: SkyAddress = {
  useLink: () => useSkyLinkFrom(snapshot, parse),
  urlFor: (link) => homeSkyUrl(link),
  go: (url) => {
    navigate(url)
  },
}
