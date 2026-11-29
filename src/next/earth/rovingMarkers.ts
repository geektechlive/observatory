/**
 * The marker list is one tab stop (#283): a roving tabindex over the markers that face us. Tab
 * enters it once and the next Tab leaves it; the arrow keys, Home and End move between markers.
 * Plain DOM helpers, because the marker nodes are positioned from the renderer's frame through
 * refs (never React state), so their tab stop is settled the same way.
 */

type Nodes = ReadonlyMap<string, HTMLElement>

const shown = (nodes: Nodes, key: string): boolean => {
  const node = nodes.get(key)
  return node !== undefined && !node.hidden
}

/**
 * Makes exactly one marker the tab stop and returns its key: the current one while it is shown (or
 * has focus), else the first shown in `order`. None shown means no tab stop. Writes only changes.
 */
export function settleTabStop(
  nodes: Nodes,
  order: readonly string[],
  active: string | null,
  focused: string | null,
): string | null {
  const keep =
    active !== null && (shown(nodes, active) || active === focused)
      ? active
      : (order.find((k) => shown(nodes, k)) ?? null)
  for (const [key, node] of nodes) {
    // The attribute, not `tabIndex`: a div with none reads -1, which is not the same as set to -1
    // (it cannot take focus at all).
    const want = key === keep ? '0' : '-1'
    if (node.getAttribute('tabindex') !== want) node.setAttribute('tabindex', want)
  }
  return keep
}

/** Where a key moves from `from` among the shown markers; null for a key it does not own. */
export function stepKey(
  nodes: Nodes,
  order: readonly string[],
  from: string,
  key: string,
): string | null {
  const keys = order.filter((k) => shown(nodes, k) || k === from)
  const at = keys.indexOf(from)
  if (at < 0 || keys.length === 0) return null
  if (key === 'Home') return keys[0] ?? null
  if (key === 'End') return keys.at(-1) ?? null
  if (key === 'ArrowRight' || key === 'ArrowDown')
    return keys[Math.min(at + 1, keys.length - 1)] ?? null
  if (key === 'ArrowLeft' || key === 'ArrowUp') return keys[Math.max(at - 1, 0)] ?? null
  return null
}
