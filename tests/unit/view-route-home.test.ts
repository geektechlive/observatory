import { afterEach, describe, expect, it } from 'vitest'

import { PREVIEW_KEY } from '@/lib/previewFlag'
import {
  homeTarget,
  legacyTarget,
  navigate,
  readLocation,
  subscribeLocation,
} from '@/lib/viewRoute'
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

describe('old addresses reach their stop in the preview (#289)', () => {
  it.each([
    ['/?next=1#focus=Mars', '/?next=1#place=mars'],
    ['/?next=1#orrery?focus=Mars', '/?next=1#place=mars'],
    ['/?next=1#/orrery?focus=Voyager+1', '/?next=1#place=Voyager%201'],
    ['/?next=1#sun', '/?next=1#place=sun'],
    ['/?next=1#orbit?layers=satellites', '/?next=1#place=earth-orbit&tab=satellites'],
    ['/?next=1#layers=quakes', '/?next=1#place=earth&tab=quakes'],
    ['/?next=1#earth?layers=aurora', '/?next=1#place=earth&tab=aurora'],
    [
      '/?next=1#sky?target=sbc:20000004&t=2026-11-14T22:00:00Z',
      '/?next=1#sky=sbc:20000004&skyat=2026-11-14T22:00:00Z&place=earth&tab=tonight',
    ],
    ['/?next=1#sky', '/?next=1#place=earth&tab=tonight'],
    ['/?next=1#place=earth&tab=quakes', '/?next=1#place=earth&tab=quakes'],
    ['/?next=1#__proto__=1&focus=constructor', '/?next=1#place=constructor'],
    ['/?next=1', '/?next=1'],
  ])('%s becomes %s', (from, to) => {
    expect(open(from)).toBe(to)
  })

  it('reads the view as home, so the preview shows', () => {
    open('/?next=1#sun')
    expect(readLocation().view).toBe('earth')
  })

  it('a switch remembered from an earlier visit routes too', () => {
    window.localStorage.setItem(PREVIEW_KEY, '1')
    expect(open('/#sun')).toBe('/#place=sun')
  })

  it('?next=0 beats a remembered switch', () => {
    window.localStorage.setItem(PREVIEW_KEY, '1')
    expect(open('/?next=0#layers=quakes')).toBe('/?next=0#layers=quakes')
  })

  it('routes /index.html as it does /, to the plain path', () => {
    window.history.replaceState(null, '', '/?next=1')
    expect(legacyTarget('/index.html', '#sun')).toBe('/#place=sun')
    expect(legacyTarget('/index.html', '#layers=quakes')).toBe('/#place=earth&tab=quakes')
    expect(legacyTarget('/index.html', '')).toBe('/')
    expect(legacyTarget('/', '')).toBeNull()
  })

  it('leaves the visitor’s saved layers alone: a layers link is a tab here, not a preference (#289)', () => {
    // The preview's Earth stop picks its layers by tab (`switchesFor`) and reads none from the
    // store, so an old `#layers=fires` link opens Hazards and weather instead. Before this, the
    // store read the hash at import time and saved those layers for the classic site.
    open('/?next=1#layers=fires')
    expect(layersFromHash(window.location.hash)).toBeNull()
    expect(window.location.hash).toBe('#place=earth&tab=hazards')
  })

  it('keeps the query string and the history state', () => {
    window.history.replaceState({ keep: 1 }, '', '/?next=1&utm_source=x#sun')
    readLocation()
    expect(window.location.search).toBe('?next=1&utm_source=x')
    expect(window.history.state).toEqual({ keep: 1 })
  })

  it('a hand-typed old hash is routed too, once the address changes', () => {
    open('/?next=1')
    const seen: string[] = []
    const stop = subscribeLocation(() => seen.push(window.location.hash))
    window.history.pushState(null, '', '/?next=1#orrery?focus=Mars')
    window.dispatchEvent(new Event('observatory:location'))
    stop()
    expect(window.location.hash).toBe('#place=mars')
    expect(seen).toEqual(['#place=mars'])
  })
})

describe('the default site is untouched (no switch)', () => {
  it.each([
    ['/#layers=quakes', '/#layers=quakes'],
    ['/#focus=Mars', '/#focus=Mars'],
    ['/#sun', '/sun/'],
    ['/#orrery?focus=Mars', '/orrery/#focus=Mars'],
    ['/#place=earth&tab=quakes', '/#place=earth&tab=quakes'],
  ])('%s stays %s', (from, to) => {
    expect(open(from)).toBe(to)
  })
})

describe('the preview routes `/` only, until the flip', () => {
  it.each(['/sun/?next=1#t=1', '/orrery/?next=1#focus=Mars', '/sky/?next=1#target=sbc:20000004'])(
    '%s is left as it is',
    (url) => {
      expect(open(url)).toBe(url)
    },
  )

  it('the orrery’s Sky view link still leaves the preview (the documented limit)', () => {
    open('/?next=1')
    navigate('/sky/?next=1#target=sbc:20000004&t=2026-11-14T22:00:00Z')
    expect(window.location.pathname).toBe('/sky/')
  })
})

describe('homeTarget in both states of the flip (#292)', () => {
  it.each([
    ['/orrery/', '#t=2012-08-25&focus=Mars', '/#t=2012-08-25&place=mars'],
    ['/orrery/', '', '/'],
    ['/sun/', '', '/#place=sun'],
    ['/orbit/', '#layers=satellites', '/#place=earth-orbit&tab=satellites'],
    ['/sky/', '#target=sbc:20000004', '/#sky=sbc:20000004&place=earth&tab=tonight'],
    ['/sky/', '', '/#place=earth&tab=tonight'],
    ['/', '#sun', '/#place=sun'],
    ['/orrery', '#orrery?focus=Mars', '/#place=mars'],
  ])('with every path routed, %s%s goes to %s', (path, hash, to) => {
    expect(homeTarget(path, hash, false, true)).toBe(to)
  })

  it('with the constant off, only the preview’s `/` is routed', () => {
    expect(homeTarget('/sun/', '', true, false)).toBeNull()
    expect(homeTarget('/', '#sun', false, false)).toBeNull()
    expect(homeTarget('/', '#sun', true, false)).toBe('/#place=sun')
  })

  it('an address that is already home needs no rewrite', () => {
    expect(homeTarget('/', '#place=earth&tab=quakes', false, true)).toBeNull()
    expect(homeTarget('/', '', false, true)).toBeNull()
  })

  it('an unknown path is left to the 404', () => {
    expect(homeTarget('/nope/', '#layers=quakes', false, true)).toBeNull()
  })
})
