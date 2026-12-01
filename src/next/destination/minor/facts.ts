/** One row of the Inspector's facts: what a visitor reads beside a label. */
export interface Fact {
  /** The whole value as printed, with its unit and its asides. */
  text: string
  /** Just the number with its unit when the value is a readout (`149.6 million km`), else `text`. */
  primary: string
  /** The small captions beside the number (`0.999 au`, a date), in order. */
  captions: readonly string[]
  /** The value's child elements one by one (`True colour`, `Near natural colour.`). */
  parts: readonly string[]
  /** The first link in the value (a credit's page), if any. */
  href?: string | undefined
}

/** What the Inspector's card says, read back so the look A card is fed the same data (#345). */
export interface Facts {
  /** The card's own paragraphs, in order: the kind line first, then any sentence. */
  paragraphs: readonly string[]
  /** Label to value, the first row of each label. */
  rows: ReadonlyMap<string, Fact>
}

export const NO_FACTS: Facts = { paragraphs: [], rows: new Map() }

/** Readout and Label primitives carry `data-tone`; a Label's tone is `faint` or `dim`. */
const CAPTION_TONES = new Set(['faint', 'dim'])

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

/** The text under a node, with a space between the pieces so `149.6` and `million km` read apart. */
function textOf(node: Node): string {
  const parts: string[] = []
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) {
      parts.push(n.textContent ?? '')
      return
    }
    // An open glossary note (`Term`) sits inside the label it explains; it is not part of the label.
    if (n.nodeType === Node.ELEMENT_NODE && (n as Element).getAttribute('role') === 'note') return
    // A line break between two lines of a value reads as a separator when it is one line.
    if ((n as Element).tagName === 'BR') {
      parts.push(' · ')
      return
    }
    parts.push(' ')
    n.childNodes.forEach(walk)
    parts.push(' ')
  }
  walk(node)
  return clean(parts.join(''))
}

const isCaption = (el: Element) => CAPTION_TONES.has(el.getAttribute('data-tone') ?? '')

function factOf(dd: Element): Fact {
  const tone = Array.from(dd.querySelectorAll('[data-tone]'))
  const readout = tone.find((el) => !isCaption(el))
  const captions = tone.filter(isCaption).map(textOf)
  const text = textOf(dd)
  return {
    text,
    primary: readout ? textOf(readout) : text,
    captions,
    parts: Array.from(dd.children)
      .filter((el) => el.tagName !== 'BR')
      .map(textOf),
    href: dd.querySelector('a')?.getAttribute('href') ?? undefined,
  }
}

/**
 * Reads the facts the Inspector rendered inside `root`. The card does not rebuild the
 * Inspector's numbers (satellites and close approaches live in the page and the renderer): it
 * reads them back, so the lead and the details can never disagree, and a kind the card has no
 * lead for still shows everything.
 */
export function readFacts(root: Element): Facts {
  const rows = new Map<string, Fact>()
  root.querySelectorAll('dl').forEach((dl) => {
    let label: string | null = null
    for (const child of Array.from(dl.children)) {
      if (child.tagName === 'DT') label = textOf(child)
      else if (child.tagName === 'DD' && label !== null) {
        if (!rows.has(label)) rows.set(label, factOf(child))
        label = null
      }
    }
  })
  const paragraphs = Array.from(root.querySelectorAll('p'))
    .filter((p) => p.closest('dl') === null)
    .map(textOf)
    .filter((t) => t !== '')
  return { paragraphs, rows }
}
