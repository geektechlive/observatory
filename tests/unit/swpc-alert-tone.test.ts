/**
 * The SWPC alerts panel's tone (#298). The panel used to match product-id prefixes SWPC never uses
 * (WAR, WAT, ALT) and painted everything cyan. The ids below are the live ones from
 * services.swpc.noaa.gov/products/alerts.json on 2026-12-01, with the headline the feed gave each.
 */
import { describe, expect, it } from 'vitest'

import { swpcAlertStatus } from '@/lib/swpcAlertTone'

describe('swpcAlertStatus, live ids', () => {
  it.each([
    ['K04W', 'WARNING: Geomagnetic K-index of 4 expected', 'hazard'],
    ['K05W', 'WARNING: Geomagnetic K-index of 5 expected', 'hazard'],
    ['K04A', 'ALERT: Geomagnetic K-index of 4', 'watch'],
    ['K05A', 'ALERT: Geomagnetic K-index of 5', 'watch'],
    ['A20F', 'WATCH: Geomagnetic Storm Category G1 Predicted', 'watch'],
    ['TIIA', 'ALERT: Type II Radio Emission', 'watch'],
    ['TIVA', 'ALERT: Type IV Radio Emission', 'watch'],
    ['EF3A', 'CONTINUED ALERT: Electron 2MeV Integral Flux exceeded 1,000pfu', null],
    // SWPC extends the valid period of a warning that is still in force, so it stays a hazard.
    ['K04W', 'EXTENDED WARNING: Geomagnetic K-index of 4 expected', 'hazard'],
  ])('%s "%s" is %s', (id, summary, status) => {
    expect(swpcAlertStatus(id, summary)).toBe(status)
  })
})

describe('swpcAlertStatus, the rest of the scheme', () => {
  it('makes a severe alert a hazard: Kp 7 and up, S3 and up', () => {
    expect(swpcAlertStatus('K07A', 'ALERT: Geomagnetic K-index of 7')).toBe('hazard')
    expect(swpcAlertStatus('K09A', 'ALERT: Geomagnetic K-index of 9')).toBe('hazard')
    expect(
      swpcAlertStatus('PX3A', 'ALERT: Proton Event 10 MeV Integral Flux exceeded 1,000 pfu (S3)'),
    ).toBe('hazard')
    expect(
      swpcAlertStatus('PX2A', 'ALERT: Proton Event 10 MeV Integral Flux exceeded 100 pfu (S2)'),
    ).toBe('watch')
    expect(swpcAlertStatus('XM5A', 'ALERT: X-ray Flux exceeded M5')).toBe('watch')
  })

  it('keeps summaries and cancellations neutral', () => {
    expect(swpcAlertStatus('X01S', 'SUMMARY: X-Ray Event exceeded X1')).toBeNull()
    expect(swpcAlertStatus('K05A', 'CANCEL WARNING: Geomagnetic K-index of 5')).toBeNull()
  })

  it('stays neutral on a "Message Code" line: it names no kind, so the id must not guess one', () => {
    // The server falls back to this first line when it finds no headline word (a cancellation
    // used to, #367); the id's last letter would call a cancelled warning a hazard.
    for (const id of ['K05W', 'A20F', 'K05A', '']) {
      expect(swpcAlertStatus(id, 'Space Weather Message Code: WARK05')).toBeNull()
    }
  })

  it('falls back on the id suffix when the summary says nothing about its kind', () => {
    expect(swpcAlertStatus('K05W', 'Space weather alert')).toBe('hazard')
    expect(swpcAlertStatus('A20F', '')).toBe('watch')
    expect(swpcAlertStatus('K05A', 'Space weather alert')).toBe('watch')
    expect(swpcAlertStatus('', 'Space weather alert')).toBeNull()
    expect(swpcAlertStatus('ZZZZ', 'Space weather alert')).toBeNull()
  })
})
