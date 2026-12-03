// The Launches tab (#284, and the Today hub's, #287) and the hub's News tab take their panels from
// this one module, so they ship in one lazy chunk. Import them from here, never from their own
// files: a panel used by no other chunk would be split into a chunk of its own.
export { LaunchPanel } from '@/components/panels/LaunchPanel'
export { SpaceNewsPanel } from '@/components/panels/SpaceNewsPanel'
