import { type RefObject, useEffect, useRef } from 'react'

/**
 * Closes a popover on Escape and on a press outside it (#288), the way the classic About popover
 * does. Escape is taken (`preventDefault`) so the orrery's own Esc, which deselects the chosen
 * object (#265), sees it used and leaves the object open. Focus goes back to `returnTo` after an
 * Escape, not after an outside press, which has moved it on purpose.
 */
export function useDismiss(
  open: boolean,
  inside: RefObject<HTMLElement | null>,
  returnTo: RefObject<HTMLElement | null>,
  onClose: () => void,
): void {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      close.current()
      returnTo.current?.focus()
    }
    const onPress = (e: PointerEvent) => {
      const target = e.target
      if (!(target instanceof Node)) return
      if (inside.current?.contains(target) || returnTo.current?.contains(target)) return
      close.current()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPress)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPress)
    }
  }, [open, inside, returnTo])
}
