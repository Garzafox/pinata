// PROTOTYPE — Horno 3, variant A ("Mosaico de piñata"): the big forms made the way the piñatas are made, at building
// scale. Extra implicit parts for sdf.ts's blend (a rounded box, a ring, a faceted hipped mass), a mesher for one
// piece (surface nets, then simplified), and the paper: a region grid painted per part and the tile-mosaic material.
// Reusable for any landmark: a building is a few blended masses, painted by what part (and which facet) a point is on.
import * as THREE from 'three'
import { type Field, type Part, type PartInfo, type V3, fieldOf, smin, surfaceNets, tube } from '../../../../paper/sdf'
import { simplifyMesh } from '../../../../paper/simplify'
import { type Paper, RELIEF, type TileLook, type Tiles, tileMaterial } from '../../../../paper/tileMaterial'

export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)

/** '#rrggbb' → the paper's sRGB bytes */
export const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** a steady per-cell random number 0…1 */
export const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

// ── parts ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A box with rounded edges (a pillowed crate of paper). PartInfo: t up its height, a round the vertical, r from it. */
export function roundBox(name: string, c: V3, half: V3, round: number, k: number): Part {
  const [hx, hy, hz] = [half[0] - round, half[1] - round, half[2] - round]
  return {
    name,
    k,
    bc: c,
    br: Math.hypot(...half),
    dist(x, y, z) {
      const qx = Math.abs(x - c[0]) - hx
      const qy = Math.abs(y - c[1]) - hy
      const qz = Math.abs(z - c[2]) - hz
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round
    },
    info(x, y, z, out) {
      out.t = (y - c[1] + half[1]) / (2 * half[1])
      out.a = Math.atan2(z - c[2], x - c[0])
      out.r = Math.hypot(x - c[0], z - c[2])
    },
  }
}

/** A ring round a vertical axis (a band, a bustle pipe). PartInfo.a is the angle round it. */
export function ring(name: string, c: V3, R: number, r: number, k: number): Part {
  return {
    name,
    k,
    bc: c,
    br: R + r,
    dist(x, y, z) {
      const q = Math.hypot(x - c[0], z - c[2]) - R
      return Math.hypot(q, y - c[1]) - r
    },
    info(x, y, z, out) {
      out.t = 0
      out.a = Math.atan2(z - c[2], x - c[0])
      out.r = Math.hypot(x - c[0], z - c[2])
    },
  }
}

/** a vertical-walled building mass on a convex plan with a hipped roof (every wall's roof plane at `pitch`), its top
 * cut flat at `cap`, all edges rounded by `round` */
export interface Mass {
  poly: [number, number][]
  wall: number
  pitch: number
  cap: number
  round: number
}

export interface Facet {
  /** outward normal (x, z), the plane's offset, the edge's direction and start, and its length */
  nx: number
  nz: number
  d: number
  tx: number
  tz: number
  ax: number
  az: number
  len: number
}

export function facets(poly: [number, number][]): Facet[] {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length
  const cz = poly.reduce((s, p) => s + p[1], 0) / poly.length
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length]!
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const tx = (b[0] - a[0]) / len
    const tz = (b[1] - a[1]) / len
    let nx = tz
    let nz = -tx
    if (nx * (a[0] - cx) + nz * (a[1] - cz) < 0) {
      nx = -nx
      nz = -nz
    }
    return { nx, nz, d: nx * a[0] + nz * a[1], tx, tz, ax: a[0], az: a[1], len }
  })
}

/** Which surface of a mass a point is nearest: 'wall' (facet i, u metres along it), 'roof' (facet i) or 'top'. */
export interface MassHit {
  kind: 'wall' | 'roof' | 'top'
  i: number
  u: number
}

