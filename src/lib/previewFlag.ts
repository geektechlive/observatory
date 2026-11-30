/**
 * The redesign's preview switch (#276, ADR 0040). The new home (#274) lands on main piece by
 * piece behind it, so a default visitor sees no change until the flip (#292).
 *
 * `?next=1` turns the preview on and remembers it in this browser; `?next=0` turns it off and
 * forgets it. Either works on any path, on purpose: `/sun/?next=1` remembers the switch even
 * though only `/` shows the preview. Storage can be blocked (a private window, cleared site
 * data), so every access is guarded and the address alone still decides. The switch is read
 * once per page load; moving between the preview and the default site is a full page load
 * (main.tsx, NextHome). In the first load: no imports.
 */

export const PREVIEW_KEY = 'observatory.next'

export interface PreviewDecision {
  on: boolean
  /** What to do with the remembered switch: write it, remove it, or leave it. */
  store: 'set' | 'clear' | null
}

/** The decision from the query string and the remembered value (null when none). */
export function previewDecision(search: string, stored: string | null): PreviewDecision {
  const asked = new URLSearchParams(search).get('next')
  if (asked === '1') return { on: true, store: 'set' }
  if (asked === '0') return { on: false, store: 'clear' }
  return { on: stored === '1', store: null }
}

/** The preview replaces home only; every other view is the default site while it is on. */
export const showsPreview = (flagOn: boolean, view: string | null): boolean =>
  flagOn && view === 'earth'

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readStored(store: Storage | null): string | null {
  try {
    return store?.getItem(PREVIEW_KEY) ?? null
  } catch {
    return null
  }
}

/**
 * The switch as `readPreviewFlag` would answer it, without remembering or forgetting anything.
 * `viewRoute` asks it while the address is read, which happens before `main.tsx` reads the switch
 * (the store reads the address when its module loads).
 */
export function peekPreviewFlag(): boolean {
  return previewDecision(window.location.search, readStored(storage())).on
}

/** Reads the switch for this page load, remembering or forgetting it as the address asks. */
export function readPreviewFlag(): boolean {
  const store = storage()
  const decision = previewDecision(window.location.search, readStored(store))
  try {
    if (decision.store === 'set') store?.setItem(PREVIEW_KEY, '1')
    else if (decision.store === 'clear') store?.removeItem(PREVIEW_KEY)
  } catch {
    // Blocked storage: the preview still follows the address for this load.
  }
  return decision.on
}
