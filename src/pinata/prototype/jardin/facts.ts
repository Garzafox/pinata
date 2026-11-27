// PROTOTYPE — what the garden is like, read off the ground and the pieces twice a second, for the piñatas to judge it by:
// how much pond there is and how deep, the sandy bank round it, mud (dug soil by the water), cantera faced near the
// water, level open ground, what's placed where and whether a tree stands by the water, where the burro is and who
// already lives here, and (the park's garden) what's sown and what of it blooms. Along with the measures, a handful of
// spots in each kind of place (a patch of mud, the shallows, the sand…) for a piñata to head for.
import * as THREE from 'three'
import { CROP_KINDS, type Crop, type CropKey, growth } from '../mundo/crops'
import { onPlot } from './grid'
import { FLOWERS, GROW_S, type Placed, growthOf, tileCentre } from './pieces'
import { POT_TOP, type PropKey, TREE_ROOST } from './props'
import { type Heightfield, PLOT, RES, SPAN, WATER, inPlot } from './terrain'

const N = SPAN / RES
const V = N + 1
const HALF = SPAN / 2
const CELL = RES * RES

export interface Facts {
  count: Record<PropKey, number>
  /** crops sown, of each kind (any growth) */
  crops: Record<CropKey, number>
  /** cempasúchil in full bloom: the pots, and the park's crops */
  blooms: number
  /** m² under water, and under deep water (0.6 m below the water line and more) */
  pond: number
  deep: number
  /** m² of sandy bank (just above the water), of mud (dug soil within a metre and a half of the water) and of all dug soil */
  sand: number
  mud: number
  dug: number
  /** m² of cantera-faced wall within 3 m of the water */
  canteraByWater: number
  /** m² of level, open ground (no piece on it, above the water) */
  flat: number
  /** trees standing within 3 m of the water */
  treesByWater: number
  /** metres from the burro to the nearest water (Infinity with no pond) */
  burroToWater: number
  /** who lives in the garden */
  residents: Set<string>
  /** places to head for: flower tops, tree roosts, beside each feeder / nopal / tree, the water, the deep, sand, mud (the
   * ground's lists and vectors are shared between reads: read them, copy before moving one) */
  spots: Record<'flower' | 'roost' | 'feeder' | 'nopal' | 'treeBase' | 'water' | 'deep' | 'sand' | 'mud' | 'open', THREE.Vector3[]>
}

/** up to `n` of a list, spread through it (so the spots don't all bunch in one corner of the pond) */
const sample = <T,>(list: T[], n: number) => (list.length <= n ? list : Array.from({ length: n }, (_, k) => list[Math.floor((k + Math.random()) * (list.length / n))]!))

/** the half of the facts that comes off the ground alone, and the places in it */
interface Terrain {
  pond: number
  deep: number
  sand: number
  mud: number
  dug: number
  canteraByWater: number
  flat: number
  cells: Record<'water' | 'deep' | 'sand' | 'mud' | 'open', THREE.Vector3[]>
}

// scratch for the sweep, reused so a read doesn't allocate ~1 MB of it twice a second; `dist` doubles as the cached
// terrain's distance-to-water field (trees by the water read it), so it is only overwritten when the cache is
// replaced or dropped (a read while sculpting is pending)
const water = new Uint8Array(V * V)
const dist = new Int16Array(V * V)
const queue = new Int32Array(V * V)
/** which 1 m tiles have a piece on them (the only thing besides the ground that the terrain half reads) */
const occ = new Uint8Array(PLOT * PLOT)

/** the last terrain half, valid while the same ground (`version`) and the same tiles are occupied. Sculpting changes
 * `field.h` at once but `version` only moves on flush, so while `field.pending` nothing is stored or matched. */
let cache: { field: Heightfield; version: number; occ: Uint8Array; t: Terrain } | null = null

function readTerrain(field: Heightfield): Terrain {
  const h = field.h
  const cells: Terrain['cells'] = { water: [], deep: [], sand: [], mud: [], open: [] }
  let pond = 0
  let deep = 0
  let sand = 0
  let dug = 0
  let flat = 0
  const x = (i: number) => i * RES - HALF
  // the water, and the distance (in cells) from every vertex to it: a breadth-first sweep out from the water
  water.fill(0)
  dist.fill(32767)
  let tail = 0
  for (let v = 0; v < V * V; v++) {
    const i = v % V
    const j = (v - i) / V
    if (inPlot(x(i), x(j)) && h[v]! < WATER - 0.02) {
      water[v] = 1
      dist[v] = 0
      queue[tail++] = v
    }
  }
  for (let head = 0; head < tail; head++) {
    const v = queue[head]!
    const i = v % V
    for (let k = 0; k < 4; k++) {
      const n = k === 0 ? (i > 0 ? v - 1 : -1) : k === 1 ? (i < N ? v + 1 : -1) : k === 2 ? v - V : v + V
      if (n < 0 || n >= V * V || dist[n]! <= dist[v]! + 1) continue
      dist[n] = dist[v]! + 1
      queue[tail++] = n
    }
  }
  const near = (v: number, m: number) => dist[v]! * RES <= m
  let mud = 0
  let canteraByWater = 0
  for (let j = 1; j < N; j++)
    for (let i = 1; i < N; i++) {
      const v = j * V + i
      const wx = x(i)
      const wz = x(j)
      if (!inPlot(wx, wz)) continue
      const y = h[v]!
      const p = new THREE.Vector3(wx, y, wz)
      if (water[v]) {
        pond += CELL
        cells.water.push(p)
        if (y < WATER - 0.6) {
          deep += CELL
          cells.deep.push(p)
        }
        continue
      }
      const d = Math.max(0, field.h0[v]! - y)
      if (d > 0.05) dug += CELL
      if (y < WATER + 0.16) {
        sand += CELL
        cells.sand.push(p)
      } else if (d > 0.05 && near(v, 1.5)) {
        mud += CELL
        cells.mud.push(p)
      }
      const gx = (h[v + 1]! - h[v - 1]!) / (2 * RES)
      const gz = (h[v + V]! - h[v - V]!) / (2 * RES)
      const slope = Math.hypot(gx, gz)
      if (slope > 0.7 && field.wall[v]! > 0.5 && near(v, 3)) canteraByWater += CELL
      if (slope < 0.15 && !occ[Math.floor(wz + PLOT / 2) * PLOT + Math.floor(wx + PLOT / 2)]) {
        flat += CELL
        if (i % 4 === 0 && j % 4 === 0) cells.open.push(p)
      }
    }
  return { pond, deep, sand, mud, dug, canteraByWater, flat, cells }
}

