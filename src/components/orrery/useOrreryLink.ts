import { useCallback, useEffect, useRef, useState } from 'react'

import { useOrreryClock } from '@/store/orreryClock'
import { useOrreryView } from '@/store/orreryView'

import { type FocusResolver, stepFocus } from './linkFocus'
import type { OrreryLink } from './orreryLink'
import type { FocusPreset, OrreryRenderer, SceneKey } from './three/OrreryRenderer'

interface LinkOptions extends FocusResolver {
  renderer: OrreryRenderer | null
  selected: SceneKey | null
  preset: FocusPreset | null
  select: (key: SceneKey) => void
  /** `landing` is the pick the preset's flight arrives on, when a link names both (#386). */
  applyPreset: (preset: FocusPreset, landing?: string) => void
  /**
   * Whether the object has a model for the "Look closer" view (#203). A link's `detail`
   * opens the view only when the focus resolved to an object this says yes to; otherwise
   * the focus stays and the inspector opens.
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

/** What a link asks for that has not been applied yet. */
type Pending = Pick<OrreryLink, 'focus' | 'preset' | 'detail'> & { fresh: boolean }

/**
 * The path a link takes into the scene: the guide's "Show me" (#159) applies one. It sets the clock
 * (paused), then the preset or the focus once the renderer and the object are there. The address
 * is not read or written here since the flip (#292): the home's address is `place=`, `tab=` and the
 * scene time `t=` (`src/next/destination/DestinationAddress.tsx`, `useSceneTime.ts`, #382), and an
 * old `/orrery/#focus=…` link is rewritten to it before the page renders (`preset` and `detail`
 * are dropped there).
 */
export function useOrreryLink(o: LinkOptions): (link: OrreryLink, opts?: ApplyLinkOptions) => void {
  const pending = useRef<Pending | null>(null)
  // The Earth orbit view is opened once per link to a satellite (#158).
  const satOpened = useRef(false)
  // Bumped when a link is applied, to run the apply step again.
  const [linkSeq, setLinkSeq] = useState(0)
  const latest = useRef(o)
  useEffect(() => {
    latest.current = o
  })

  // The one path a link takes into the scene: the guide's "Show me" (#159). Applying the same link
  // twice works, because the camera is not part of a link and may have moved since.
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
    // A `detail` alone is applied too: it closes the detail view.
    if (link.focus !== null || link.preset !== null || link.detail) {
      pending.current = { focus: link.focus, preset: link.preset, detail: link.detail, fresh }
      satOpened.current = false
      setLinkSeq((n) => n + 1)
    }
  }, [])

  const { renderer, catalog, settled, lookupFailed } = o
  useEffect(() => {
    const want = pending.current
    if (!want || !renderer) return
    // What the link names is requested and waited for by the shared step (linkFocus.ts), which
    // the home's address uses too.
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
    // A link with both: the preset takes the camera and its flight ends on the pick, so the
    // destination panel's landing is the pick's (#386), as openOrbit's is for a satellite.
    if (want.preset !== null) applyPreset(want.preset, key ?? undefined)
    // The detail view opens last, on the resolved focus, and only if it has a model.
    // Otherwise it is closed: the address no longer asks for it (back to a plain focus).
    const { openDetail, closeDetail } = useOrreryView.getState()
    if (want.detail && key !== null && latest.current.hasModel(key)) openDetail(key)
    else closeDetail()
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
  }, [selected, preset, detail])

  return apply
}
