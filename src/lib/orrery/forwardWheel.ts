/**
 * A wheel over an orrery label, handed to the canvas (#272). The labels are buttons that take
 * the pointer, so a wheel over one would never reach OrbitControls on the canvas. The copy
 * carries what the controls and the zoom gates read (deltas, delta mode, the pointer's place,
 * the modifier keys: a trackpad pinch is a wheel with ctrlKey). It does not bubble, so
 * bubble-phase listeners above the canvas see only the original; capture listeners above it
 * (the drift's hold on window, the zoom gates on the canvas host) see the copy as well, and the
 * window's see both. When the canvas cancels the copy
 * (the controls zoomed), the original is cancelled too, so the page scrolls, or the browser
 * zooms, exactly when it would over the canvas. No imports.
 */
export function forwardWheel(e: WheelEvent, target: EventTarget): void {
  const copy = new WheelEvent('wheel', {
    deltaX: e.deltaX,
    deltaY: e.deltaY,
    deltaZ: e.deltaZ,
    deltaMode: e.deltaMode,
    clientX: e.clientX,
    clientY: e.clientY,
    screenX: e.screenX,
    screenY: e.screenY,
    ctrlKey: e.ctrlKey,
    metaKey: e.metaKey,
    shiftKey: e.shiftKey,
    altKey: e.altKey,
    buttons: e.buttons,
    bubbles: false,
    cancelable: true,
  })
  if (!target.dispatchEvent(copy)) e.preventDefault()
}
