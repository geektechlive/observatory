/**
 * Mars weather is retired (#267, ADR 0040's addendum of 2026-12-01). NASA's Curiosity REMS feed
 * stopped updating on 2026-08-25 and still answers 200 with a months-old reading that looks fresh,
 * and no public feed replaces it. A panel showing a stale reading as current is worse than none.
 * This pins what "gone" means, so a later change cannot bring a piece back by accident.
 */
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { SOURCE_NAMES } from '@/lib/health'
import { STOP_HEADLINES, TAB_HEADLINES } from '@/next/chrome/stopHealth'
import { stopIdFor } from '@/next/chrome/stopId'
import { arrivalTable } from '@/next/destination/arrivals'
import { MARS_KEY } from '@/next/destination/placeKeys'
import { OBJECT_STOP, resolveTab, stopForKey, STOPS } from '@/next/destination/registry'

const root = (path: string) => resolve(__dirname, '..', '..', path)

describe('Mars weather is retired (#267)', () => {
  it('is no longer a source the health contracts know', () => {
    expect(SOURCE_NAMES).not.toContain('mars-weather')
  })

  it('has no endpoint, panel, hook, client, schema, stylesheet or Mars-reading helper left', () => {
    for (const path of [
      'functions/api/mars-weather.ts',
      'src/components/panels/MarsWeatherPanel.tsx',
      'src/components/panels/mars-weather-panel.module.css',
      'src/hooks/useMarsWeather.ts',
      'src/lib/api/marsWeather.ts',
      'src/schemas/marsWeather.ts',
      'src/next/mars/marsReading.ts',
      'src/next/mars/marsStop.tsx',
      'src/next/mars/tabs/WeatherTab.tsx',
    ]) {
      expect(existsSync(root(path)), path).toBe(false)
    }
  })

  it('leaves Mars as any planet: the generic Now card, not a stop of its own', () => {
    expect(stopForKey(MARS_KEY)).toBe(OBJECT_STOP)
    expect(stopIdFor(MARS_KEY)).toBe('object')
    expect(STOPS.map((s) => s.id)).not.toContain('mars')
    expect(OBJECT_STOP.tabs.map((t) => t.id)).toEqual(['now'])
    expect(resolveTab(stopForKey(MARS_KEY), 'weather').id).toBe('now')
  })

  it('keeps the flight in to Mars, the size Earth and the Sun arrive at', () => {
    const table = arrivalTable(1440)
    expect(table.get(MARS_KEY)).toBe(table.get('Earth'))
    expect(typeof table.get(MARS_KEY)).toBe('number')
  })

  it('has no Mars entry in the per-stop headline lists', () => {
    expect(Object.keys(STOP_HEADLINES)).not.toContain('mars')
    expect(Object.keys(TAB_HEADLINES)).not.toContain('mars')
  })
})
