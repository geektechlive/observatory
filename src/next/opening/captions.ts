/**
 * The opening sweep's captions (#280): the moments the sweep names as it passes them. Each date
 * and where it comes from:
 *
 * - The four flybys are closest approach, UT, from NASA's Voyager mission pages
 *   (science.nasa.gov/mission/voyager/voyager-1 and /voyager-2, "Key Dates", read 2026-11-28):
 *   Voyager 1 at Jupiter 5 Mar 1979 (12:05 UT) and Saturn 12 Nov 1980 (23:46 UT); Voyager 2 at
 *   Uranus 24 Jan 1986 (17:59 UT) and Neptune 25 Aug 1989. Voyager 2's own Jupiter (9 Jul 1979)
 *   and Saturn (25/26 Aug 1981) passes are left out: two captions a planet would not fit a
 *   14 second sweep.
 * - New Horizons' launch is 19 Jan 2006, 19:00 UT (science.nasa.gov/mission/new-horizons, "Launch
 *   Date and Time" and "Key Dates", read 2026-11-28). The craft data's `launch` (20 Jan 2006) only
 *   seeds the mission span (craft.ts says so), so it is not used here.
 * - Voyager 1 leaving the heliosphere is 25 Aug 2012, the date NASA/JPL give for its crossing
 *   into interstellar space (the same one the orrery's heliopause ring cites).
 *
 * The sweep's start moment is the Voyager 1 launch, 5 Sep 1977, 12:56 UT (the same NASA page).
 */
export interface OpeningCaption {
  /** The moment the caption is about, epoch ms. */
  readonly atMs: number
  readonly text: string
  /** Where the date comes from. */
  readonly source: string
}

const NASA_V1 = 'NASA, Voyager 1 mission page, Key Dates'
const NASA_V2 = 'NASA, Voyager 2 mission page, Key Dates'
const NASA_NH = 'NASA, New Horizons mission page, Launch Date and Time'

export const OPENING_CAPTIONS: readonly OpeningCaption[] = [
  { atMs: Date.UTC(1979, 2, 5, 12, 5), text: 'Voyager 1 passes Jupiter', source: NASA_V1 },
  { atMs: Date.UTC(1980, 10, 12, 23, 46), text: 'Voyager 1 passes Saturn', source: NASA_V1 },
  { atMs: Date.UTC(1986, 0, 24, 17, 59), text: 'Voyager 2 passes Uranus', source: NASA_V2 },
  { atMs: Date.UTC(1989, 7, 25), text: 'Voyager 2 passes Neptune', source: NASA_V2 },
  { atMs: Date.UTC(2006, 0, 19, 19, 0), text: 'New Horizons launches', source: NASA_NH },
  {
    atMs: Date.UTC(2012, 7, 25),
    text: 'Voyager 1 leaves the heliosphere',
    source: 'NASA/JPL: Voyager 1 crossed into interstellar space in August 2012 (25 Aug)',
  },
]

/** The latest caption whose moment has passed at `simMs`, or -1 before the first. */
export function captionIndexAt(simMs: number): number {
  let index = -1
  for (let i = 0; i < OPENING_CAPTIONS.length; i += 1) {
    if ((OPENING_CAPTIONS[i]?.atMs ?? Infinity) <= simMs) index = i
  }
  return index
}
