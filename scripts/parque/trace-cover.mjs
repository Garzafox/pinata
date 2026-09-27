// PROTOTYPE tooling — traces what covers the ground in Parque Fundidora from Esri World Imagery: every 2 m cell over the
// park's bounding box (and a margin) classed as lawn, dry grass, canopy or paved (scripts/parque/cover.ts), tidied with a
// majority filter, and written as src/pinata/prototype/parque/data/cover-traced.png (grey: class × 60) with its rectangle
// in cover-traced.json. The tiles are downloaded once into $PARQUE_TILES (default: the OS temp folder) and never
// committed; only the classification is kept. Run it once; build-park.mjs does the rest offline.
// usage: node scripts/parque/trace-cover.mjs
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import jpeg from 'jpeg-js'
import pngjs from 'pngjs'
import { createServer } from 'vite'

const { PNG } = pngjs
const OUT = 'src/pinata/prototype/parque/data'
const server = await createServer({ configFile: false, logLevel: 'warn', appType: 'custom', server: { middlewareMode: true, hmr: false } })
const load = (p) => server.ssrLoadModule(p)
try {
  const F = await load('/scripts/parque/frame.ts')
  const C = await load('/scripts/parque/cover.ts')
  const S = await load('/scripts/parque/site.ts')
  const osm = JSON.parse(fs.readFileSync('docs/reference/places/fundidora/osm.json', 'utf8'))
  const frame = F.horno3Frame(osm)
  const rect = F.mapRect(F.fenceRing(osm, frame.project))
  const cell = S.COVER_CELL
  const w = Math.round((rect.x1 - rect.x0) / cell)
  const h = Math.round((rect.z1 - rect.z0) / cell)

  // the tiles under the rectangle
  const pix = (x, z) => {
    const ll = frame.unproject(x, z)
    return C.lonLatToPixel(ll.lat, ll.lon)
  }
  const [ax, ay] = pix(rect.x0, rect.z0)
  const [bx, by] = pix(rect.x1, rect.z1)
  const tx0 = Math.floor(Math.min(ax, bx) / 256) - 1
  const tx1 = Math.floor(Math.max(ax, bx) / 256) + 1
  const ty0 = Math.floor(Math.min(ay, by) / 256) - 1
  const ty1 = Math.floor(Math.max(ay, by) / 256) + 1
  const dir = process.env.PARQUE_TILES ?? path.join(os.tmpdir(), 'parque-tiles')
  fs.mkdirSync(dir, { recursive: true })
  const tiles = new Map()
  const get = async (tx, ty) => {
    const file = path.join(dir, `${C.Z}-${tx}-${ty}.jpg`)
    if (!fs.existsSync(file)) {
      const url = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${C.Z}/${ty}/${tx}`
      const res = await fetch(url, { headers: { 'User-Agent': 'portfolio-pinata prototype (one-off ground cover trace)' } })
      if (!res.ok) throw new Error(`tile ${tx},${ty}: HTTP ${res.status}`)
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()))
    }
    tiles.set(`${tx},${ty}`, jpeg.decode(fs.readFileSync(file), { useTArray: true }))
  }
  const jobs = []
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) jobs.push([tx, ty])
  console.log(`${jobs.length} tiles → ${dir}`)
  for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(([tx, ty]) => get(tx, ty)))

  const rgb = (gx, gy) => {
    const t = tiles.get(`${Math.floor(gx / 256)},${Math.floor(gy / 256)}`)
    const k = ((Math.floor(gy) % 256) * 256 + (Math.floor(gx) % 256)) * 4
    return [t.data[k], t.data[k + 1], t.data[k + 2]]
  }
  const grid = new Uint8Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [gx, gy] = pix(rect.x0 + (i + 0.5) * cell, rect.z0 + (j + 0.5) * cell)
      // the cell's ~3 × 3 imagery pixels, averaged
      let r = 0
      let g = 0
      let b = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const c = rgb(gx + dx, gy + dy)
          r += c[0]
          g += c[1]
          b += c[2]
        }
      grid[j * w + i] = C.classify(r / 9, g / 9, b / 9)
    }
  const clean = C.majority(C.majority(grid, w, h), w, h)

  const rgba = Buffer.alloc(w * h * 4)
  for (let k = 0; k < w * h; k++) {
    const v = clean[k] * C.COVER_STEP
    rgba[k * 4] = rgba[k * 4 + 1] = rgba[k * 4 + 2] = v
    rgba[k * 4 + 3] = 255
  }
  fs.mkdirSync(OUT, { recursive: true })
  fs.writeFileSync(path.join(OUT, 'cover-traced.png'), PNG.sync.write({ width: w, height: h, data: rgba }, { colorType: 0 }))
  fs.writeFileSync(path.join(OUT, 'cover-traced.json'), `${JSON.stringify({ rect, cell, w, h, source: `Esri World Imagery, zoom ${C.Z}`, traced: new Date().toISOString().slice(0, 10) }, null, 2)}\n`)
  const share = [0, 0, 0, 0]
  for (const c of clean) share[c]++
  console.log(`cover ${w} × ${h}: lawn ${(share[0] / clean.length * 100).toFixed(0)}% · dry ${(share[1] / clean.length * 100).toFixed(0)}% · canopy ${(share[2] / clean.length * 100).toFixed(0)}% · paved ${(share[3] / clean.length * 100).toFixed(0)}%`)
} finally {
  await server.close()
}
