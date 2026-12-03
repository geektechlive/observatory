import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

import type { OrreryStage } from '@/components/orrery/OrreryPage'
import type { OrreryRenderer } from '@/components/orrery/three/OrreryRenderer'

import { OPENING_CAPTIONS } from './captions'
import { rateText } from './rateText'
import { markSkipped, type OpeningHandle, runOpening, type SweepTick } from './runOpening'

/** How long the poster fades out, ms (opening.module.css `--poster-fade`). */
export const POSTER_FADE_MS = 400
/** The sweep waits this long for the craft data; past it, it plays without the trails. */
export const CRAFT_WAIT_MS = 8000
/** Whatever happens, the poster is gone by here: it must never cover the page for good. */
export const POSTER_FAILSAFE_MS = 25_000
/** A caption stays up this long after it appears, ms, unless the next one comes first. */
const CAPTION_HOLD_MS = 2400

/** Reaching the Skip button, or holding a modifier, is not a request to skip. */
const KEYS_THAT_DO_NOT_SKIP = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta'])

export type SweepPhase = 'idle' | 'running' | 'done' | 'skipped'
export type PosterPhase = 'shown' | 'lifting' | 'gone'

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

interface Options {
  /** The readout's root: the sweep writes the date, rate and captions into it each frame. */
  hud: RefObject<HTMLDivElement | null>
  /** A polite live region: each caption is announced once, then "Live". */
  live: RefObject<HTMLElement | null>
  stage: OrreryStage
  reducedMotion: boolean
  /** The orrery's code failed to load. */
  loadFailed: boolean
  /** Go straight to the page: an address named a place (#281). */
  skipOpening?: boolean
}

/**
 * The opening's state (#280): the poster that covers the load, and the sweep behind it. The
 * poster lifts when the sweep starts, or when it is clear there will be none: the renderer
 * failed or was lost, the code did not load, motion is reduced. It never stays for a failure
 * message to hide behind.
 */