export function massPart(name: string, m: Mass, k: number): Part & { hit: (x: number, y: number, z: number) => MassHit } {
  const fs = facets(m.poly)
  const sp = Math.sin(m.pitch)
  const cp = Math.cos(m.pitch)
  const xs = m.poly.map((p) => p[0])
  const zs = m.poly.map((p) => p[1])
  const bc: V3 = [(Math.min(...xs) + Math.max(...xs)) / 2, m.cap / 2, (Math.min(...zs) + Math.max(...zs)) / 2]
  const br = Math.hypot(Math.max(...xs) - bc[0], m.cap, Math.max(...zs) - bc[2]) + 2
  return {
    name,
    k,
    bc,
    br,
    dist(x, y, z) {
      let d = -(y + 2)
      for (const f of fs) {
        const s = f.nx * x + f.nz * z - f.d
        d = smax(d, s, m.round)
        d = smax(d, s * sp + (y - m.wall) * cp, m.round)
      }
      return smax(d, y - m.cap, m.round)
    },
    info(x, y, z, out) {
      out.t = y / m.cap
      out.a = Math.atan2(z - bc[2], x - bc[0])
      out.r = 0
    },
    hit(x, y, z) {
      let wi = 0
      let wall = -Infinity
      let ri = 0
      let roof = -Infinity
      fs.forEach((f, i) => {
        const s = f.nx * x + f.nz * z - f.d
        if (s > wall) {
          wall = s
          wi = i
        }
        const r = s * sp + (y - m.wall) * cp
        if (r > roof) {
          roof = r
          ri = i
        }
      })
      const top = y - m.cap
      const f = fs[wi]!
      if (wall >= roof && wall >= top) return { kind: 'wall', i: wi, u: (x - f.ax) * f.tx + (z - f.az) * f.tz }
      if (roof >= top) return { kind: 'roof', i: ri, u: 0 }
      return { kind: 'top', i: 0, u: 0 }
    },
  }
}

// ── curves ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A smooth path through control points (Catmull-Rom), `per` samples per span: bends a pipe run round its corners. */
export function smooth(pts: V3[], per: number): V3[] {
  const out: V3[] = []
  const P = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))]!
  for (let i = 0; i < pts.length - 1; i++)
    for (let s = 0; s < per; s++) {
      const t = s / per
      const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
      const t2 = t * t
      const t3 = t2 * t
      out.push([0, 1, 2].map((k) => 0.5 * (2 * p1[k]! + (-p0[k]! + p2[k]!) * t + (2 * p0[k]! - 5 * p1[k]! + 4 * p2[k]! - p3[k]!) * t2 + (-p0[k]! + 3 * p1[k]! - 3 * p2[k]! + p3[k]!) * t3)) as V3)
    }
  out.push(pts[pts.length - 1]!)
  return out
}

// ── meshing and paper ─────────────────────────────────────────────────────────────────────────────────────────────

/** One meshed piece: the blended field of `parts` over [min, max] at cell h, simplified to within `error` metres.
 * Also hands back the fine mesh, whose vertices say where the paper needs painting (paint's `near`). */
export function meshParts(parts: Part[] | Field, min: V3, max: V3, h: number, error: number) {
  const f = typeof parts === 'function' ? parts : fieldOf(parts)
  const fine = surfaceNets(f, min, max, h)
  return { geometry: simplifyMesh(fine, { error, weights: { normal: 2.5 } }), fine }
}

/** A chain of tube parts along a long path, a few points each, so the field's bounding spheres can skip the far ones;
 * the first chunk blends by k with what came before, the rest just join (no bulge where they overlap). */
export function pipeRun(name: string, pts: V3[], radius: (i: number) => number, k: number, per = 4): Part[] {
  const out: Part[] = []
  for (let i = 0; i < pts.length - 1; i += per - 1) {
    const idx = Array.from({ length: Math.min(per, pts.length - i) }, (_, j) => i + j)
    if (idx.length < 2) break
    out.push(tube(name, idx.map((j) => pts[j]!), idx.map(radius), i === 0 ? k : 0))
  }
  return out
}

