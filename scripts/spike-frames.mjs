/**
 * Frames of the Earth arrival (#282): per-frame brightness and frame-to-frame change in a crop round
 * Earth, aligned to the globe hand-over, plus a strip of eight crops.
 *
 * Usage: node scripts/spike-frames.mjs FRAMES_DIR RUN_JSON MONTAGE_PNG
 * FRAMES_DIR is a `--frames` directory of scripts/spike-earth-renderer.mjs; RUN_JSON is that run's `--out`.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const sharp = (await import('sharp')).default

const [dir, runPath, montagePath] = process.argv.slice(2)
const run = JSON.parse(readFileSync(runPath, 'utf8'))
const files = readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort()
const ts = (f) => Number(f.split('-')[1].replace('.jpg', ''))
const probe = run.probe
const vpW = run.args.vp === '390' ? 390 : 1440
const first = await sharp(join(dir, files[0])).metadata()
const scale = first.width / vpW
const rawR = probe.radiusPx
const cx = (probe.left + probe.cssX) * scale
const cy = (probe.top + probe.cssY) * scale
const half = Math.round(rawR * scale * 1.3)
const region = {
  left: Math.max(0, Math.round(cx - half)),
  top: Math.max(0, Math.round(cy - half)),
  width: Math.min(first.width - Math.max(0, Math.round(cx - half)), half * 2),
  height: Math.min(first.height - Math.max(0, Math.round(cy - half)), half * 2),
}
const N = 96
const frames = []
for (const f of files) {
  const buf = await sharp(join(dir, f)).extract(region).resize(N, N, { fit: 'fill' }).removeAlpha().raw().toBuffer()
  frames.push({ f, t: ts(f), buf })
}
const lum = (b) => {
  let s = 0
  for (let i = 0; i < b.length; i += 3) s += 0.2126 * b[i] + 0.7152 * b[i + 1] + 0.0722 * b[i + 2]
  return s / (b.length / 3)
}
const diff = (a, b) => {
  let s = 0
  for (let i = 0; i < a.length; i += 1) s += Math.abs(a[i] - b[i])
  return s / a.length
}
const rows = frames.map((fr, i) => ({
  t: fr.t,
  lum: lum(fr.buf),
  d: i === 0 ? 0 : diff(fr.buf, frames[i - 1].buf),
}))
const shown = run.afterArrivalMemory.shownAt === null ? null : (run.afterArrivalMemory.timeOrigin + run.afterArrivalMemory.shownAt) / 1000
const end = frames.at(-1).t
const ref = shown ?? end - 4.7
const settled = rows.filter((r) => r.t > end - 1.2)
const baseD = settled.map((r) => r.d).sort((a, b) => a - b)
const median = baseD[Math.floor(baseD.length / 2)] ?? 0
const win = rows.filter((r) => r.t >= ref && r.t <= ref + 1.2)
const peak = win.reduce((m, r) => (r.d > m.d ? r : m), win[0])
const lumBefore = rows.filter((r) => r.t >= ref - 0.4 && r.t < ref - 0.05)
const lumAfter = rows.filter((r) => r.t > ref + 0.9 && r.t < ref + 1.4)
const avg = (a) => (a.length ? a.reduce((s, r) => s + r.lum, 0) / a.length : NaN)
// Whole-change from just before to settled, in the crop.
const before = frames.filter((x) => x.t < ref - 0.02).at(-1)
const after = frames.filter((x) => x.t > ref + 1.0)[0]
console.log(
  JSON.stringify(
    {
      mode: run.args.mode,
      vp: run.args.vp,
      frames: frames.length,
      cropPx: region,
      handoverEpoch: shown,
      steadyMedianFrameChange: Number(median.toFixed(2)),
      peakFrameChange: peak ? { t: Number((peak.t - ref).toFixed(3)), d: Number(peak.d.toFixed(2)) } : null,
      peakOverSteady: peak && median ? Number((peak.d / median).toFixed(1)) : null,
      lumBefore: Number(avg(lumBefore).toFixed(1)),
      lumAfter: Number(avg(lumAfter).toFixed(1)),
      lumMinMaxInWindow: [Math.min(...win.map((r) => r.lum)).toFixed(1), Math.max(...win.map((r) => r.lum)).toFixed(1)],
      beforeToAfterChange: before && after ? Number(diff(before.buf, after.buf).toFixed(2)) : null,
    },
    null,
    1,
  ),
)

// A strip of the crop: 8 frames from 0.3 s before to 1.2 s after.
const picks = [-0.3, -0.05, 0.1, 0.25, 0.4, 0.6, 0.9, 1.3].map((dt) => {
  const want = ref + dt
  return frames.reduce((m, fr) => (Math.abs(fr.t - want) < Math.abs(m.t - want) ? fr : m), frames[0])
})
const tile = 300
const tiles = await Promise.all(
  picks.map((p) => sharp(join(dir, p.f)).extract(region).resize(tile, tile, { fit: 'fill' }).png().toBuffer()),
)
await sharp({ create: { width: tile * 4, height: tile * 2, channels: 3, background: '#000' } })
  .composite(tiles.map((input, i) => ({ input, left: (i % 4) * tile, top: Math.floor(i / 4) * tile })))
  .png()
  .toFile(montagePath)
