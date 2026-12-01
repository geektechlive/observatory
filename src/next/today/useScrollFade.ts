import { type RefObject, useLayoutEffect } from 'react'

import { fadeEdge } from '../destination/tabFade'

/**
 * Sets `data-fade` ("start", "end" or "both") on the hub's tab panel when it scrolls up and down
 * and has more beyond an edge (#353), the way the tab row does for its sideways scroll
 * (`Tabs.tsx`, `tabFade.ts`); the stylesheet turns it into a mask. A panel with nothing beyond an
 * edge has no attribute. `watch` changes when the content does (the tab, the feed, Expand); a size
 * change or a scroll is heard on its own.
 */
export function useScrollFade(hub: RefObject<HTMLElement | null>, watch: readonly unknown[]): void {
  useLayoutEffect(() => {
    const root = hub.current
    if (!root) return
    // Only the panel: the hub also holds Expand, which the phone sheet draws in the handle's row
    // above the hub's own box, and a mask on the hub would clip it away (#354).
    const scrollers = () => {
      const panel = root.querySelector<HTMLElement>('[data-destination-panel]')
      return panel ? [panel] : []
    }
    const update = () => {
      for (const el of scrollers()) {
        const edge = fadeEdge(el.scrollTop, el.clientHeight, el.scrollHeight)
        if (edge === undefined) delete el.dataset['fade']
        else el.dataset['fade'] = edge
      }
    }
    update()
    const targets = scrollers()
    for (const el of targets) el.addEventListener('scroll', update, { passive: true })
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    const mutate = typeof MutationObserver === 'undefined' ? null : new MutationObserver(update)
    for (const el of targets) {
      resize?.observe(el)
      if (el.firstElementChild) resize?.observe(el.firstElementChild)
      mutate?.observe(el, { childList: true, subtree: true })
    }
    return () => {
      for (const el of targets) {
        el.removeEventListener('scroll', update)
        delete el.dataset['fade']
      }
      resize?.disconnect()
      mutate?.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `watch` is the caller's own list.
  }, watch)
}