/** the part nearest a point (bounding spheres skip the far ones) */
export function nearest(parts: Part[], p: V3, info?: PartInfo): Part {
  let best = Infinity
  let part = parts[0]!
  for (const q of parts) {
    if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
    const d = Math.abs(q.dist(...p))
    if (d < best) {
      best = d
      part = q
    }
  }
  if (info) part.info(...p, info)
  return part
}

/** Paints the region grid over [min, max]: `regionOf(p)` names a region per cell. With `near` (a mesh), only the cells
 * round its vertices are painted (the paper only ever looks there); the rest stay region 0. */
export function paint(min: V3, max: V3, vox: number, regions: readonly string[], regionOf: (p: V3) => string, near?: THREE.BufferGeometry): Tiles {
  const dims: V3 = [Math.ceil((max[0] - min[0]) / vox) + 1, Math.ceil((max[1] - min[1]) / vox) + 1, Math.ceil((max[2] - min[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  const index = new Map(regions.map((r, i) => [r, i]))
  const p: V3 = [0, 0, 0]
  const at = (i: number, j: number, k: number) => {
    p[0] = min[0] + (i + 0.5) * vox
    p[1] = min[1] + (j + 0.5) * vox
    p[2] = min[2] + (k + 0.5) * vox
    data[i + dims[0] * (j + dims[1] * k)] = index.get(regionOf(p)) ?? 0
  }
  if (!near) {
    for (let k = 0; k < dims[2]; k++) for (let j = 0; j < dims[1]; j++) for (let i = 0; i < dims[0]; i++) at(i, j, k)
    return { data, min, dims }
  }
  const done = new Uint8Array(data.length)
  const pos = near.attributes.position!.array
  for (let v = 0; v < pos.length; v += 3) {
    const ci = Math.floor((pos[v]! - min[0]) / vox)
    const cj = Math.floor((pos[v + 1]! - min[1]) / vox)
    const ck = Math.floor((pos[v + 2]! - min[2]) / vox)
    for (let k = Math.max(0, ck - 1); k <= Math.min(dims[2] - 1, ck + 1); k++)
      for (let j = Math.max(0, cj - 1); j <= Math.min(dims[1] - 1, cj + 1); j++)
        for (let i = Math.max(0, ci - 1); i <= Math.min(dims[0] - 1, ci + 1); i++) {
          const n = i + dims[0] * (j + dims[1] * k)
          if (done[n]) continue
          done[n] = 1
          at(i, j, k)
        }
  }
  return { data, min, dims }
}

export const LOOK: TileLook = { shingle: 0.68, value: 0.2, tilt: 0.22, roughness: 1, ...RELIEF }

/** the tile-mosaic paper for a piece: its region grid, one colour per region, the tile size (metres) */
export function paper(tiles: Tiles, colors: Record<string, string>, regions: readonly string[], tileW: number, tileH: number, vox: number, look: Partial<TileLook> = {}) {
  const p: Paper = { colors: regions.map((r) => hex(colors[r]!)), tileW, tileH, vox }
  return tileMaterial(tiles, { ...LOOK, ...look }, p).material
}

/** a coarse patchwork grid over a box: each `vox` cell takes a region by weight (weathered steel, two-tone strips) */
export function patchTiles(min: V3, max: V3, vox: number, weights: number[], seed = 1): Tiles {
  const total = weights.reduce((a, b) => a + b, 0)
  return paint(min, max, vox, weights.map((_, i) => String(i)), (p) => {
    let r = cell(Math.floor(p[0] / vox) + seed, Math.floor(p[1] / vox), Math.floor(p[2] / vox)) * total
    for (let i = 0; i < weights.length; i++) if ((r -= weights[i]!) < 0) return String(i)
    return '0'
  })
}

export const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3

/** the bounding box of a geometry, padded */
export function boxOf(g: THREE.BufferGeometry, pad = 1): [V3, V3] {
  g.computeBoundingBox()
  const b = g.boundingBox!
  return [
    [b.min.x - pad, b.min.y - pad, b.min.z - pad],
    [b.max.x + pad, b.max.y + pad, b.max.z + pad],
  ]
}
