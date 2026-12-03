/**
 * A handler that answers degraded must say why (#391): `X-Error-Kind: upstream` lets the health
 * check wait for the 4th failing run (#71), and `X-Data-Source` names what failed. Without them a
 * short upstream blip opens an incident on the first run.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { onRequest as aircraft } from '../../../functions/api/aircraft'
import { onRequest as geomag } from '../../../functions/api/geomag'
import { onRequest as solarCycle } from '../../../functions/api/solar-cycle'
import { onRequest as solarWind } from '../../../functions/api/solar-wind'
import { installFakeCache, makeCtx } from './_fakeCache'

type Handler = (ctx: unknown) => Promise<Response>

async function ask(handler: unknown, path: string): Promise<Response> {
  const tc = makeCtx(`https://observatory.test${path}`)
  const res = await (handler as Handler)({ ...tc.ctx, env: {} })
  await tc.settle()
  return res
}

describe('degraded answers carry X-Error-Kind and X-Data-Source (#391)', () => {
  beforeEach(() => {
    installFakeCache()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('down', { status: 503 })),
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const cases: [string, unknown, string, string][] = [
    ['aircraft', aircraft, '/api/aircraft', 'adsb.lol'],
    ['solar-cycle', solarCycle, '/api/solar-cycle', 'cycle,kp-forecast'],
    ['geomag', geomag, '/api/geomag', 'dst,bz'],
    ['solar-wind', solarWind, '/api/solar-wind', 'kp,plasma'],
  ]
  for (const [name, handler, path, source] of cases) {
    it(`${name} says upstream and names what failed`, async () => {
      const res = await ask(handler, path)
      expect(res.headers.get('X-Data-Degraded')).toBe('1')
      expect(res.headers.get('X-Error-Kind')).toBe('upstream')
      expect(res.headers.get('X-Data-Source')).toBe(source)
    })
  }
})

describe('functions/api scan (#391)', () => {
  it('every handler that returns a degraded result also sets X-Error-Kind', () => {
    const dir = join(process.cwd(), 'functions/api')
    const offenders = readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && !f.startsWith('_'))
      .filter((f) => {
        const code = readFileSync(join(dir, f), 'utf8')
          .split('\n')
          .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        const returnsDegraded = code.some((l) => /^\s*degraded\b\s*[,:]|\bdegraded:\s/.test(l))
        return returnsDegraded && !code.some((l) => l.includes('X-Error-Kind'))
      })
    expect(offenders).toEqual([])
  })
})
