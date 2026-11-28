import type { DestinationSlot } from '@/components/orrery/destinationSlot'

import { DestinationAddress } from './DestinationAddress'
import { DestinationFrame } from './DestinationFrame'

/** What the preview home hands the orrery page for the destination panel (#281). */
export const DESTINATION: DestinationSlot = {
  Frame: DestinationFrame,
  Address: DestinationAddress,
}
