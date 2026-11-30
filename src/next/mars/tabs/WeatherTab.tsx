import { MarsWeatherPanel, useMarsWeather } from '@/components/consoles/SkyConsoleRest'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { useNow } from '@/hooks/useNow'

import earth from '../../earth/earth.module.css'
import { Lead, type LeadNumber } from '../../earth/Lead'
import { Plate } from '../../earth/Plate'
import { readingAge, readingDate, solarTime } from '../marsReading'

/** A reading older than this many days is called out as not today's weather. */
const STALE_DAYS = 3
const HOUR_MS = 3_600_000

const OLD = ' NASA’s feed has nothing newer, so this is not today’s weather.'
const UNREADABLE = ' The reading’s date could not be read, so it may be old.'

function readingLine(sol: number, date: string, age: number | null): string {
  const when =
    age === null
      ? ''
      : age === 0
        ? ' (today)'
        : ` (${String(age)} ${age === 1 ? 'day' : 'days'} ago)`
  return `Sol ${sol.toLocaleString('en-US')}, ${date === '' ? 'no date given' : readingDate(date)}${when}.`
}

const deg = (v: number | null) => (v === null ? null : `${String(Math.round(v))}°C`)

/**
 * Weather (#286): Curiosity's REMS station at Gale Crater, with the reading's own date and age up
 * front. The feed answers, but its newest sol can be months old (#267: it once answered with a
 * WordPress error), and the console panel's age stamp is the moment this site asked NASA, not when
 * the rover measured. So the lead says which sol and which Earth date the numbers are from, how
 * many days ago that was, and, past a few days, that it is not today's weather. With no answer it
 * says so and shows nothing. Sunrise and sunset are Mars local solar time, labelled as that.
 */
export function WeatherTab() {
  const { data, isPending } = useMarsWeather()
  const now = useNow(HOUR_MS).getTime()
  const age = data ? readingAge(data.terrestrialDate, now) : null
  const stale = age !== null && age > STALE_DAYS
  const numbers: LeadNumber[] = []
  if (data) {
    const high = deg(data.maxTemp)
    const low = deg(data.minTemp)
    if (high) numbers.push({ value: high, label: 'high' })
    if (low) numbers.push({ value: low, label: 'low' })
  }
  // An unreadable date cannot be aged, so it is never taken for a fresh reading.
  const warning = age === null ? UNREADABLE : stale ? OLD : ''
  const sentence = data ? `${readingLine(data.sol, data.terrestrialDate, age)}${warning}` : ''
  const sunrise = data ? solarTime(data.sunrise) : null
  const sunset = data ? solarTime(data.sunset) : null

  return (
    <div className={earth.tab ?? ''}>
      {data ? (
        <Lead numbers={numbers}>{sentence}</Lead>
      ) : (
        <p className={earth.loading ?? ''} role="status">
          {isPending
            ? 'Loading the last reading…'
            : 'Curiosity’s weather feed is not answering, so there is no reading to show. Nothing is estimated.'}
        </p>
      )}
      {(sunrise || sunset) && (
        <dl className={earth.facts ?? ''} aria-label="Sunrise and sunset at Gale Crater">
          {sunrise && (
            <div>
              <dt>Sunrise</dt>
              <dd>{sunrise}</dd>
            </div>
          )}
          {sunset && (
            <div>
              <dt>Sunset</dt>
              <dd>{sunset}</dd>
            </div>
          )}
        </dl>
      )}
      {(sunrise || sunset) && (
        <p className={earth.source ?? ''}>
          Times are Mars local solar time at Gale Crater, not a clock on Earth.
        </p>
      )}
      <ErrorBoundary label="Mars Weather">
        <Plate>
          <MarsWeatherPanel />
        </Plate>
      </ErrorBoundary>
      <p className={earth.source ?? ''}>
        The panel’s age stamp is when this site last asked NASA, not when Curiosity measured.
        Source: NASA/JPL Curiosity REMS (Spain’s CAB).
      </p>
    </div>
  )
}
