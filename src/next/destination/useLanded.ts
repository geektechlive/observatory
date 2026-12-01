import { useState, useSyncExternalStore } from 'react'

import { useReducedMotion } from '@/hooks/useReducedMotion'

/** The orrery page's canvas host: it carries the stage mode and holds the canvas. */
const HOST = '[data-orrery-mode]'
/** The orrery page's stage (`OrreryPage`), the host's parent. */
const STAGE = '[data-orrery-stage]'
const WATCHED = ['data-orrery-landed', 'data-orrery-webgl', 'data-orrery-mode']

const hostNode = (): Element | null => document.querySelector(HOST)

/**
 * Whether the camera is in on `objectKey` (#349, `docs/reference/orrery.md` "Landed"). The canvas
 * writes `data-orrery-landed` = the pick's key once its flight has landed and clears it when
 * another starts. Open at once when there is nothing to wait for: no stage, WebGL failed (the stage
 * says `unavailable`) or reduced motion (a cut lands at once anyway).
 *
 * The attribute is read through a MutationObserver on the canvas host, where the canvas itself
 * may not exist yet (the renderer is still loading): the observer watches the three attributes
 * and the canvas arriving, no polling and no frame loop.
 */
function readLanded(key: string): boolean {
  const host = hostNode()
  // A stage with no host yet is still being drawn: wait for it. No stage at all: nothing to wait for.
  if (!host) return document.querySelector(STAGE) === null
  if (host.getAttribute('data-orrery-mode') === 'unavailable') return true
  const canvas = host.querySelector('canvas[data-orrery-webgl]')
  return canvas !== null && canvas.getAttribute('data-orrery-landed') === key
}

/**
 * The stage always exists with the page; the canvas host and the canvas come and go inside it. Its
 * attributes are watched through the subtree (the three above only), and its direct children alone
 * for a host arriving: the label layer's own text changes every frame and must not ask.
 */
function subscribe(onChange: () => void): () => void {
  const root = document.querySelector(STAGE) ?? hostNode()
  if (!root) return () => undefined
  const attributes = new MutationObserver(onChange)
  attributes.observe(root, { attributes: true, attributeFilter: WATCHED, subtree: true })
  const children = new MutationObserver(onChange)
  children.observe(root, { childList: true })
  return () => {
    attributes.disconnect()
    children.disconnect()
  }
}

export function useLanded(objectKey: string): boolean {
  const reduced = useReducedMotion()
  const landed = useSyncExternalStore(
    subscribe,
    () => readLanded(objectKey),
    () => true,
  )
  // Once in, the panel stays: a preset or a drag with it open clears the mark (a new camera
  // move, not a new pick), and the panel is not that flight's to close. Another object waits again.
  const [openedFor, setOpenedFor] = useState<string | null>(null)
  if (landed && openedFor !== objectKey) setOpenedFor(objectKey)
  return reduced || landed || openedFor === objectKey
}
