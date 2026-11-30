import { stopForKey } from '../destination/registry'
import { HOME_STOP, type StopHeadlineId } from './stopHealth'

/** The stop for the chosen object's scene key: home with nothing chosen. */
export function stopIdFor(selected: string | null): StopHeadlineId {
  if (selected === null) return HOME_STOP
  return stopForKey(selected).id as StopHeadlineId
}
