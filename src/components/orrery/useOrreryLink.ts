import { useCallback, useEffect, useRef, useState } from 'react'

import { readLocation, replaceHash, subscribeLocation } from '@/lib/viewRoute'
import { simTimeAt, useOrreryClock } from '@/store/orreryClock'
import { useOrreryView } from '@/store/orreryView'

import { DEFAULT_PRESET } from './defaultView'
import { type FocusResolver, stepFocus } from './linkFocus'
import { clockIsLive, type OrreryLink, parseOrreryLink, serialiseOrreryLink } from './orreryLink'
import type { FocusPreset, OrreryRenderer, SceneKey } from './three/OrreryRenderer'

/** A scrub is many clock changes in a row; the address is written once it settles. */
const CLOCK_SETTLE_MS = 400
/** How often the address follows a playing clock (#246). */
const PLAYING_WRITE_MS = 5000

interface LinkOptions extends FocusResolver {
  renderer: OrreryRenderer | null
  selected: SceneKey | null
  preset: FocusPreset | null
  select: (key: SceneKey) => void
  applyPreset: (preset: FocusPreset) => void
  /**
   * Whether the object has a model for the "Look closer" view (#203). A link's `detail`
   * opens the view only when the focus resolved to an object this says yes to; otherwise
   * the focus stays, the inspector opens, and `detail` is dropped from the address.
   */
  hasModel: (key: string) => boolean
  /** Deselect: a guide lesson with no focus (#159) starts from a clean inspector. */
  clearSelection: () => void
}

export interface ApplyLinkOptions {
  /**
   * A lesson or button applying a link, not a pasted address (#159): a link without `t`
   * returns the clock to now, and one without a focus clears the selection, so the scene
   * shows the lesson and not what was open before it.
   */
  fresh?: boolean
}

const onOrrery = () => readLocation().view === 'orrery'

/** What a link asks for that has not been applied yet. */
type Pending = Pick<OrreryLink, 'focus' | 'preset' | 'detail'> & { fresh: boolean }

/**
 * The orrery's shareable link (#108, format in orreryLink.ts). On load, and when the
 * address is edited, it sets the clock (paused), then the preset or the focus once the
 * renderer and the object are there. After that it writes the address with
 * `replaceState` when the selection, the preset or the clock changes: never per frame,
 * and never a new history entry. The dial tabs still own the view (useHashView).
 */
