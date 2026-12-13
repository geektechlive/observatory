/**
 * A pinch that starts on an orrery label, handed to the canvas (#393). A touch belongs to the
 * element it lands on, so OrbitControls on the canvas never saw a finger that came down on a
 * label button. One finger stays the label's, so a tap opens it. Once two fingers are down, the
 * canvas captures each finger that is on a label and gets a copy of its `pointerdown`, from where
 * the finger is now; from then on the browser sends that finger's real moves and lift to the
 * canvas, and nothing more is forwarded. The copy bubbles, as a finger on the canvas does, so the
 * host's own tap and pinch tracking count it. The labels need `touch-action: none` (as the canvas
 * has), or the browser takes the pinch as a page zoom. No imports.
 *
 * Returns a function that stops listening.
 */
export function handPinchToCanvas(layer: HTMLElement, canvas: HTMLElement): () => void {
  /** Fingers on a label, each by its latest event. */
  const onLabels = new Map<number, PointerEvent>()
  /** Fingers the canvas has, its own and the ones handed over. */
  const onCanvas = new Set<number>()
  /** A copy is being dispatched: not a new finger. */
  let handing = false

  const handOver = () => {
    if (onLabels.size === 0 || onLabels.size + onCanvas.size < 2) return
    const fingers = [...onLabels.values()]
    onLabels.clear()
    for (const finger of fingers) {
      try {
        canvas.setPointerCapture(finger.pointerId)
      } catch {
        continue // The finger has lifted: the browser no longer knows it.
      }
      onCanvas.add(finger.pointerId)
      handing = true
      canvas.dispatchEvent(downCopy(finger))
      handing = false
    }
  }

  // The first finger of a gesture: whatever is still listed is from a lift nobody saw.
  const startAfresh = (e: PointerEvent) => {
    if (!e.isPrimary) return
    onLabels.clear()
    onCanvas.clear()
  }
  const onLabelDown = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return
    startAfresh(e)
    onLabels.set(e.pointerId, e)
    handOver()
  }
  const onLabelMove = (e: PointerEvent) => {
    if (onLabels.has(e.pointerId)) onLabels.set(e.pointerId, e)
  }
  const onLabelLift = (e: PointerEvent) => {
    onLabels.delete(e.pointerId)
  }
  const onCanvasDown = (e: PointerEvent) => {
    if (handing || e.pointerType !== 'touch') return
    startAfresh(e)
    onCanvas.add(e.pointerId)
    handOver()
  }
  const onCanvasLift = (e: PointerEvent) => {
    onCanvas.delete(e.pointerId)
  }

  const listening = new AbortController()
  const options = { signal: listening.signal }
  layer.addEventListener('pointerdown', onLabelDown, options)
  layer.addEventListener('pointermove', onLabelMove, options)
  canvas.addEventListener('pointerdown', onCanvasDown, options)
  for (const type of ['pointerup', 'pointercancel'] as const) {
    layer.addEventListener(type, onLabelLift, options)
    canvas.addEventListener(type, onCanvasLift, options)
  }
  return () => {
    listening.abort()
  }
}

function downCopy(e: PointerEvent): PointerEvent {
  return new PointerEvent('pointerdown', {
    pointerId: e.pointerId,
    pointerType: e.pointerType,
    isPrimary: e.isPrimary,
    clientX: e.clientX,
    clientY: e.clientY,
    screenX: e.screenX,
    screenY: e.screenY,
    button: 0,
    buttons: 1,
    bubbles: true,
    cancelable: true,
  })
}
