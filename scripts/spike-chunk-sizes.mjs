#!/usr/bin/env node
/**
 * Gzip size of every built JS and CSS file in dist/assets, and which ones index.html loads first.
 * Used by the Earth-renderer spike (#282) to diff the bundle between builds.
 *
 * Usage: node scripts/spike-chunk-sizes.mjs [dist-dir] > sizes.json
 * Prints JSON: { firstLoad: [{file, gzip}], firstLoadGzip, chunks: { name: gzip } }.
 * Chunk names drop the content hash (`OrreryPage-CcFHh4gp.js` -> `OrreryPage.js`) so two builds
 * line up.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const dist = process.argv[2] ?? 'dist'
const assets = join(dist, 'assets')
const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).length
const unhash = (name) => name.replace(/-[A-Za-z0-9_-]{8}(\.[a-z]+)$/, '$1')

const chunks = {}
for (const name of readdirSync(assets)) {
  if (!/\.(js|css)$/.test(name)) continue
  chunks[unhash(name)] = gz(join(assets, name))
}

const html = readFileSync(join(dist, 'index.html'), 'utf8')
const refs = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.(?:js|css))"/g)].map((m) => m[1])
const firstLoad = [...new Set(refs)].map((name) => ({
  file: unhash(name),
  gzip: gz(join(assets, name)),
}))
const firstLoadGzip = firstLoad.reduce((sum, f) => sum + f.gzip, 0)

console.log(JSON.stringify({ firstLoad, firstLoadGzip, chunks }, null, 2))
