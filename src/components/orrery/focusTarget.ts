/**
 * What a pick sends the camera to, and the key the landed mark names (#349). A moon moves fast
 * around its planet, so the camera holds the planet's neighbourhood (#107), but the destination
 * panel waits for the mark to equal the moon's own key: the landing is the pick, not the target.
 * The preview's Moon stop has an arrival of its own (`hasArrival`), so it is its own target.
 */
export function focusTarget(
  key: string,
  hasArrival: boolean,
  moonParent: ReadonlyMap<string, string>,
): { target: string; landing: string } {
  return { target: hasArrival ? key : (moonParent.get(key) ?? key), landing: key }
}
