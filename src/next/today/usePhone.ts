import { useSyncExternalStore } from 'react'

/** Where the orrery page's own phone layout starts (`orrery.module.css`: `width <= 899px`). */
const PHONE_QUERY = '(width <= 899px)'

function subscribe(onChange: () => void): () => void {
  const list = window.matchMedia(PHONE_QUERY)
  list.addEventListener('change', onChange)
  return () => {
    list.removeEventListener('change', onChange)
  }
}

const snapshot = () => window.matchMedia(PHONE_QUERY).matches

/** Whether the window is a phone's width, following it as it changes. */
export const usePhone = (): boolean => useSyncExternalStore(subscribe, snapshot, () => false)
