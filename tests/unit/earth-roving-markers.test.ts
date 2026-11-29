/**
 * The marker list is one tab stop (#283): a roving tabindex over the markers facing us, so Tab
 * passes the whole list in one press and the arrows, Home and End move inside it.
 */
import { describe, expect, it } from 'vitest'

import { settleTabStop, stepKey } from '@/next/earth/rovingMarkers'

function list(keys: string[], hiddenKeys: string[] = []) {
  const nodes = new Map<string, HTMLElement>()
  for (const key of keys) {
    const el = document.createElement('div')
    el.hidden = hiddenKeys.includes(key)
    nodes.set(key, el)
  }
  return nodes
}
const stops = (nodes: Map<string, HTMLElement>) =>
  [...nodes].filter(([, n]) => n.getAttribute('tabindex') === '0').map(([k]) => k)

describe('settleTabStop', () => {
  const order = ['a', 'b', 'c', 'd']

  it('makes exactly one marker the tab stop, however many there are', () => {
    const many = Array.from({ length: 300 }, (_, i) => `q${String(i)}`)
    const nodes = list(many)
    expect(settleTabStop(nodes, many, null, null)).toBe('q0')
    expect(stops(nodes)).toEqual(['q0'])
  })

  it('skips markers behind Earth for the first stop', () => {
    const nodes = list(order, ['a', 'b'])
    expect(settleTabStop(nodes, order, null, null)).toBe('c')
    expect(stops(nodes)).toEqual(['c'])
  })

  it('keeps the current stop while it is shown, and moves on when it turns away', () => {
    const nodes = list(order)
    settleTabStop(nodes, order, null, null)
    expect(settleTabStop(nodes, order, 'c', null)).toBe('c')
    expect(stops(nodes)).toEqual(['c'])
    const c = nodes.get('c')
    if (c) c.hidden = true
    expect(settleTabStop(nodes, order, 'c', null)).toBe('a')
    expect(stops(nodes)).toEqual(['a'])
  })

  it('keeps the stop on a hidden marker that holds focus', () => {
    const nodes = list(order, ['b'])
    expect(settleTabStop(nodes, order, 'b', 'b')).toBe('b')
  })

  it('makes every other marker focusable by script (tabindex -1), not just unlisted', () => {
    const nodes = list(order)
    settleTabStop(nodes, order, null, null)
    expect(nodes.get('b')?.getAttribute('tabindex')).toBe('-1')
  })

  it('has no tab stop when nothing is shown', () => {
    const nodes = list(order, order)
    expect(settleTabStop(nodes, order, null, null)).toBeNull()
    expect(stops(nodes)).toEqual([])
  })
})

describe('stepKey', () => {
  const order = ['a', 'b', 'c', 'd']
  it('moves with the arrows, stops at the ends, and jumps with Home and End', () => {
    const nodes = list(order)
    expect(stepKey(nodes, order, 'b', 'ArrowRight')).toBe('c')
    expect(stepKey(nodes, order, 'b', 'ArrowDown')).toBe('c')
    expect(stepKey(nodes, order, 'b', 'ArrowLeft')).toBe('a')
    expect(stepKey(nodes, order, 'a', 'ArrowLeft')).toBe('a')
    expect(stepKey(nodes, order, 'd', 'ArrowRight')).toBe('d')
    expect(stepKey(nodes, order, 'c', 'Home')).toBe('a')
    expect(stepKey(nodes, order, 'a', 'End')).toBe('d')
  })

  it('passes over markers that are hidden, and leaves Tab and other keys alone', () => {
    const nodes = list(order, ['b', 'c'])
    expect(stepKey(nodes, order, 'a', 'ArrowRight')).toBe('d')
    expect(stepKey(nodes, order, 'd', 'Home')).toBe('a')
    expect(stepKey(nodes, order, 'a', 'Tab')).toBeNull()
    expect(stepKey(nodes, order, 'a', 'x')).toBeNull()
    expect(stepKey(nodes, order, 'zz', 'End')).toBeNull()
  })
})
