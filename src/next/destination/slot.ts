import type { DestinationSlot } from '@/components/orrery/destinationSlot'

import { Chrome } from '../chrome/Chrome'
import { DestinationAddress } from './DestinationAddress'
import { DestinationFrame } from './DestinationFrame'

/** What the preview home hands the orrery page for the destination panel (#281) and its corners (#288). */
export const DESTINATION: DestinationSlot = {
  Frame: DestinationFrame,
  Address: DestinationAddress,
  Chrome,
}
