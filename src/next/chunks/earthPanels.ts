// The Earth stop's Climate tab (#283) takes these two panels from this one module, so they ship in
// one lazy chunk. Import them from here, never from their own files: a panel used by no other
// chunk would be split into a chunk of its own.
export { Co2Panel } from '@/components/panels/Co2Panel'
export { EpicPanel } from '@/components/panels/EpicPanel'
