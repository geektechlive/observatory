import { Component, type ReactNode } from 'react'

import { ErrorBoundary } from '@/components/ui/ErrorBoundary'

interface Props {
  children: ReactNode
  label: string
  /** Called once when something below throws while rendering. */
  onError: () => void
}

interface State {
  error: Error | null
}

/** Throws what it was given, so the shared boundary around it shows its usual message. */
function Rethrow({ error }: { error: Error }): never {
  throw error
}

/**
 * The orrery's error boundary, with a word to the opening (#280): when the page throws while
 * rendering it never reports its stage, so without this the poster would cover "Data
 * unavailable" until its failsafe. It shows the same message as the shared `ErrorBoundary` (by
 * handing the error to one), and calls `onError` so the poster lifts at once. (A boundary has to
 * be a class: React has no hook for it.)
 */
export class ReportingBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  override componentDidCatch(): void {
    this.props.onError()
  }

  override render() {
    if (this.state.error) {
      return (
        <ErrorBoundary label={this.props.label}>
          <Rethrow error={this.state.error} />
        </ErrorBoundary>
      )
    }
    return this.props.children
  }
}
