import type { CatalogItem } from '@/components/orrery/catalog'

/**
 * The name Following shows for a starred place (#288). The follow store keeps scene keys only
 * (`Earth`, `naif:-31`, `sat:25544`), so the name comes from what Find can find, and falls back
 * to something readable for a key the catalog does not hold yet (a satellite, a lookup, a comet
 * whose group is off), rather than showing a raw key or nothing.
 */
export function followLabel(key: string, items: readonly CatalogItem[]): string {
  const found = items.find((i) => i.key === key)
  if (found) return found.label
  if (key.startsWith('sat:')) return `Satellite ${key.slice('sat:'.length)}`
  // `sb:` is a close approach (an asteroid), `sbc:` a comet or dwarf planet (placeKeys.ts).
  if (key.startsWith('sb:')) return `Asteroid ${key.slice('sb:'.length)}`
  if (key.startsWith('sbc:')) return `Small body ${key.slice('sbc:'.length)}`
  return key
}
