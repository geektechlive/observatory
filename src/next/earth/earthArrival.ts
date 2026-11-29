/** Where the orrery's width starts to be a phone (`orrery.module.css`: `width <= 899px`). */
const PHONE_WIDTH = 900

/**
 * Earth's radius on arrival, px: the build spec's stills, about 200 at 1440 wide and about 67
 * on a 390 px phone (the sheet takes most of the screen there).
 */
const ARRIVAL_PX = { wide: 200, phone: 67 } as const

export const earthArrivalPx = (viewportWidth: number): number =>
  viewportWidth >= PHONE_WIDTH ? ARRIVAL_PX.wide : ARRIVAL_PX.phone
