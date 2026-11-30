export type FadeEdge = 'start' | 'end' | 'both'

/** Which edges of a sideways-scrolling row have more beyond them; none when it all fits. */
export function fadeEdge(
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number,
): FadeEdge | undefined {
  const start = scrollLeft > 1
  const end = scrollLeft + clientWidth < scrollWidth - 1
  if (start && end) return 'both'
  if (start) return 'start'
  return end ? 'end' : undefined
}
