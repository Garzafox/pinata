// PROTOTYPE — the park's night lights, placed once at load from park.json (./noche.ts says what a light is): a white LED
// lamp every SPACING m along the paths, alternating sides (the real park has ~1,500); warm markers along Canal Santa
// Lucía, the Crisol basin and the lake where a path runs by; the string-lit trees at the canal's arrival (photos #8 and
// #9, docs/reference/places/fundidora/images/night); and the trees nearest each landmark forecourt, uplit. Nothing in
// water, on blocked ground (a landmark, the garden plot, off the walkable park), on a path or against a trunk.
// Deterministic and pure (node's tests load it).
import type { ParkPath, ParkWater } from '../data/types.ts'
import { inside, segDist } from '../geo.ts'
import type { XZ } from '../geo.ts'
import { COLOR, EDGE_H, EDGE_R, LAMP_H, LAMP_R, type ParkLight, nocheOn } from './noche.ts'

export interface PlaceInput {
  paths: readonly ParkPath[]
  water: readonly ParkWater[]
  /** x, z, kind, height a tree (park.trees) */
  trees: readonly number[]
  ground: (x: number, z: number) => number
  /** where nothing may stand: a landmark, the garden plot, off the walkable park */
  blocked: (x: number, z: number) => boolean
  /** the landmarks' forecourts, whose nearest trees are uplit */
  forecourts: readonly { x: number; z: number; radius: number }[]
}

export const SPACING = 24
export const MIN_GAP = 10
const SIDE_GAP = 0.8
const OFF_PATH = 0.3
const TRUNK_CLEAR = 1.2
const LAMP_KINDS: ReadonlySet<string> = new Set(['footway', 'pedestrian', 'service', 'steps'])
const EDGE_SPACING = 6
const EDGE_OUT = 0.6
/** the string-lit trees: within `radius` of the canal's arrival, `near` m from a path or its water, at most `max` */
export const CLUSTER = { x: -310, z: 670, radius: 90, near: 8, max: 40 }
/** the Crisol basin: the unnamed water near photo #9's spot */
const CRISOL = { x: -342, z: 673, reach: 120 }
const LAKE = 'Lago Aceración'
const CANAL = 'Canal Santa Lucía'
const LAKE_PATH = 4
const UP_PER = 3
const UP_REACH = 25

/** points in buckets of `cell` m: is any within r (≤ cell) of p */
class Near {
  private readonly cells = new Map<number, XZ[]>()
  private readonly cell: number
  constructor(cell: number) {
    this.cell = cell
  }
  private key(i: number, j: number) {
    return i * 100003 + j
  }
  add(p: XZ) {
    const k = this.key(Math.floor(p[0] / this.cell), Math.floor(p[1] / this.cell))
    const list = this.cells.get(k)
    if (list) list.push(p)
    else this.cells.set(k, [p])
  }
  any(p: XZ, r: number) {
    const i0 = Math.floor(p[0] / this.cell)
    const j0 = Math.floor(p[1] / this.cell)
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const q of this.cells.get(this.key(i, j)) ?? []) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < r) return true
    return false
  }
}

