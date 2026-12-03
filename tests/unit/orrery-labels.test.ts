/**
 * Orrery label collisions (#91): earlier labels win the default slot; a colliding label
 * stacks above or below; the voice line's subject is never hidden.
 */
import { describe, expect, it } from 'vitest'

import { labelOrder, layoutLabels } from '@/components/orrery/labelLayout'

describe('labelOrder (#91)', () => {
  const names = ['Sun', 'Mercury', 'Venus', 'Earth', 'Mars'].map((name) => ({ name }))

  it('puts the selected body, then the voice subject, then Sun and Earth first', () => {
    expect(labelOrder(names, 'Mars', 'Venus').map((n) => n.name)).toEqual([
      'Mars',
      'Venus',
      'Sun',
      'Earth',
      'Mercury',
    ])
  })

  it('without a selection the voice subject leads', () => {
    expect(labelOrder(names, null, 'Venus')[0]?.name).toBe('Venus')
  })

  it('puts boosted craft (DSN contact, farthest out) after the voice subject, before the rest (#93)', () => {
    const items = [
      { name: 'Sun' },
      { name: 'Jupiter' },
      { name: 'naif:-61' }, // Juno
      { name: 'naif:-31' }, // Voyager 1
      { name: 'Venus' },
    ]
    const order = labelOrder(items, null, 'Venus', new Set(['naif:-31'])).map((n) => n.name)
    expect(order.slice(0, 3)).toEqual(['Venus', 'naif:-31', 'Sun'])
    expect(order.indexOf('naif:-31')).toBeLessThan(order.indexOf('naif:-61'))
  })
})

describe('layoutLabels (#91)', () => {
  it('stacks a colliding label instead of hiding it', () => {
    const shown = layoutLabels([
      { key: 'Earth', text: 'Earth', x: 100, y: 100, visible: true },
      { key: 'Venus', text: 'Venus', x: 104, y: 104, visible: true },
    ])
    expect(shown.get('Earth')).toEqual({ dy: 0 })
    expect(shown.get('Venus')?.dy).not.toBe(0)
  })

  it('hides an ordinary label when every slot is taken, but never the voice subject', () => {
    const crowd = [0, -18, 18, -36, 36].map((dy, i) => ({
      key: `b${String(i)}`,
      text: 'Body',
      x: 100,
      y: 100 + dy,
      visible: true,
    }))
    // The left side is taken too (#127 added the left slots for a crowd on the right).
    const leftTaken = [{ l: 0, r: 100, t: 0, b: 300 }]
    const ordinary = layoutLabels(
      [...crowd, { key: 'Mercury', text: 'Mercury', x: 100, y: 100, visible: true }],
      [],
      leftTaken,
    )
    expect(ordinary.has('Mercury')).toBe(false)
    const subject = layoutLabels(
      [...crowd, { key: 'Venus', text: 'Venus', x: 100, y: 100, visible: true, mustShow: true }],
      [],
      leftTaken,
    )
    expect(subject.has('Venus')).toBe(true)
  })

  it('with subjectYieldsTo (the preview), never shows the voice subject under a panel (#369)', () => {
    const subject = { key: 'Venus', text: 'Venus', x: 100, y: 100, visible: true, mustShow: true }
    // A panel over the whole row of slots, as the expanded Today hub sat over Venus.
    const panel = [{ l: 0, r: 400, t: 40, b: 160 }]
    expect(layoutLabels([subject], [], panel, undefined, panel).has('Venus')).toBe(false)
    // Crowded by other labels it still shows (the test above), as long as no panel is under it.
    const crowd = [0, -18, 18, -36, 36].map((dy, i) => ({
      key: `b${String(i)}`,
      text: 'Body',
      x: 100,
      y: 100 + dy,
      visible: true,
    }))
    const farPanel = [{ l: 0, r: 100, t: 0, b: 300 }]
    expect(layoutLabels([...crowd, subject], [], farPanel, undefined, farPanel).has('Venus')).toBe(
      true,
    )
  })

  it('by default (the classic page) still forces the voice subject into its last slot over furniture', () => {
    const subject = { key: 'Venus', text: 'Venus', x: 100, y: 100, visible: true, mustShow: true }
    const panel = [{ l: 0, r: 400, t: 40, b: 160 }]
    const shown = layoutLabels([subject], [], panel)
    expect(shown.get('Venus')).toEqual({ dy: 36 })
  })

  it('skips bodies that are off screen or behind the camera', () => {
    const shown = layoutLabels([{ key: 'Mars', text: 'Mars', x: 10, y: 10, visible: false }])
    expect(shown.size).toBe(0)
  })

  it('moves a craft label off a planet’s drawn disc (#107: Juno sat on Jupiter)', () => {
    const jupiter = { x: 400, y: 300, r: 60 }
    const shown = layoutLabels(
      [{ key: 'Juno', text: 'Juno', x: 402, y: 300, visible: true, avoidDiscs: true }],
      [jupiter],
    )
    const place = shown.get('Juno')
    expect(place).toBeDefined()
    // The label's left edge (anchor + dx + 8 px offset) clears the disc's right edge.
    expect(402 + (place?.dx ?? 0) + 8).toBeGreaterThanOrEqual(jupiter.x + jupiter.r)
  })

  it('leaves a label alone when no disc is in the way, and planets’ own labels ignore discs', () => {
    const disc = { x: 100, y: 100, r: 30 }
    expect(
      layoutLabels(
        [{ key: 'Io', text: 'Io', x: 300, y: 100, visible: true, avoidDiscs: true }],
        [disc],
      ).get('Io'),
    ).toEqual({ dy: 0 })
    expect(
      layoutLabels(
        [{ key: 'Jupiter', text: 'Jupiter', x: 130, y: 100, visible: true }],
        [disc],
      ).get('Jupiter'),
    ).toEqual({ dy: 0 })
  })
})
