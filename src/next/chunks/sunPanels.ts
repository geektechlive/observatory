// The Sun stop's below-the-fold tabs (#285) take these panels from this one module, so they ship in
// one lazy chunk. Import them from here, never from their own files: a panel used by no other
// chunk would be split into a chunk of its own.
export { CmePanel } from '@/components/panels/CmePanel'
export { SolarCyclePanel } from '@/components/panels/SolarCyclePanel'
export { SolarRegionsPanel } from '@/components/panels/SolarRegionsPanel'
export { SpaceWeatherStrip } from '@/components/panels/SpaceWeatherStrip'
export { SunImageryPanel } from '@/components/panels/SunImageryPanel'
export { SwpcAlertsPanel } from '@/components/panels/SwpcAlertsPanel'
