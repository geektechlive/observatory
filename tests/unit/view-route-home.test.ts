import { afterEach, describe, expect, it } from 'vitest'

import { homeTarget, legacyTarget, readLocation, subscribeLocation } from '@/lib/viewRoute'
import { layersFromHash } from '@/store/ui'

afterEach(() => {
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
})

/** The address after the app has read it, as main.tsx's first `currentView()` leaves it. */
function open(url: string): string {
  window.history.replaceState(null, '', url)
  readLocation()
  return `${window.location.pathname}${window.location.search}${window.location.hash}`
}

describe('every old address reaches its stop at the new home (#289, #292)', () => {
  it.each([
    ['/#focus=Mars', '/#place=mars'],
    ['/#orrery?focus=Mars', '/#place=mars'],
    ['/#/orrery?focus=Voyager+1', '/#place=Voyager%201'],
    ['/#sun', '/#place=sun'],
    ['/#orbit?layers=satellites', '/#place=earth-orbit&tab=satellites'],
    ['/#layers=quakes', '/#place=earth&tab=quakes'],
    ['/#earth?layers=aurora', '/#place=earth&tab=aurora'],
    [
      '/#sky?target=sbc:20000004&t=2026-11-14T22:00:00Z',
      '/#sky=sbc:20000004&skyat=2026-11-14T22:00:00Z&place=earth&tab=tonight',
    ],
    ['/#sky', '/#place=earth&tab=tonight'],
    ['/#place=earth&tab=quakes', '/#place=earth&tab=quakes'],
    ['/#__proto__=1&focus=constructor', '/#place=constructor'],
    ['/', '/'],
  ])('%s becomes %s', (from, to) => {
    expect(open(from)).toBe(to)
  })

  it.each([
    ['/sun/', '/#place=sun'],
    ['/sun', '/#place=sun'],
    ['/orrery/#focus=Mars', '/#place=mars'],
    ['/orrery/#t=2012-08-25&focus=Mars', '/#t=2012-08-25&place=mars'],
    ['/orrery/', '/'],
    ['/orbit/', '/#place=earth-orbit'],
    ['/orbit/#layers=satellites', '/#place=earth-orbit&tab=satellites'],
    ['/sky/', '/#place=earth&tab=tonight'],
    [
      '/sky/#target=sbc:20000004&t=2026-11-14T22:00:00Z',
      '/#sky=sbc:20000004&skyat=2026-11-14T22:00:00Z&place=earth&tab=tonight',
    ],
  ])('the path %s is rewritten in place to %s', (from, to) => {
    expect(open(from)).toBe(to)
  })

  it('reads the view as home, so the new home shows', () => {
    open('/sun/')
    expect(readLocation().view).toBe('earth')
  })

  it('?next=1 from an old link is harmless: kept in the query, routed all the same', () => {
    expect(open('/?next=1#sun')).toBe('/?next=1#place=sun')
    expect(open('/sun/?next=1')).toBe('/?next=1#place=sun')
  })

  it('?next=0 no longer brings anything back: it routes like any other query', () => {
    expect(open('/?next=0#layers=quakes')).toBe('/?next=0#place=earth&tab=quakes')
    expect(open('/sun/?next=0')).toBe('/?next=0#place=sun')
  })

  it('a switch remembered by the old preview is ignored', () => {
    window.localStorage.setItem('observatory.next', '0')
    expect(open('/#sun')).toBe('/#place=sun')
  })

  it('routes /index.html as it does /, to the plain path', () => {
    expect(legacyTarget('/index.html', '#sun')).toBe('/#place=sun')
    expect(legacyTarget('/index.html', '#layers=quakes')).toBe('/#place=earth&tab=quakes')
    expect(legacyTarget('/index.html', '')).toBe('/')
    expect(legacyTarget('/', '')).toBeNull()
  })

  it('leaves the visitor’s saved layers alone: a layers link is a tab here, not a preference (#289)', () => {
    open('/#layers=fires')
    expect(layersFromHash(window.location.hash)).toBeNull()
    expect(window.location.hash).toBe('#place=earth&tab=hazards')
  })

  it('keeps the query string and the history state', () => {
    window.history.replaceState({ keep: 1 }, '', '/?utm_source=x#sun')
    readLocation()
    expect(window.location.search).toBe('?utm_source=x')
    expect(window.history.state).toEqual({ keep: 1 })
  })

  it('a hand-typed old hash is routed too, once the address changes', () => {
    open('/')
    const seen: string[] = []
    const stop = subscribeLocation(() => seen.push(window.location.hash))
    window.history.pushState(null, '', '/#orrery?focus=Mars')
    window.dispatchEvent(new Event('observatory:location'))
    stop()
    expect(window.location.hash).toBe('#place=mars')
    expect(seen).toEqual(['#place=mars'])
  })
})

describe('homeTarget', () => {
  it.each([
    ['/orrery/', '#t=2012-08-25&focus=Mars', '/#t=2012-08-25&place=mars'],
    ['/orrery/', '', '/'],
    ['/sun/', '', '/#place=sun'],
    ['/orbit/', '#layers=satellites', '/#place=earth-orbit&tab=satellites'],
    ['/sky/', '#target=sbc:20000004', '/#sky=sbc:20000004&place=earth&tab=tonight'],
    ['/sky/', '', '/#place=earth&tab=tonight'],
    ['/', '#sun', '/#place=sun'],
    ['/orrery', '#orrery?focus=Mars', '/#place=mars'],
  ])('%s%s goes to %s', (path, hash, to) => {
    expect(homeTarget(path, hash)).toBe(to)
  })

  it('an address that is already home needs no rewrite', () => {
    expect(homeTarget('/', '#place=earth&tab=quakes')).toBeNull()
    expect(homeTarget('/', '')).toBeNull()
  })

  it('an unknown path is left to the 404', () => {
    expect(homeTarget('/nope/', '#layers=quakes')).toBeNull()
  })
})
