import type { Astronaut } from '@/schemas/peopleInSpace'

export interface AgencyCount {
  agency: string
  count: number
}

/** People per agency, most first, then by name. A person with no agency named counts as Unknown. */
export function agencyCounts(people: readonly Astronaut[]): AgencyCount[] {
  const counts = new Map<string, number>()
  for (const p of people) {
    const agency = p.agency.trim() === '' ? 'Unknown' : p.agency.trim()
    counts.set(agency, (counts.get(agency) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([agency, count]) => ({ agency, count }))
    .sort((a, b) => b.count - a.count || a.agency.localeCompare(b.agency))
}
