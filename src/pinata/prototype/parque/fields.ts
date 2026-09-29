// PROTOTYPE — the park's ground as fields a shader can draw crisp from any distance (docs/superpowers/specs/
// 2026-09-29-park-far-ground-design.md): the distance to the nearest path or avenue centreline with that line's
// half-width (a line's edge is where they're equal: exact between texels, so a 3 m path survives 2 m texels), signed
// distances to polygons (plazas, water with its islands), byte encodings, the ground's height as half floats, and a
// walk grid a bit a cell. Pure: tested in Node (scripts/parque/check.mjs).
import * as THREE from 'three'
import type { Rect, Ring, XZ } from './geo'

export interface Grid {
  x0: number
  z0: number
  cell: number
  w: number
  h: number
}
export const gridOver = (r: Rect, cell: number): Grid => ({ x0: r.x0, z0: r.z0, cell, w: Math.ceil((r.x1 - r.x0) / cell), h: Math.ceil((r.z1 - r.z0) / cell) })
/** a grid whose texel centres are the points (ox + k·cell, oz + k·cell) (a lattice), from the last at or before the
 * rectangle's near corner to the first at or past its far one: the height map's, whose centres are the terrain's finest
 * vertices (cdlod.ts), so each vertex reads one texel exactly */
export function gridOnLattice(r: Rect, cell: number, ox: number, oz: number): Grid {
  const i0 = Math.floor((r.x0 - ox) / cell)
  const j0 = Math.floor((r.z0 - oz) / cell)
  const i1 = Math.ceil((r.x1 - ox) / cell)
  const j1 = Math.ceil((r.z1 - oz) / cell)
  return { x0: ox + (i0 - 0.5) * cell, z0: oz + (j0 - 0.5) * cell, cell, w: i1 - i0 + 1, h: j1 - j0 + 1 }
}

export const LINE_RANGE = 16
export const AREA_RANGE = 16

/** segments bucketed on a coarse grid (a bucket a `range` square), so each texel looks only at its 3 × 3 buckets */
class Buckets {
  readonly cells = new Map<number, number[]>()
  constructor(
    readonly g: Grid,
    readonly size: number,
    readonly segs: Float32Array, // x0 z0 x1 z1 per segment
  ) {
    const n = segs.length / 4
    for (let s = 0; s < n; s++) {
      const [ax, az, bx, bz] = [segs[s * 4]!, segs[s * 4 + 1]!, segs[s * 4 + 2]!, segs[s * 4 + 3]!]
      const i0 = Math.floor((Math.min(ax, bx) - g.x0) / size)
      const i1 = Math.floor((Math.max(ax, bx) - g.x0) / size)
      const j0 = Math.floor((Math.min(az, bz) - g.z0) / size)
      const j1 = Math.floor((Math.max(az, bz) - g.z0) / size)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const k = j * 100000 + i
          let b = this.cells.get(k)
          if (!b) this.cells.set(k, (b = []))
          b.push(s)
        }
    }
  }
  /** calls `fn(segment)` for the segments in the buckets round (x, z) */
  near(x: number, z: number, fn: (s: number) => void) {
    const i = Math.floor((x - this.g.x0) / this.size)
    const j = Math.floor((z - this.g.z0) / this.size)
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        const b = this.cells.get((j + dj) * 100000 + i + di)
        if (b) for (const s of b) fn(s)
      }
  }
}

function segDist(segs: Float32Array, s: number, x: number, z: number) {
  const ax = segs[s * 4]!
  const az = segs[s * 4 + 1]!
  const dx = segs[s * 4 + 2]! - ax
  const dz = segs[s * 4 + 3]! - az
  const l2 = dx * dx + dz * dz
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0
  return Math.hypot(x - ax - t * dx, z - az - t * dz)
}

