import { create } from 'zustand'

/**
 * Follow (#281): the objects a visitor stars, kept in this browser only. Every read and write
 * of storage is guarded, because a private window or blocked site data makes `localStorage`
 * throw; Follow then works for the visit and is forgotten, and nothing crashes.
 */

export const FOLLOW_KEY = 'observatory.next.follow.v1'

/** A visitor following more than this has pressed the star on everything; keep the newest. */
const MAX_FOLLOWED = 200

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** The stored keys, in the order followed; anything damaged reads as nothing. */
function readKeys(): string[] {
  try {
    const raw = storage()?.getItem(FOLLOW_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const keys = parsed.filter((k): k is string => typeof k === 'string' && k !== '')
    return [...new Set(keys)].slice(-MAX_FOLLOWED)
  } catch {
    return []
  }
}

function writeKeys(keys: readonly string[]): void {
  try {
    storage()?.setItem(FOLLOW_KEY, JSON.stringify(keys))
  } catch {
    // Storage is full or blocked: the star still works until the page closes.
  }
}

interface FollowState {
  /** Scene keys, in the order followed. */
  keys: readonly string[]
  toggle: (key: string) => void
}

// The Today hub ranks items about followed places higher (#287, `todayFeed.ts`); the corner's
// Following list (#288, `src/next/chrome/Following.tsx`) shows and flies to them.
export const useFollow = create<FollowState>((set, get) => ({
  keys: readKeys(),
  toggle: (key) => {
    const current = get().keys
    const next = current.includes(key)
      ? current.filter((k) => k !== key)
      : [...current, key].slice(-MAX_FOLLOWED)
    set({ keys: next })
    writeKeys(next)
  },
}))