/** every path's segments in buckets: how far p is from the nearest path's edge (< 0: on one) */
class Segs {
  private readonly list: { a: XZ; b: XZ; half: number }[] = []
  private readonly cells = new Map<number, number[]>()
  private readonly cell: number
  constructor(paths: readonly ParkPath[], cell = 16) {
    this.cell = cell
    for (const p of paths)
      for (let k = 1; k < p.line.length; k++) {
        const s = { a: p.line[k - 1]!, b: p.line[k]!, half: p.width / 2 }
        const n = this.list.push(s) - 1
        const i0 = Math.floor((Math.min(s.a[0], s.b[0]) - s.half) / cell)
        const i1 = Math.floor((Math.max(s.a[0], s.b[0]) + s.half) / cell)
        const j0 = Math.floor((Math.min(s.a[1], s.b[1]) - s.half) / cell)
        const j1 = Math.floor((Math.max(s.a[1], s.b[1]) + s.half) / cell)
        for (let i = i0; i <= i1; i++)
          for (let j = j0; j <= j1; j++) {
            const key = i * 100003 + j
            const at = this.cells.get(key)
            if (at) at.push(n)
            else this.cells.set(key, [n])
          }
      }
  }
  edge(p: XZ, reach: number) {
    let best = Infinity
    const i0 = Math.floor((p[0] - reach) / this.cell)
    const i1 = Math.floor((p[0] + reach) / this.cell)
    const j0 = Math.floor((p[1] - reach) / this.cell)
    const j1 = Math.floor((p[1] + reach) / this.cell)
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (const n of this.cells.get(i * 100003 + j) ?? []) {
          const s = this.list[n]!
          best = Math.min(best, segDist(p, s.a, s.b) - s.half)
        }
    return best
  }
}

const ringDist = (p: XZ, ring: readonly XZ[]) => {
  let d = Infinity
  for (let k = 0; k < ring.length; k++) d = Math.min(d, segDist(p, ring[k]!, ring[(k + 1) % ring.length]!))
  return d
}

const isCrisol = (w: ParkWater) => w.name === null && w.ring.some(([x, z]) => Math.hypot(x - CRISOL.x, z - CRISOL.z) < CRISOL.reach)

export function placeLights(i: PlaceInput): ParkLight[] {
  const trunks = new Near(4)
  for (let t = 0; t < i.trees.length / 4; t++) trunks.add([i.trees[t * 4]!, i.trees[t * 4 + 1]!])
  const wet = (x: number, z: number) => i.water.some((w) => inside([x, z], w.ring) && !w.holes.some((h) => inside([x, z], h)))
  const segs = new Segs(i.paths)
  const strings = stringTrees(i, segs)
  const taken = new Set(strings.map((l) => l.tree!))
  return [...pathLamps(i, trunks, wet, segs), ...edgeMarkers(i, trunks, wet, segs), ...strings, ...upTrees(i, taken)]
}

function pathLamps(i: PlaceInput, trunks: Near, wet: (x: number, z: number) => boolean, segs: Segs): ParkLight[] {
  const out: ParkLight[] = []
  const near = new Near(MIN_GAP)
  const put = (p: XZ) => {
    if (i.blocked(p[0], p[1]) || wet(p[0], p[1]) || trunks.any(p, TRUNK_CLEAR) || near.any(p, MIN_GAP) || segs.edge(p, 4) < OFF_PATH) return
    near.add(p)
    out.push({ kind: 'path', x: p[0], z: p[1], y: i.ground(p[0], p[1]), h: LAMP_H, radius: LAMP_R, color: COLOR.path, on: nocheOn(p[0], p[1]) })
  }
  // p + t along a→b, `off` to its left (side 1) or right (−1)
  const at = (a: XZ, b: XZ, t: number, off: number): XZ => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const ux = (b[0] - a[0]) / len
    const uz = (b[1] - a[1]) / len
    return [a[0] + ux * t - uz * off, a[1] + uz * t + ux * off]
  }
  for (const path of i.paths) {
    if (!LAMP_KINDS.has(path.kind) || path.line.length < 2) continue
    const off = path.width / 2 + SIDE_GAP
    const line = path.line
    if (path.kind === 'steps') {
      put(at(line[0]!, line[1]!, 0, off))
      const n = line.length
      put(at(line[n - 2]!, line[n - 1]!, Math.hypot(line[n - 1]![0] - line[n - 2]![0], line[n - 1]![1] - line[n - 2]![1]), off))
      continue
    }
    let side = 1
    let next = SPACING / 2
    let run = 0
    for (let k = 1; k < line.length; k++) {
      const a = line[k - 1]!
      const b = line[k]!
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      while (len && next <= run + len) {
        put(at(a, b, next - run, off * side))
        side = -side
        next += SPACING
      }
      run += len
    }
  }
  return out
}