/**
 * The garden's facts at `now` (the page's garden clock). The park passes its pots' bloom time (`grow`, on its clock) and
 * its crops; the jardín has neither.
 */
export function readGarden(
  field: Heightfield,
  pieces: readonly Placed[],
  now: number,
  burro: { x: number; z: number },
  residents: Set<string>,
  opts: { grow?: number; crops?: readonly Crop[] } = {},
): Facts {
  occ.fill(0)
  for (const p of pieces) if (onPlot(p.tx, p.tz)) occ[p.tz * PLOT + p.tx] = 1
  let t = cache && !field.pending && cache.field === field && cache.version === field.version && cache.occ.every((o, k) => o === occ[k]) ? cache.t : null
  if (!t) {
    t = readTerrain(field)
    cache = field.pending ? null : { field, version: field.version, occ: occ.slice(), t }
  }
  const { cells, pond, deep, sand, mud, dug, canteraByWater, flat } = t
  const near = (v: number, m: number) => dist[v]! * RES <= m

  const count: Record<PropKey, number> = { maceta: 0, arbol: 0, nopal: 0, nopalLiso: 0, comedero: 0 }
  const spots: Facts['spots'] = { flower: [], roost: [], feeder: [], nopal: [], treeBase: [], water: [], deep: [], sand: [], mud: [], open: [] }
  let blooms = 0
  let treesByWater = 0
  for (const p of pieces) {
    count[p.key]++
    const cx = tileCentre(p.tx)
    const cz = tileCentre(p.tz)
    const y = field.at(cx, cz)
    const a = (-p.rot * Math.PI) / 2
    // the tile in front of a piece, where something would stand to use it
    const beside = (r: number) => new THREE.Vector3(cx, 0, cz + r)
    if (p.key === 'maceta' && growthOf(p, now, opts.grow ?? GROW_S) >= 1) {
      blooms++
      spots.flower.push(new THREE.Vector3(cx, y + POT_TOP + FLOWERS[0]![2] + 0.1, cz))
    }
    if (p.key === 'arbol') {
      const [rx, ry, rz] = TREE_ROOST
      spots.roost.push(new THREE.Vector3(cx + rx * Math.cos(a) + rz * Math.sin(a), y + ry, cz - rx * Math.sin(a) + rz * Math.cos(a)))
      spots.treeBase.push(beside(0.9))
      const v = Math.round((cz + HALF) / RES) * V + Math.round((cx + HALF) / RES)
      if (near(v, 3)) treesByWater++
    }
    if (p.key === 'comedero') spots.feeder.push(beside(0.95))
    if (p.key === 'nopal' || p.key === 'nopalLiso') spots.nopal.push(beside(0.8))
  }
  const crops = Object.fromEntries(CROP_KINDS.map((k) => [k, 0])) as Record<CropKey, number>
  for (const c of opts.crops ?? []) {
    crops[c.kind]++
    if (c.kind !== 'cempasuchil' || growth(c, now) < 1) continue
    blooms++
    const cx = tileCentre(c.tx)
    const cz = tileCentre(c.tz)
    spots.flower.push(new THREE.Vector3(cx, field.at(cx, cz) + FLOWERS[0]![2] + 0.12, cz))
  }
  // sampled afresh on every read (the cells are cached, the picks aren't) so piñatas don't keep heading for the same spots
  spots.water = sample(cells.water, 24)
  spots.deep = sample(cells.deep, 16)
  spots.sand = sample(cells.sand, 20)
  spots.mud = sample(cells.mud, 16)
  spots.open = sample(cells.open, 24)

  let burroToWater = Infinity
  for (const w of cells.water) burroToWater = Math.min(burroToWater, Math.hypot(w.x - burro.x, w.z - burro.z))

  return { count, crops, blooms, pond, deep, sand, mud, dug, canteraByWater, flat, treesByWater, burroToWater, residents, spots }
}
