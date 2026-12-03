import { useNow } from '@/hooks/useNow'
import { useSunMoon } from '@/hooks/useSunMoon'
import { formatPhaseTime, nextPhases } from '@/lib/moonPhases'

import type { TabContentProps } from '../../destination/registry'
import earth from '../../earth/earth.module.css'
import { Lead } from '../../earth/Lead'
import styles from '../moon.module.css'
import { MoonDisc } from '../MoonDisc'

/**
 * Now (#286): the phase and how much of the disc is lit, when the Moon rises and sets, the next
 * phase, then the Inspector's card for the Moon so nothing it showed is lost. Phase and rise and
 * set come from USNO through `/api/sun-moon`. When USNO does not answer, `useSunMoon` computes them
 * in the browser (#381, ADR 0041) and the tab says so in place of the USNO credit; only if that
 * cannot load either does the tab say it is unavailable. The next phase (worked out here, not
 * fetched) and the card are shown in every case. Rise and set are for the visitor's
 * place when they share it, else for Greenwich, in the browser's own clock: the label says which.
 */
/** The next phase is a day away at the nearest: a minute's refresh keeps it current. */
const NOW_REFRESH_MS = 60_000

export function MoonNowTab({ children }: TabContentProps) {
  const { data, isPending, isFallbackLocation, geoStatus, requestLocation } = useSunMoon()
  const now = useNow(NOW_REFRESH_MS).getTime()
  const next = nextPhases(now, 1)[0]
  const canLocate = geoStatus !== 'granted' && geoStatus !== 'unsupported'

  return (
    <div className={earth.tab ?? ''}>
      <div className={earth.section ?? ''}>
        {data ? (
          <div className={styles.head ?? ''}>
            <MoonDisc phase={data.curPhase} illum={data.fracIllum} />
            <div className={styles.lead ?? ''}>
              <Lead numbers={[{ value: `${String(data.fracIllum)}%`, label: 'illuminated' }]}>
                <span className={styles.phaseName ?? ''}>{data.curPhase}.</span>{' '}
                {next ? `Next: ${next.phase}, ${formatPhaseTime(next.ms)}.` : null}
              </Lead>
            </div>
          </div>
        ) : (
          <p className={styles.unavailable ?? ''} role="status">
            {isPending
              ? 'Loading the Moon’s phase…'
              : 'The phase and the rise and set times are unavailable: the USNO service is not answering.'}
            {next ? ` The next phase is ${next.phase}, ${formatPhaseTime(next.ms)}.` : ''}
          </p>
        )}
      </div>

      {data && (
        <dl className={earth.facts ?? ''} aria-label="Moonrise and moonset">
          <div>
            <dt>Moonrise</dt>
            <dd>{data.moon.rise ?? 'none today'}</dd>
          </div>
          <div>
            <dt>Moonset</dt>
            <dd>{data.moon.set ?? 'none today'}</dd>
          </div>
        </dl>
      )}
      {data && (
        <p className={earth.source ?? ''}>
          {isFallbackLocation
            ? 'Rise and set at Greenwich, in your time zone (your location is off).'
            : `Rise and set at ${data.lat.toFixed(1)}°, ${data.lon.toFixed(1)}°, in your time zone.`}
        </p>
      )}
      {canLocate && (
        <button
          type="button"
          className={styles.locate ?? ''}
          disabled={geoStatus === 'requesting'}
          onClick={requestLocation}
        >
          {geoStatus === 'requesting' ? 'Locating…' : 'Use my location'}
        </button>
      )}
      {children}
      <p className={earth.source ?? ''}>
        {data?.computed === true
          ? 'Phase, rise and set times computed in your browser, not by USNO, while USNO is not answering. Source: JPL Horizons (position).'
          : 'Sources: US Naval Observatory (phase, rise and set), JPL Horizons (position).'}
      </p>
    </div>
  )
}