function edgeMarkers(i: PlaceInput, trunks: Near, wet: (x: number, z: number) => boolean, segs: Segs): ParkLight[] {
  const out: ParkLight[] = []
  for (const w of i.water) {
    if (w.name !== CANAL && w.name !== LAKE && !isCrisol(w)) continue
    const ring = w.ring
    let next = EDGE_SPACING / 2
    let run = 0
    for (let k = 0; k < ring.length; k++) {
      const a = ring[k]!
      const b = ring[(k + 1) % ring.length]!
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const ux = len ? (b[0] - a[0]) / len : 0
      const uz = len ? (b[1] - a[1]) / len : 0
      while (len && next <= run + len) {
        const t = next - run
        next += EDGE_SPACING
        const q: XZ = [a[0] + ux * t, a[1] + uz * t]
        // outward: whichever side is dry
        let p: XZ = [q[0] - uz * EDGE_OUT, q[1] + ux * EDGE_OUT]
        if (wet(p[0], p[1])) p = [q[0] + uz * EDGE_OUT, q[1] - ux * EDGE_OUT]
        if (wet(p[0], p[1]) || i.blocked(p[0], p[1]) || trunks.any(p, TRUNK_CLEAR) || segs.edge(p, 4) < OFF_PATH) continue
        if (w.name === LAKE && segs.edge(p, LAKE_PATH + 4) > LAKE_PATH) continue
        out.push({ kind: 'edge', x: p[0], z: p[1], y: i.ground(p[0], p[1]), h: EDGE_H, radius: EDGE_R, color: COLOR.edge, on: nocheOn(p[0], p[1]) })
      }
      run += len
    }
  }
  return out
}

function stringTrees(i: PlaceInput, segs: Segs): ParkLight[] {
  const shores = i.water.filter((w) => w.name === CANAL || isCrisol(w))
  const found: { t: number; d: number }[] = []
  for (let t = 0; t < i.trees.length / 4; t++) {
    const p: XZ = [i.trees[t * 4]!, i.trees[t * 4 + 1]!]
    const d = Math.hypot(p[0] - CLUSTER.x, p[1] - CLUSTER.z)
    if (d > CLUSTER.radius) continue
    if (segs.edge(p, CLUSTER.near + 4) <= CLUSTER.near || shores.some((w) => ringDist(p, w.ring) <= CLUSTER.near)) found.push({ t, d })
  }
  found.sort((a, b) => a.d - b.d || a.t - b.t)
  return found.slice(0, CLUSTER.max).map(({ t }) => {
    const x = i.trees[t * 4]!
    const z = i.trees[t * 4 + 1]!
    const h = i.trees[t * 4 + 3]!
    return { kind: 'string', x, z, y: i.ground(x, z), h: h * 0.6, radius: Math.max(2, h * 0.45), color: COLOR.string, on: nocheOn(x, z), tree: t }
  })
}

function upTrees(i: PlaceInput, taken: Set<number>): ParkLight[] {
  const out: ParkLight[] = []
  for (const f of i.forecourts) {
    const near: { t: number; d: number }[] = []
    for (let t = 0; t < i.trees.length / 4; t++) {
      if (taken.has(t)) continue
      const d = Math.hypot(i.trees[t * 4]! - f.x, i.trees[t * 4 + 1]! - f.z)
      if (d < f.radius + UP_REACH) near.push({ t, d })
    }
    near.sort((a, b) => a.d - b.d || a.t - b.t)
    for (const { t } of near.slice(0, UP_PER)) {
      taken.add(t)
      const x = i.trees[t * 4]!
      const z = i.trees[t * 4 + 1]!
      out.push({ kind: 'up', x, z, y: i.ground(x, z), h: 0.3, radius: 2, color: COLOR.up, on: nocheOn(x, z), tree: t })
    }
  }
  return out
}
