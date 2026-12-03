/**
 * A handler that returns a degraded result must say why with `X-Error-Kind` (#391), or its
 * outages page at once instead of after the health check's 4-run streak (#71). This is a
 * file-level heuristic: it flags a handler file that has a `degraded:` result property but
 * never mentions X-Error-Kind. It cannot tell a branch that forgets it in a file that sets it
 * elsewhere, so the per-handler tests in tests/unit/functions/degraded-headers.test.ts stay.
 * The no-key branches of air-quality and fires set X-Data-Degraded by hand (a config fault
 * that should page at once), so they are not result properties and are not scanned.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const dir = resolve(__dirname, '../../functions/api')

describe('functions/api degraded results (#391)', () => {
  it('every handler that returns a degraded result also sets X-Error-Kind', () => {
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