/** each texel's distance to the nearest line's centreline (≤ range) and that line's half-width */
export function lineField(g: Grid, lines: { line: XZ[]; half: number }[], range: number) {
  const segs: number[] = []
  const halfOf: number[] = []
  for (const l of lines)
    for (let k = 1; k < l.line.length; k++) {
      segs.push(l.line[k - 1]![0], l.line[k - 1]![1], l.line[k]![0], l.line[k]![1])
      halfOf.push(l.half)
    }
  const sa = new Float32Array(segs)
  const b = new Buckets(g, range, sa)
  const dist = new Float32Array(g.w * g.h).fill(range)
  const half = new Float32Array(g.w * g.h)
  for (let j = 0; j < g.h; j++)
    for (let i = 0; i < g.w; i++) {
      const x = g.x0 + (i + 0.5) * g.cell
      const z = g.z0 + (j + 0.5) * g.cell
      const k = j * g.w + i
      b.near(x, z, (s) => {
        // the nearest edge wins, so a wide line next to a narrow one keeps its own width
        const d = segDist(sa, s, x, z)
        if (d - halfOf[s]! < dist[k]! - half[k]!) {
          dist[k] = Math.min(d, range)
          half[k] = halfOf[s]!
        }
      })
    }
  return { dist, half }
}

/** signed distance (< 0 inside, even-odd over all rings, so holes and islands are outside), clamped to ± range */
export function polygonSdf(g: Grid, rings: Ring[], range: number) {
  const segs: number[] = []
  for (const r of rings) for (let k = 0; k < r.length; k++) segs.push(r[k]![0], r[k]![1], r[(k + 1) % r.length]![0], r[(k + 1) % r.length]![1])
  const sa = new Float32Array(segs)
  const b = new Buckets(g, range, sa)
  const out = new Float32Array(g.w * g.h)
  const n = sa.length / 4
  const xs: number[] = []
  for (let j = 0; j < g.h; j++) {
    const z = g.z0 + (j + 0.5) * g.cell
    // the row's crossings, for the inside test
    xs.length = 0
    for (let s = 0; s < n; s++) {
      const az = sa[s * 4 + 1]!
      const bz = sa[s * 4 + 3]!
      if (az > z !== bz > z) xs.push(sa[s * 4]! + ((z - az) / (bz - az)) * (sa[s * 4 + 2]! - sa[s * 4]!))
    }
    xs.sort((a, c) => a - c)
    let c = 0
    for (let i = 0; i < g.w; i++) {
      const x = g.x0 + (i + 0.5) * g.cell
      while (c < xs.length && xs[c]! < x) c++
      const inside = c % 2 === 1
      let d = range
      b.near(x, z, (s) => void (d = Math.min(d, segDist(sa, s, x, z))))
      out[j * g.w + i] = inside ? -d : d
    }
  }
  return out
}

export const encodeUnsigned = (v: number, max: number) => Math.round(Math.max(0, Math.min(1, v / max)) * 255)
export const decodeUnsigned = (b: number, max: number) => (b / 255) * max
export const encodeSigned = (v: number, range: number) => Math.round(128 + Math.max(-1, Math.min(1, v / range)) * 127)
export const decodeSigned = (b: number, range: number) => ((b - 128) / 127) * range

/** bilinear between texel centres, clamped at the edges; `stride` values a texel, channel `ch` */
export function bilinear(g: Grid, data: ArrayLike<number>, stride: number, ch: number, x: number, z: number) {
  const fx = Math.min(g.w - 1, Math.max(0, (x - g.x0) / g.cell - 0.5))
  const fz = Math.min(g.h - 1, Math.max(0, (z - g.z0) / g.cell - 0.5))
  const i = Math.floor(fx)
  const j = Math.floor(fz)
  const u = fx - i
  const v = fz - j
  const i1 = Math.min(i + 1, g.w - 1)
  const j1 = Math.min(j + 1, g.h - 1)
  const at = (a: number, c: number) => data[(c * g.w + a) * stride + ch]!
  return (at(i, j) * (1 - u) + at(i1, j) * u) * (1 - v) + (at(i, j1) * (1 - u) + at(i1, j1) * u) * v
}

