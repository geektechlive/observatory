import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** A fresh store, as a new page load makes it: it reads storage once, when the module loads. */
async function freshStore() {
  vi.resetModules()
  return import('@/next/destination/followStore')
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('the Follow store (#281)', () => {
  it('starts empty', async () => {
    const { useFollow } = await freshStore()
    expect(useFollow.getState().keys).toEqual([])
  })

  it('toggles an object on and off and keeps it in localStorage under a namespaced key', async () => {
    const { FOLLOW_KEY, useFollow } = await freshStore()
    useFollow.getState().toggle('Mars')
    expect(useFollow.getState().keys).toEqual(['Mars'])
    expect(FOLLOW_KEY).toMatch(/^observatory\.next\./)
    expect(JSON.parse(window.localStorage.getItem(FOLLOW_KEY) ?? 'null')).toEqual(['Mars'])
    useFollow.getState().toggle('Mars')
    expect(useFollow.getState().keys).toEqual([])
    expect(JSON.parse(window.localStorage.getItem(FOLLOW_KEY) ?? 'null')).toEqual([])
  })

  it('keeps the order they were followed in', async () => {
    const { useFollow } = await freshStore()
    useFollow.getState().toggle('naif:-31')
    useFollow.getState().toggle('Earth')
    expect(useFollow.getState().keys).toEqual(['naif:-31', 'Earth'])
  })

  it('survives a reload: a new page load reads what is stored', async () => {
    const first = await freshStore()
    first.useFollow.getState().toggle('Earth')
    const second = await freshStore()
    expect(second.useFollow.getState().keys).toEqual(['Earth'])
  })

  it('reads a damaged value as nothing, and drops entries that are not strings', async () => {
    const { FOLLOW_KEY } = await freshStore()
    window.localStorage.setItem(FOLLOW_KEY, '{not json')
    expect((await freshStore()).useFollow.getState().keys).toEqual([])
    window.localStorage.setItem(FOLLOW_KEY, JSON.stringify(['Earth', 3, null, 'Mars', 'Earth']))
    expect((await freshStore()).useFollow.getState().keys).toEqual(['Earth', 'Mars'])
    window.localStorage.setItem(FOLLOW_KEY, '{"a":1}')
    expect((await freshStore()).useFollow.getState().keys).toEqual([])
  })

  it('does not crash when storage throws (a private window): reads empty, still toggles in memory', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const { useFollow } = await freshStore()
    expect(useFollow.getState().keys).toEqual([])
    expect(() => {
      useFollow.getState().toggle('Earth')
    }).not.toThrow()
    expect(useFollow.getState().keys).toEqual(['Earth'])
  })

  it('does not crash when window.localStorage itself throws', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { useFollow } = await freshStore()
    expect(() => {
      useFollow.getState().toggle('Earth')
    }).not.toThrow()
  })

  it('caps what it keeps', async () => {
    const { useFollow } = await freshStore()
    for (let i = 0; i < 300; i += 1) useFollow.getState().toggle(`k${String(i)}`)
    expect(useFollow.getState().keys.length).toBeLessThanOrEqual(200)
  })
})
