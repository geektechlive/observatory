/**
 * Medians and ranges for scripts/perf-home.mjs output (#290).
 *
 *   node scripts/perf-home-report.mjs a.jsonl [b.jsonl ...] [--urls slow4g]
 *
 * `--urls <condition>` also lists every request of that condition's median preview run (by
 * the poster's lift), tagged by whether it finished before the first draw, before the lift,
 * or after.
 */
import { readFileSync } from 'node:fs'

const args = process.argv.slice(2)
const urlsAt = args.indexOf('--urls')
const urlsFor = urlsAt >= 0 ? args[urlsAt + 1] : null
const files = args.filter((a, i) => a.endsWith('.jsonl') && (urlsAt < 0 || i !== urlsAt + 1))
const recs = files.flatMap((f) =>
  readFileSync(f, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l)),
)

const nums = (xs) =>
  xs.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b)
function median(xs) {
  const s = nums(xs)
  if (s.length === 0) return null
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
function fmt(xs, unit) {
  const s = nums(xs)
  if (s.length === 0) return null
  const scale = unit === 'kB' ? 1000 : unit === 's' ? 1000 : 1
  const digits = unit === 'kB' ? 1 : unit === 's' ? 2 : 0
  const f = (v) => (v / scale).toFixed(digits)
  return `${f(median(s))} ${unit} (${f(s[0])}-${f(s.at(-1))}, n=${String(s.length)})`
}

/** The first 2 s with no long task after `from`, or null if the run ended first. */
function quietAfter(from, tasks, end) {
  if (from == null) return null
  let t = from
  for (const [start, dur] of [...tasks].sort((a, b) => a[0] - b[0])) {
    if (start + dur <= t) continue
    if (start - t >= 2000) return t
    t = Math.max(t, start + dur)
  }
  return end - t >= 2000 ? t : null
}

function metrics(r) {
  const { marks: m, longTasks, sweepStates } = r.perf
  const fcp = r.perf.paints['first-contentful-paint'] ?? null
  const end = sweepStates.find(([s]) => s === 'done' || s === 'skipped')
  const start = sweepStates.find(([s]) => s === 'running')?.[1] ?? null
  const milestone = r.pageKind === 'preview' ? m.posterLifting : r.perf.lcp
  const before = r.requests.filter(
    (q) => q.endMs != null && milestone != null && q.endMs <= milestone,
  )
  const bytes = (qs) => qs.reduce((a, q) => a + q.bytes, 0)
  const byKind = {}
  for (const q of r.requests) byKind[q.kind] = (byKind[q.kind] ?? 0) + q.bytes
  return {
    fcp,
    lcp: r.perf.lcp,
    posterShown: m.posterShown,
    orreryWebgl: m.orreryWebgl,
    firstDraw: m.orreryFirstDraw,
    posterLifting: m.posterLifting,
    posterGone: m.posterGone,
    bodiesEnd: r.requests.find((q) => q.path.startsWith('/api/orrery-bodies'))?.endMs ?? null,
    sweepStart: start,
    sweepEnd: end?.[1] ?? null,
    sweepDur: start != null && end ? end[1] - start : null,
    globeRenderer: m.globeRenderer,
    quiet: quietAfter(fcp, longTasks, r.perf.endAt),
    ltTotal: longTasks.reduce((a, [, d]) => a + d, 0),
    ltCount: longTasks.length,
    reqCount: r.requests.length,
    bytesTotal: bytes(r.requests),
    bytesBefore: bytes(before),
    reqsBefore: before.length,
    byKind,
    check: `${String(r.perf.flag)}/${r.perf.dom.orreryPage ? 'orrery' : r.perf.dom.globe ? 'globe' : '?'}/${String(r.perf.dom.sweep)}/429s=${String(r.requests.filter((q) => q.status === 429).length)}${r.capped ? '/CAPPED' : ''}`,
  }
}

const ROWS = [
  ['FCP', 'fcp', 's'],
  ['LCP', 'lcp', 's'],
  ['poster painted', 'posterShown', 's'],
  ['renderer up (data-orrery-mode=webgl)', 'orreryWebgl', 's'],
  ['first draw, under the poster', 'firstDraw', 's'],
  ['poster lifts: first visible 3D frame', 'posterLifting', 's'],
  ['poster removed', 'posterGone', 's'],
  ['/api/orrery-bodies finished', 'bodiesEnd', 's'],
  ['sweep start', 'sweepStart', 's'],
  ['sweep end', 'sweepEnd', 's'],
  ['sweep length', 'sweepDur', 's'],
  ['WebGL globe built (classic)', 'globeRenderer', 's'],
  ['2 s without a long task, from FCP', 'quiet', 's'],
  ['long tasks, total', 'ltTotal', 's'],
  ['long tasks, count', 'ltCount', ''],
  ['requests', 'reqCount', ''],
  ['bytes, total', 'bytesTotal', 'kB'],
  ['bytes before the milestone (lift; LCP for classic)', 'bytesBefore', 'kB'],
  ['requests before the milestone', 'reqsBefore', ''],
]

const cells = new Map()
for (const r of recs) {
  const key = `${r.condition} ${r.pageKind}`
  cells.set(key, [...(cells.get(key) ?? []), { r, m: metrics(r) }])
}
for (const [key, list] of [...cells].sort()) {
  console.log(`\n${key}`)
  for (const [label, k, unit] of ROWS) {
    const v = fmt(
      list.map((x) => x.m[k]),
      unit,
    )
    if (v) console.log(`  ${label}: ${v}`)
  }
  for (const kind of [...new Set(list.flatMap((x) => Object.keys(x.m.byKind)))].sort()) {
    console.log(
      `    ${kind}: ${String(
        fmt(
          list.map((x) => x.m.byKind[kind] ?? 0),
          'kB',
        ),
      )}`,
    )
  }
  console.log(`  checks (flag/home/sweep): ${list.map((x) => x.m.check).join(' ')}`)
}

const list = [...(cells.get(`${String(urlsFor)} preview`) ?? [])].sort(
  (a, b) => a.m.posterLifting - b.m.posterLifting,
)
const pick = list[Math.floor(list.length / 2)]
if (pick) {
  const { firstDraw: draw, posterLifting: lift } = pick.m
  console.log(
    `\nrequests, ${String(urlsFor)} preview run ${String(pick.r.run)} (draw ${String(Math.round(draw))} ms, lift ${String(Math.round(lift))} ms)`,
  )
  for (const q of [...pick.r.requests].sort((a, b) => (a.startMs ?? 0) - (b.startMs ?? 0))) {
    const tag =
      q.endMs == null
        ? 'open'
        : q.endMs <= draw
          ? 'pre-draw'
          : q.endMs <= lift
            ? 'pre-lift'
            : 'after'
    console.log(
      `  ${tag.padEnd(8)} ${String(q.startMs).padStart(6)}-${String(q.endMs).padStart(6)} ${q.kind.padEnd(8)} ${(q.bytes / 1000).toFixed(1).padStart(7)} kB ${String(q.status)} ${q.path.slice(0, 90)}`,
    )
  }
}
