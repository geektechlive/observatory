import { useMemo } from 'react'

import { Label } from '@/components/ui/Label'
import { Readout } from '@/components/ui/Readout'
import { useCometsTonight } from '@/hooks/useCometsTonight'
import { useNow } from '@/hooks/useNow'
import { type SmallBodyEntry, smallBodyFacts, tonightLine } from '@/lib/orrery/smallBodyView'
import { findSkyTarget } from '@/lib/sky/tonightTarget'
import { useOrreryClock } from '@/store/orreryClock'
import { useUiStore } from '@/store/ui'

import { Distance } from './Distance'
import styles from './orrery.module.css'
import { formatSimUtc } from './simDate'
import { openSkyView } from './skyViewLink'

const SPAN_TEXT = {
  fine: 'JPL Horizons, daily samples with velocity',
  coarse: 'JPL Horizons, whole-path samples',
} as const

/**
 * A comet or interstellar object in the inspector (#99), from /api/orrery-smallbodies.
 * Only what the payload carries: v∞ and the discovery date exist for 1I, 2I and 3I alone,
 * and a comet with an osculating e just over 1 is not called hyperbolic.
 */
export function SmallBodyFacts({ entry, simMs }: { entry: SmallBodyEntry; simMs: number }) {
  const { body } = entry
  const f = smallBodyFacts(body, simMs)
  const sol = f.solution
  // The visitor's own shared location, never the Greenwich stand-in (#78); real time.
  const observer = useUiStore((s) => s.observer)
  // Real time, so recomputed once a minute, not on every frame of the orrery clock.
  const minute = Math.floor(useNow(60_000).getTime() / 60_000)
  const lat = observer && !observer.isFallback ? observer.lat : null
  const lon = observer && !observer.isFallback ? observer.lon : null
  const tonight = useMemo(
    () =>
      entry.group === 'asteroids' && lat !== null && lon !== null
        ? tonightLine(body, { lat, lon }, new Date(minute * 60_000))
        : null,
    [entry.group, body, lat, lon, minute],
  )
  return (
    <>
      <p className={styles.inspectorMeta ?? ''}>
        <Label>{f.kindLabel}</Label>
        <Label>{body.des}</Label>
        <Label>{`SPK-ID ${body.spkid}`}</Label>
      </p>
      {f.sunAu === null && (
        <p className={styles.inspectorText ?? ''} role="status">
          No JPL samples for this date. Positions are never extrapolated.
        </p>
      )}
      <dl className={styles.facts ?? ''}>
        {f.sunAu !== null && (
          <>
            <dt>From the Sun</dt>
            <dd>
              <Distance au={f.sunAu} />
            </dd>
          </>
        )}
        {entry.group === 'asteroids' && body.h !== null && (
          <>
            <dt>Absolute magnitude H</dt>
            <dd className={styles.inspectorText ?? ''}>{body.h.toFixed(2)}</dd>
          </>
        )}
        <dt>Eccentricity</dt>
        <dd className={styles.inspectorText ?? ''}>
          {f.e.toFixed(4)}
          {f.hyperbolic ? ' · hyperbolic (e > 1): the Sun cannot hold it' : ''}
        </dd>
        {f.vInfKms !== null && (
          <>
            <dt>Speed far from the Sun</dt>
            <dd>
              <Readout value={f.vInfKms.toFixed(1)} unit="km/s" /> <Label>v∞</Label>
            </dd>
          </>
        )}
        {f.discovered !== null && (
          <>
            <dt>Discovered</dt>
            <dd className={styles.inspectorText ?? ''}>{f.discovered}</dd>
          </>
        )}
        {sol && (
          <>
            <dt>Orbit solution</dt>
            <dd className={styles.inspectorText ?? ''}>
              {[
                sol.ref,
                sol.date && `computed ${sol.date}`,
                sol.observations !== null && `${String(sol.observations)} observations`,
                sol.dataArc &&
                  `fitted to observations from ${sol.dataArc.from} to ${sol.dataArc.to}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </dd>
          </>
        )}
        {f.solutionAtDate !== null && (
          <>
            <dt>At this date</dt>
            <dd className={styles.inspectorText ?? ''}>
              {f.solutionAtDate === 'observed'
                ? 'Inside the observations the orbit is fitted to'
                : 'Outside the observations the orbit is fitted to: extrapolated from them'}
            </dd>
          </>
        )}
        {f.span !== null && (
          <>
            <dt>Position from</dt>
            <dd className={styles.inspectorText ?? ''}>{SPAN_TEXT[f.span]}</dd>
          </>
        )}
        <dt>Sample time</dt>
        <dd className={styles.inspectorText ?? ''}>{formatSimUtc(simMs)}</dd>
      </dl>
      {tonight && <p className={styles.inspectorText ?? ''}>{tonight}</p>}
      <SkyViewButton entryKey={entry.key} />
      <p className={styles.inspectorText ?? ''}>
        {body.coarse
          ? 'Its line is its path as JPL Horizons samples it.'
          : 'Its orbit line is drawn from its orbital elements (Sun’s pull only), as a line: the marker is placed only from JPL’s samples.'}
      </p>
    </>
  )
}

/**
 * "See it in your sky" (#99 item 5): the sky view reads the Tonight slice only, so the
 * button shows only for an object that slice holds, and says so for one it does not. The
 * slice is about 11 kB; it is fetched once a small body is selected, and shared with the
 * Bright asteroids switch.
 */
function SkyViewButton({ entryKey }: { entryKey: string }) {
  const { data } = useCometsTonight()
  if (!data) return null
  if (!findSkyTarget(data, entryKey)) {
    return (
      <p className={styles.inspectorText ?? ''}>
        No sky view for this object: it is not in this week’s Tonight list.
      </p>
    )
  }
  return (
    <button
      type="button"
      className={styles.chipBtn ?? ''}
      onClick={() => {
        // The address becomes Earth's Tonight's sky tab (the router rewrites `/sky/#target=`); the
        // view shows the sky at this clock's moment, or live when the clock is at real time.
        openSkyView(entryKey, useOrreryClock.getState(), Date.now())
      }}
    >
      See it in your sky
    </button>
  )
}
