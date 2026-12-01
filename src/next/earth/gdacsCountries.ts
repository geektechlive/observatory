/**
 * GDACS sends a event's countries as one comma-joined string that can hold empty entries and
 * repeats ("Aruba, , Brazil, Aruba"). Split, trim, drop blanks, name each once (first spelling
 * and order win) and join again. Feed text is untrusted: the result is rendered as text.
 */
export function gdacsCountries(country: string): string {
  const seen = new Set<string>()
  const names: string[] = []
  for (const part of country.split(',')) {
    const name = part.trim()
    const key = name.toLowerCase()
    if (name === '' || seen.has(key)) continue
    seen.add(key)
    names.push(name)
  }
  return names.join(', ')
}
