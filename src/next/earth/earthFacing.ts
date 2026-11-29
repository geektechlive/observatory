/**
 * The longitude Earth is showing on the stage (the one under the camera), as the marker layer
 * measures it each frame. The Climate tab's sub-solar plate writes it into a text node, so it
 * never goes through React state per frame. No imports: the tab and the marker chunk share this.
 */
type Listener = (lon: number) => void

const listeners = new Set<Listener>()
let last: number | null = null

/** Calls back with the longitude now (when known) and on every later change. */
export function onEarthFacing(listener: Listener): () => void {
  listeners.add(listener)
  if (last !== null) listener(last)
  return () => {
    listeners.delete(listener)
  }
}

/** Tells every listener Earth faces this longitude, in degrees east. Skips an unchanged one. */
export function setEarthFacing(lon: number): void {
  const rounded = Math.round(lon * 10) / 10
  if (rounded === last) return
  last = rounded
  for (const listener of listeners) listener(rounded)
}
