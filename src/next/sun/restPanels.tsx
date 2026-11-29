import { lazy } from 'react'

/**
 * The Sun console's below-the-fold panels, from the classic console's own lazy chunk, which
 * re-exports them (`SunConsoleRest`): the preview and the console share one file, and the console
 * loads no other because of the preview. Importing a panel, or its hook, from anywhere else would
 * split it into a chunk the classic Sun view fetches too.
 */
const load = () => import('@/components/consoles/SunConsoleRest')

export const CmePanel = lazy(() => load().then((m) => ({ default: m.CmePanel })))
export const SolarCyclePanel = lazy(() => load().then((m) => ({ default: m.SolarCyclePanel })))
export const SolarRegionsPanel = lazy(() => load().then((m) => ({ default: m.SolarRegionsPanel })))
export const SpaceWeatherStrip = lazy(() => load().then((m) => ({ default: m.SpaceWeatherStrip })))
export const SunImageryPanel = lazy(() => load().then((m) => ({ default: m.SunImageryPanel })))
export const SwpcAlertsPanel = lazy(() => load().then((m) => ({ default: m.SwpcAlertsPanel })))