/** the height at each texel centre, as half floats (what the GPU's R16F texture holds) */
export function heightGrid(g: Grid, height: (x: number, z: number) => number) {
  const out = new Uint16Array(g.w * g.h)
  for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) out[j * g.w + i] = THREE.DataUtils.toHalfFloat(height(g.x0 + (i + 0.5) * g.cell, g.z0 + (j + 0.5) * g.cell))
  return out
}

/**
 * the height at each texel centre as the mean of the function at the texel's four corners, as half floats: a box over
 * the cell, so a basin's edge (1.4 m down over half a metre) steps down over a texel or two instead of all at once,
 * and the finest triangles through these values draw the shore as smoothly as a bilinear read between centres half a
 * cell over did (the ground as it was drawn before the grid moved onto the terrain's vertices). One evaluation a corner,
 * two rows held at a time.
 */
export function heightGridBoxed(g: Grid, height: (x: number, z: number) => number) {
  const out = new Uint16Array(g.w * g.h)
  let a = new Float64Array(g.w + 1)
  let b = new Float64Array(g.w + 1)
  const row = (r: Float64Array, j: number) => {
    const z = g.z0 + j * g.cell
    for (let i = 0; i <= g.w; i++) r[i] = height(g.x0 + i * g.cell, z)
  }
  row(a, 0)
  for (let j = 0; j < g.h; j++) {
    row(b, j + 1)
    for (let i = 0; i < g.w; i++) out[j * g.w + i] = THREE.DataUtils.toHalfFloat((a[i]! + a[i + 1]! + b[i]! + b[i + 1]!) / 4)
    ;[a, b] = [b, a]
  }
  return out
}

/** the 65,536 halfs decoded once */
let HALF: Float32Array | null = null

/**
 * a half-float grid read as the terrain draws it at its finest (cdlod.ts' patch, its vertices on the texel centres):
 * each cell between four centres is two triangles split along the diagonal from (i + 1, j) to (i, j + 1), and the
 * height is linear on each, so what stands on the ground stands on the drawn triangles, shores and all (bilinear would
 * bow away from them across a basin's edge). The corners are decoded through the lookup, inlined (no closure, no
 * proxy: this is called thousands of times a frame by the grass, the trees and the gardener). Clamped at the edges.
 */
export function halfGrid(g: Grid, halfs: Uint16Array) {
  if (!HALF) {
    HALF = new Float32Array(65536)
    for (let k = 0; k < 65536; k++) HALF[k] = THREE.DataUtils.fromHalfFloat(k)
  }
  const lut = HALF
  const { x0, z0, cell, w, h } = g
  return (x: number, z: number) => {
    const fx = Math.min(w - 1, Math.max(0, (x - x0) / cell - 0.5))
    const fz = Math.min(h - 1, Math.max(0, (z - z0) / cell - 0.5))
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const i1 = Math.min(i + 1, w - 1)
    const j1 = Math.min(j + 1, h - 1)
    const h10 = lut[halfs[j * w + i1]!]!
    const h01 = lut[halfs[j1 * w + i]!]!
    if (u + v <= 1) {
      const h00 = lut[halfs[j * w + i]!]!
      return h00 + (h10 - h00) * u + (h01 - h00) * v
    }
    const h11 = lut[halfs[j1 * w + i1]!]!
    return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v)
  }
}

export function packBits(mask: (i: number, j: number) => boolean, w: number, h: number) {
  const out = new Uint8Array(Math.ceil((w * h) / 8))
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (mask(i, j)) out[(j * w + i) >> 3]! |= 1 << ((j * w + i) & 7)
  return out
}
export const bitAt = (bits: Uint8Array, w: number, i: number, j: number) => ((bits[(j * w + i) >> 3]! >> ((j * w + i) & 7)) & 1) === 1
