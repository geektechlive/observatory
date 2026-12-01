import { ISS_PLACE } from '../../orbit/orbitPlace'
import type { Fact, Facts } from './facts'

export interface LeadNumber {
  label: string
  value: string
}

export interface TableRow {
  label: string
  value: string
}

export interface Credit {
  label: string
  text: string
  href?: string | undefined
}

/** What the card shows above its disclosure. */
export interface MinorLead {
  numbers: readonly LeadNumber[]
  sentence: string
  table: readonly TableRow[]
  credits: readonly Credit[]
}

const PLANETS = new Set([
  'Mercury',
  'Venus',
  'Earth',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
])

/** The most numbers the top of the card carries. */
const MAX_NUMBERS = 4

/** The Inspector's row labels that carry a big number, in the order the card leads with them. */
const NUMBER_ROWS = [
  'From the Sun',
  'From Earth now',
  'From Earth',
  'Height',
  'Light time',
  'Seen from Earth',
  'Closest approach',
  'Orbit data',
] as const

/** A moon's card leads with its distance from its planet (`From Jupiter`), then these. */
const MOON_ROWS = ['Orbital period', 'Mean distance'] as const

/** The short table, by kind: rows that are facts about the object, not about its position data. */
const TABLE_ROWS = {
  planet: ['Imagery', 'Mission'],
  craft: ['Deep Space Network'],
  asteroid: ['Speed past Earth', 'Size'],
  satellite: ['Group', 'Kind', 'Catalogued owner', 'Launched', 'Radar size'],
  moon: [],
  other: [],
} as const

/** Rows that credit a source or an image; each stays on the foot, with its link. */
const CREDIT_ROWS: readonly (readonly [row: string, label: string])[] = [
  ['Source', 'Source'],
  ['Credit', 'Imagery credit'],
  ['Shape', 'Model'],
  ['Catalogue', 'Catalogue'],
]

type Kind = keyof typeof TABLE_ROWS

function kindOf(key: string, facts: Facts): Kind {
  if (PLANETS.has(key)) return 'planet'
  if (key.startsWith('sat:')) return 'satellite'
  if (facts.rows.has('Speed past Earth')) return 'asteroid'
  if (facts.rows.has('Orbital period')) return 'moon'
  if (key.startsWith('naif:') && facts.rows.has('Light time')) return 'craft'
  return 'other'
}

const primary = (facts: Facts, label: string) => facts.rows.get(label)?.primary

/** Whether the Earth-relative speed is toward Earth or away from it; the card says so in words. */
function speedOf(fact: Fact): LeadNumber {
  const toward = fact.captions.includes('approaching')
  return { label: toward ? 'Toward Earth' : 'Away from Earth', value: fact.primary }
}

/** The ISS's Now tab draws its plate above this card, and the plate already shows the height (#363). */
const hasPlate = (key: string) => key === ISS_PLACE

function numbersOf(key: string, kind: Kind, facts: Facts): LeadNumber[] {
  const out: LeadNumber[] = []
  const fromPlanet = Array.from(facts.rows).find(
    ([label]) => kind === 'moon' && label.startsWith('From '),
  )
  const labels: readonly string[] =
    kind === 'moon' ? [fromPlanet?.[0] ?? '', ...MOON_ROWS] : NUMBER_ROWS
  for (const label of labels) {
    const fact = facts.rows.get(label)
    if (!fact) continue
    if (label === 'Height' && hasPlate(key)) continue
    // "From Earth" and "From Earth now" are one number: the first the card has.
    if (label === 'From Earth' && facts.rows.has('From Earth now')) continue
    out.push(label === 'Seen from Earth' ? speedOf(fact) : { label, value: fact.primary })
  }
  return out.slice(0, MAX_NUMBERS)
}

/** "It is 5.2 au from the Sun and 4.1 au from Earth; its light takes 34 min to reach us." */
function distanceSentence(subject: string, facts: Facts): string {
  const sun = primary(facts, 'From the Sun')
  const earth = primary(facts, 'From Earth')
  const light = primary(facts, 'Light time')
  if (!sun) return ''
  const where = `${subject} is ${sun} from the Sun${earth ? ` and ${earth} from Earth` : ''}`
  return light ? `${where}; its light takes ${light} to reach us.` : `${where}.`
}

function sentenceOf(key: string, kind: Kind, facts: Facts): string {
  if (kind === 'planet') return distanceSentence(key, facts)
  if (kind === 'craft') return facts.paragraphs[1] ?? distanceSentence('It', facts)
  if (kind === 'asteroid') {
    const closest = facts.rows.get('Closest approach')
    if (!closest) return ''
    const date = closest.captions[0]
    return `A near-Earth asteroid that passes within ${closest.primary} of Earth${date ? ` on ${date}` : ''}.`
  }
  if (kind === 'satellite') {
    const height = hasPlate(key) ? undefined : primary(facts, 'Height')
    return height
      ? `A satellite about ${height} up, tracked from CelesTrak’s orbit data.`
      : 'A satellite, tracked from CelesTrak’s orbit data.'
  }
  if (kind === 'moon') {
    const planet = primary(facts, 'Planet')
    const period = primary(facts, 'Orbital period')
    return planet && period ? `A moon of ${planet} that orbits every ${period}.` : ''
  }
  return distanceSentence('It', facts)
}

/** A table value: the imagery row's parts read as sentences (`True colour. Near natural colour.`). */
function tableValue(label: string, fact: Fact): string {
  if (label === 'Speed past Earth') return fact.primary
  if (label === 'Imagery' && fact.parts.length > 1) {
    return `${fact.parts.map((p) => p.replace(/\.$/, '')).join('. ')}.`
  }
  return fact.text
}

/** A credit link is copied onto the foot only when it is an https address. */
const httpsOnly = (href: string | undefined) => (href?.startsWith('https:') ? href : undefined)

/**
 * What the look A card says up top for an object, from the facts its Inspector card shows
 * (`readFacts`): up to four big numbers, one sentence, a short table and the credit line. An
 * object whose card has no numbers yet (loading, no data for the date, a lookup) has an empty
 * lead, and the card shows the Inspector's own facts open instead.
 */
export function buildLead(key: string, facts: Facts): MinorLead {
  const kind = kindOf(key, facts)
  const numbers = numbersOf(key, kind, facts)
  if (numbers.length === 0) return { numbers: [], sentence: '', table: [], credits: [] }
  const table = TABLE_ROWS[kind].flatMap((label) => {
    const fact = facts.rows.get(label)
    return fact ? [{ label, value: tableValue(label, fact) }] : []
  })
  const credits = CREDIT_ROWS.flatMap(([row, label]) => {
    const fact = facts.rows.get(row)
    return fact ? [{ label, text: fact.text, href: httpsOnly(fact.href) }] : []
  })
  return { numbers, sentence: sentenceOf(key, kind, facts), table, credits }
}
