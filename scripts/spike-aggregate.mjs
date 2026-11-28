/**
 * Tables for the Earth-renderer spike (#282): reads the `--out` JSON files of
 * scripts/spike-earth-renderer.mjs in a directory, groups runs by name without the rep number
 * (`d-A-1`, `d-A-2` become `d-A`) and prints medians as markdown.
 *
 * Usage: node scripts/spike-aggregate.mjs RUNS_DIR
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const runs = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({ name: f.replace('.json', '').replace(/-\d+$/, ''), r: JSON.parse(readFileSync(join(dir, f), 'utf8')) }))
const groups = new Map()
for (const x of runs) groups.set(x.name, [...(groups.get(x.name) ?? []), x.r])

const med = (a) => {
  const s = a.filter((v) => v !== null && v !== undefined && !Number.isNaN(v)).sort((x, y) => x - y)
  return s.length ? s[Math.floor(s.length / 2)] : null
}
const max = (a) => Math.max(...a)
const f = (v, d = 1) => (v === null || v === undefined ? '-' : Number(v).toFixed(d))

console.log(
  '| run | n | window | fps (med) | frame ms med | p95 | worst frame ms (max of reps) | frames >33ms (sum) | orrery draws/s | globe draws/s | renderer cpu % | GPU cpu % |',
)
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|')
for (const [name, rs] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
  for (const win of ['arrival', 'settled']) {
    const w = rs.map((r) => r[win])
    console.log(
      `| ${name} | ${rs.length} | ${win} | ${f(med(w.map((x) => x.fps)))} | ${f(med(w.map((x) => x.medianMs)))} | ${f(med(w.map((x) => x.p95Ms)))} | ${f(max(w.map((x) => x.maxMs)), 0)} | ${w.reduce((s, x) => s + x.over33ms, 0)} | ${f(med(w.map((x) => x.orreryDrawsPerSec)))} | ${f(med(w.map((x) => x.globeDrawsPerSec)))} | ${f(med(w.map((x) => x.cpuPercentByProcess.renderer)), 0)} | ${f(med(w.map((x) => x.cpuPercentByProcess.GPU)), 0)} |`,
    )
  }
}
console.log('\n| run | GPU proc RSS home -> settled MB | renderer RSS home -> settled MB | JS heap settled MB | orrery geom/tex/prog | globe geom/tex/prog | globe tex width/bloom | live contexts | est. buffers MB (orrery + globe) | arrived after ms (med) | globe build ms |')
console.log('|---|---|---|---|---|---|---|---|---|---|---|')
for (const [name, rs] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
  const last = rs[0]
  const buf = last.bufferMBEstimate.map((b) => `${b.name} ${b.mb}`).join(' + ')
  const gpu0 = med(rs.map((r) => r.homeMemory.rssMB.GPU))
  const gpu1 = med(rs.map((r) => r.settledMemory.rssMB.GPU))
  const r0 = med(rs.map((r) => r.homeMemory.rssMB.renderer))
  const r1 = med(rs.map((r) => r.settledMemory.rssMB.renderer))
  const heap = med(rs.map((r) => r.settledMemory.heapMB))
  const o = last.settledMemory.orrery
  const g = last.settledMemory.globe
  const t = last.settledMemory.timing
  console.log(
    `| ${name} | ${gpu0} -> ${gpu1} | ${r0} -> ${r1} | ${f(heap)} | ${o.geometries}/${o.textures}/${o.programs} | ${g ? `${g.geometries}/${g.textures}/${g.programs}` : '-'} | ${g ? `${g.textureWidth}/${g.bloom}` : '-'} | ${last.settledMemory.contexts.length} | ${buf} | ${f(med(rs.map((r) => r.arrival.arrivedAfterMs)), 0)} | ${t ? f(t.buildDone - t.buildStart, 0) : '-'} |`,
  )
}
