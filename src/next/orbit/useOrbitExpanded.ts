import { useDestination } from '../destination/destinationStore'

/**
 * Whether the open Earth orbit panel is expanded. The stop serves many objects (every satellite),
 * and the store keeps one object's state at a time (`at`) and forgets it when another is chosen, so
 * "expanded with some object open" is "expanded" here.
 */
export function useOrbitExpanded(): boolean {
  return useDestination((s) => s.expanded && s.at !== null)
}