export function useOpening({
  hud,
  live,
  stage,
  reducedMotion,
  loadFailed,
  skipOpening = false,
}: Options) {
  const [sweep, setSweep] = useState<SweepPhase>('idle')
  const [lifted, setLifted] = useState(false)
  const [gone, setGone] = useState(false)
  const [craftWaited, setCraftWaited] = useState(false)
  const handle = useRef<OpeningHandle | null>(null)
  // A tap or key before the sweep starts means it never does.
  const [skipEarly, setSkipEarly] = useState(skipOpening)
  // The renderer the sweep played on, and the one it has ended on. A renderer after the first (a
  // restart after a lost context) has no opening to give again.
  const playedFor = useRef<OrreryRenderer | null>(null)
  const finishedFor = useRef<OrreryRenderer | null>(null)
  // Read when the sweep would start (a later change is handled by its own effect below).
  const reduced = useRef(reducedMotion)
  useEffect(() => {
    reduced.current = reducedMotion
  }, [reducedMotion])

  const lift = useCallback(() => {
    setLifted(true)
  }, [])

  // A failure of any kind lifts it, so the message under it can be read (derived, not set).
  const unavailable = stage.mode === 'unavailable'
  const lifting = lifted || unavailable || loadFailed
  const poster: PosterPhase = gone ? 'gone' : lifting ? 'lifting' : 'shown'

  // The poster fades, then it is gone.
  useEffect(() => {
    if (!lifting) return
    const id = window.setTimeout(
      () => {
        setGone(true)
      },
      reduced.current ? 0 : POSTER_FADE_MS,
    )
    return () => {
      window.clearTimeout(id)
    }
  }, [lifting])

  useEffect(() => {
    const id = window.setTimeout(lift, POSTER_FAILSAFE_MS)
    return () => {
      window.clearTimeout(id)
    }
  }, [lift])

  const webgl = stage.mode === 'webgl'
  useEffect(() => {
    if (!webgl) return
    const id = window.setTimeout(() => {
      setCraftWaited(true)
    }, CRAFT_WAIT_MS)
    return () => {
      window.clearTimeout(id)
    }
  }, [webgl])

  // The renderer is up: the poster's business. Only the sweep's start waits for the craft data.
  const up = webgl ? stage.renderer : null
  const cut = reducedMotion || skipEarly

  // No sweep to play (reduced motion, a tap or key under the poster, a restart): mark it and lift
  // the poster as soon as the renderer is up, whatever the craft data is doing.
  useEffect(() => {
    if (!up || finishedFor.current === up) return
    const replay = playedFor.current !== null && playedFor.current !== up
    if (!cut && !replay) return
    markSkipped(up)
    setSweep('skipped')
    lift()
  }, [up, cut, lift])

  // The sweep starts once the craft are in (or the wait for them is over).
  const renderer = up && !skipEarly && (stage.craft !== 'pending' || craftWaited) ? up : null

  useEffect(() => {
    if (!renderer || reduced.current || finishedFor.current === renderer) return
    if (playedFor.current !== null && playedFor.current !== renderer) return
    let cleaning = false
    let shown = -1
    let changedAt = 0
    // The readout's nodes, found once the first frame has drawn it (outside React's render).
    let nodes: Record<
      'day' | 'year' | 'rate' | 'caption' | 'captionYear' | 'captionText',
      HTMLElement | null
    > | null = null
    const find = () => {
      const root = hud.current
      if (!root) return null
      const get = (k: string) => root.querySelector<HTMLElement>(`[data-hud="${k}"]`)
      return {
        day: get('day'),
        year: get('year'),
        rate: get('rate'),
        caption: get('caption'),
        captionYear: get('caption-year'),
        captionText: get('caption-text'),
      }
    }
    const onTick = (t: SweepTick) => {
      nodes ??= find()
      if (!nodes) return
      const d = new Date(t.simMs)
      if (nodes.day)
        nodes.day.textContent = `${String(d.getUTCDate())} ${MONTHS[d.getUTCMonth()] ?? ''}`
      if (nodes.year) nodes.year.textContent = String(d.getUTCFullYear())
      if (nodes.rate) nodes.rate.textContent = rateText(t.rate)
      const el = nodes.caption
      if (!el) return
      const now = performance.now()
      const caption = OPENING_CAPTIONS[t.caption]
      if (t.caption !== shown && caption) {
        shown = t.caption
        changedAt = now
        if (nodes.captionYear) {
          nodes.captionYear.textContent = String(new Date(caption.atMs).getUTCFullYear())
        }
        if (nodes.captionText) nodes.captionText.textContent = caption.text
        // Announced once, when it first appears (the counter stays aria-hidden).
        if (live.current)
          live.current.textContent = `${String(new Date(caption.atMs).getUTCFullYear())}: ${caption.text}`
      }
      el.dataset['on'] = String(shown >= 0 && now - changedAt < CAPTION_HOLD_MS)
    }
    const h = runOpening(renderer, {
      onTick,
      onEnd: (how) => {
        // A cleanup's cut is not the end of the opening: only a finish or a skip is.
        if (!cleaning) {
          finishedFor.current = renderer
          if (live.current) live.current.textContent = 'Live'
          // The Skip button held focus and is about to be removed: hand focus to the stage, so a
          // keyboard visitor keeps their place. Focus on the page body is left alone: moving it
          // would make the stage the sequential-focus starting point, and the first Tab after a
          // sweep nobody touched would skip the skip link (#374).
          const active = document.activeElement
          if (active && hud.current?.contains(active)) {
            document
              .querySelector<HTMLElement>('[data-orrery-page] [aria-label="Orrery"]')
              ?.focus({ preventScroll: true })
          }
        }
        handle.current = null
        setSweep(how)
      },
    })
    handle.current = h
    playedFor.current = renderer
    setSweep('running')
    lift()
    return () => {
      cleaning = true
      h.cancel()
      handle.current = null
    }
  }, [renderer, lift, hud, live])

  // A visitor who turns reduced motion on while it runs gets the cut.
  useEffect(() => {
    if (reducedMotion) handle.current?.skip()
  }, [reducedMotion])

  // Skip: a tap, a key, or the visible button. Tab and the modifier keys do not skip, so a
  // keyboard visitor can reach the button.
  const skipTimer = useRef(0)
  const skip = useCallback(() => {
    const h = handle.current
    if (!h) {
      if (!finishedFor.current) setSkipEarly(true)
      return
    }
    // After the event's other listeners: the renderer's own capture listener holds the drift on
    // the same key or press, and the arrival at home that follows the cut must free it, not
    // the reverse (listener order is not ours to rely on).
    window.clearTimeout(skipTimer.current)
    skipTimer.current = window.setTimeout(() => {
      h.skip()
    }, 0)
  }, [])
  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (!KEYS_THAT_DO_NOT_SKIP.has(e.key)) skip()
    },
    [skip],
  )
  useEffect(
    () => () => {
      window.clearTimeout(skipTimer.current)
    },
    [],
  )
  const waiting = (sweep === 'idle' || sweep === 'running') && !unavailable
  useEffect(() => {
    if (!waiting) return
    window.addEventListener('pointerdown', skip, { capture: true })
    window.addEventListener('keydown', onKey, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', skip, { capture: true })
      window.removeEventListener('keydown', onKey, { capture: true })
    }
  }, [waiting, skip, onKey])

  return {
    sweep,
    poster,
    skip,
  }
}
