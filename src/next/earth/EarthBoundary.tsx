import { Component, type ReactNode } from 'react'

interface State {
  failed: boolean
}

/**
 * Keeps the Earth stop's markers from taking the page down: if their chunk fails to load or the
 * layer throws, Earth stays as the orrery draws it, without the markers, and the panel beside it
 * is untouched. Renders nothing for the failure; the console says why. (A boundary has to be a
 * class: React has no hook for it.)
 */
export class EarthBoundary extends Component<{ children: ReactNode; label?: string }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  override componentDidCatch(error: Error): void {
    // The Today hub's scene layer (#287) uses it too, with its own name.
    console.error(`${this.props.label ?? 'Earth markers'} failed:`, error)
  }

  override render() {
    return this.state.failed ? null : this.props.children
  }
}