export function useOrreryLink(o: LinkOptions): (link: OrreryLink, opts?: ApplyLinkOptions) => void {
  const pending = useRef<Pending | null>(null)
  // The Earth orbit view is opened once per link to a satellite (#158).
  const satOpened = useRef(false)
  // Bumped when the address brings a new link, to run the apply step again.
  const [linkSeq, setLinkSeq] = useState(0)
  const latest = useRef(o)
  useEffect(() => {
    latest.current = o
  })

  // The address from the page's state. Nothing is written while a link is still being
  // applied, or the page's defaults would overwrite it.
  const write = useRef(() => {
    if (pending.current || !onOrrery()) return
    const { selected: focus, preset: view } = latest.current
    const wallNow = Date.now()
    const clock = useOrreryClock.getState()
    const next = serialiseOrreryLink({
      t: clockIsLive(clock, wallNow) ? null : simTimeAt(clock, wallNow),
      focus,
      // The detail view is always on the selection (the store keeps it so).
      detail: focus !== null && useOrreryView.getState().detail === focus,
      // The camera's preset, kept beside a selection (choosing a preset leaves the
      // inspector open). The opening view needs no mention on its own.
      preset: view !== null && (focus !== null || view !== DEFAULT_PRESET) ? view : null,
    })
    if (window.location.hash !== next) replaceHash(next)
  })

  // The one path a link takes into the scene: the address on load and on edit, and the
  // guide's "Show me" (#159). Applying the same link twice works, because the camera is
  // not part of a link and may have moved since.
  const apply = useCallback((link: OrreryLink, opts?: ApplyLinkOptions) => {
    const fresh = opts?.fresh === true
    const clock = useOrreryClock.getState()
    if (link.t !== null) {
      // Pause first, then set: the clock must not run on between the two (#121).
      clock.pause()
      clock.setSimTime(link.t)
    } else if (fresh) {
      clock.resetToNow()
    }
    // A `detail` alone is applied too, only to be dropped from the address.
    if (link.focus !== null || link.preset !== null || link.detail) {
      pending.current = { focus: link.focus, preset: link.preset, detail: link.detail, fresh }
      satOpened.current = false
      setLinkSeq((n) => n + 1)
    }
  }, [])

  // Read the address now and whenever it is edited by hand.
  useEffect(() => {
    const read = () => {
      if (!onOrrery()) return
      apply(parseOrreryLink(window.location.hash))
    }
    read()
    return subscribeLocation(read)
  }, [apply])

  // Coming back to the tab (#189): the view kept in the store writes its link. The dial's
  // own effect (useHashView) puts the bare `/orrery/` in the same commit as this mounts, so
  // the write waits until that has run.
  useEffect(() => {
    const timer = setTimeout(write.current, 0)
    return () => {
      clearTimeout(timer)
    }
  }, [])

  const { renderer, catalog, settled, lookupFailed } = o
  useEffect(() => {
    const want = pending.current
    if (!want || !renderer) return
    // What the link names is requested and waited for by the shared step (linkFocus.ts), which
    // the redesign preview's address uses too.
    let key: string | null = null
    if (want.focus !== null) {
      const step = stepFocus(latest.current, want.focus, satOpened)
      if (!step.done) return
      key = step.key
    }
    satOpened.current = false
    pending.current = null
    const { select, applyPreset, clearSelection } = latest.current
    if (want.fresh && want.focus === null) clearSelection()
    // Select first: selecting clears the preset, and a link with both means the camera
    // is on the preset with the inspector open.
    if (key !== null) select(key)
    if (want.preset !== null) applyPreset(want.preset)
    // The detail view opens last, on the resolved focus, and only if it has a model.
    // Otherwise it is closed: the address no longer asks for it (back to a plain focus).
    const { openDetail, closeDetail } = useOrreryView.getState()
    if (want.detail && key !== null && latest.current.hasModel(key)) openDetail(key)
    else closeDetail()
    // An unknown focus, or a preset already showing, changes no state: write now.
    write.current()
  }, [
    renderer,
    catalog,
    settled,
    lookupFailed,
    linkSeq,
    o.sats.version,
    o.sats.allOn,
    o.smallBodies?.settled,
  ])

  const { selected, preset } = o
  // Opening or closing the detail view rewrites the address (never a new entry).
  const detail = useOrreryView((s) => s.detail)
  const shown = useRef({ selected, preset, detail })
  useEffect(() => {
    // The apply step clears the link before it selects, so a change seen while a link
    // still waits is the visitor's own choice: it replaces the link.
    const was = shown.current
    shown.current = { selected, preset, detail }
    // The Earth orbit view a satellite link opens itself (#158) is not the visitor's choice.
    const presetChanged = was.preset !== preset && !(satOpened.current && preset === 'orbit')
    // The apply step clears the link before it opens or closes the detail view, so a
    // change here while a link waits is the visitor's own.
    if (pending.current && (was.selected !== selected || presetChanged || was.detail !== detail)) {
      pending.current = null
    }
    write.current()
    let timer: ReturnType<typeof setTimeout> | undefined
    const unsubscribe = useOrreryClock.subscribe(() => {
      clearTimeout(timer)
      timer = setTimeout(write.current, CLOCK_SETTLE_MS)
    })
    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [selected, preset, detail])

  // While the clock plays the store doesn't change, so the address would keep the moment
  // Play was pressed (#246): rewrite it every few seconds (replaceState, never per frame).
  const playing = useOrreryClock((s) => s.playing)
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => {
      write.current()
    }, PLAYING_WRITE_MS)
    return () => {
      clearInterval(id)
    }
  }, [playing])
  return apply
}
