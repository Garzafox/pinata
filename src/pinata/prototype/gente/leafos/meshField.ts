// PROTOTYPE — throwaway look test (see ./leafos.ts): a closed triangle mesh as a signed distance field, so the game's own
// skin can join SDF stand-ins in one smooth union (../../paper/sdf.ts) and be meshed as one surface, with no seam where
// they meet. The triangles sit in a grid of cells; a cell lists every triangle within one cell of it, so a query near
// the surface is exact, and a query in an empty cell answers ±one cell (outside if a flood fill from the grid's border
// reaches it, else whichever side of the mesh its centre is on). Signs come from the angle-weighted pseudonormal of the
// nearest feature (a face, an edge or a corner), which can't flip beside a sharp edge or a fan's hub.
import type { Part, V3 } from '../../paper/sdf'
import { NO_INFO } from '../../humano/body'

export interface Nearest {
  /** the triangle's index, and the point's barycentric weights on it */
  tri: number
  u: number
  v: number
  w: number
  d: number
}

/** Closest point on triangle abc to p, as barycentric weights (Ericson, Real-Time Collision Detection 5.1.5). */
function closest(p: V3, a: V3, b: V3, c: V3): [number, number, number] {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
  const dot = (x: number[], y: number[]) => x[0]! * y[0]! + x[1]! * y[1]! + x[2]! * y[2]!
  const d1 = dot(ab, ap)
  const d2 = dot(ac, ap)
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0]
  const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]]
  const d3 = dot(ab, bp)
  const d4 = dot(ac, bp)
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0]
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const t = d1 / (d1 - d3)
    return [1 - t, t, 0]
  }
  const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]
  const d5 = dot(ab, cp)
  const d6 = dot(ac, cp)
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1]
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const t = d2 / (d2 - d6)
    return [1 - t, 0, t]
  }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const t = (d4 - d3) / (d4 - d3 + (d5 - d6))
    return [0, 1 - t, t]
  }
  const den = 1 / (va + vb + vc)
  const v = vb * den
  const w = vc * den
  return [1 - v - w, v, w]
}

export class MeshField {
  /** the triangles' corner positions */
  readonly tris: [V3, V3, V3][]
  /** angle-weighted pseudonormals (Bærentzen & Aanæs): per face, per corner, per edge (keyed by its two indices) */
  private fn: V3[]
  private vn: Map<number, V3>
  private en: Map<string, V3>
  private lo: V3
  private dims: V3
  private cells: Map<number, number[]>
  /** per empty cell: 1 inside the mesh, 0 outside */
  private inside: Uint8Array

  /** `idx` indexes `v`, closed and wound outward (counter-clockwise seen from outside); `cell` is the grid's spacing. */
  constructor(
    v: V3[],
    private idx: [number, number, number][],
    private cell: number,
  ) {
    this.tris = idx.map(([a, b, c]) => [v[a]!, v[b]!, v[c]!])
    const sub = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
    const unit = (p: V3): V3 => {
      const l = Math.hypot(...p) || 1
      return [p[0] / l, p[1] / l, p[2] / l]
    }
    const crossp = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    this.fn = this.tris.map(([a, b, c]) => unit(crossp(sub(b, a), sub(c, a))))
    // a point off a corner or an edge takes its side from the normals of every face there, so a sharp edge or a fan's
    // hub can't flip it
    this.vn = new Map()
    this.en = new Map()
    const addTo = <K>(m: Map<K, V3>, k: K, n: V3, w: number) => {
      const o = m.get(k) ?? [0, 0, 0]
      m.set(k, [o[0] + n[0] * w, o[1] + n[1] * w, o[2] + n[2] * w])
    }
    idx.forEach((t, ti) => {
      const n = this.fn[ti]!
      for (let e = 0; e < 3; e++) {
        const i = t[e]!
        const j = t[(e + 1) % 3]!
        const k = t[(e + 2) % 3]!
        const u1 = unit(sub(v[j]!, v[i]!))
        const u2 = unit(sub(v[k]!, v[i]!))
        const angle = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1] + u1[2] * u2[2])))
        addTo(this.vn, i, n, angle)
        addTo(this.en, i < j ? `${i},${j}` : `${j},${i}`, n, 1)
      }
    })
    const lo: V3 = [Infinity, Infinity, Infinity]
    const hi: V3 = [-Infinity, -Infinity, -Infinity]
    for (const t of this.tris)
      for (const p of t)
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i]!, p[i]!)
          hi[i] = Math.max(hi[i]!, p[i]!)
        }
    // a border of empty cells all round, for the flood fill
    this.lo = [lo[0] - 2 * cell, lo[1] - 2 * cell, lo[2] - 2 * cell]
    this.dims = [0, 1, 2].map((i) => Math.ceil((hi[i]! - lo[i]!) / cell) + 5) as V3
    this.cells = new Map()
    this.tris.forEach((t, ti) => {
      const a = [0, 1, 2].map((i) => Math.floor((Math.min(t[0][i]!, t[1][i]!, t[2][i]!) - this.lo[i]!) / cell) - 1)
      const b = [0, 1, 2].map((i) => Math.floor((Math.max(t[0][i]!, t[1][i]!, t[2][i]!) - this.lo[i]!) / cell) + 1)
      for (let x = a[0]!; x <= b[0]!; x++)
        for (let y = a[1]!; y <= b[1]!; y++)
          for (let z = a[2]!; z <= b[2]!; z++) {
            const k = this.key(x, y, z)
            const l = this.cells.get(k)
            if (l) l.push(ti)
            else this.cells.set(k, [ti])
          }
    })
    // the empty cells reached from the border are outside
    const [nx, ny, nz] = this.dims
    const outside = new Uint8Array(nx * ny * nz)
    const stack = [this.key(0, 0, 0)]
    outside[stack[0]!] = 1
    while (stack.length) {
      const k = stack.pop()!
      const x = k % nx
      const y = Math.floor(k / nx) % ny
      const z = Math.floor(k / (nx * ny))
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
        const X = x + dx
        const Y = y + dy
        const Z = z + dz
        if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue
        const q = this.key(X, Y, Z)
        if (outside[q] || this.cells.has(q)) continue
        outside[q] = 1
        stack.push(q)
      }
    }
    // an empty cell the fill didn't reach is walled in by triangles, but walled in is not inside (the web between a
    // thumb and a palm): each one asks every triangle which side of the mesh its centre is on
    this.inside = new Uint8Array(nx * ny * nz)
    const all = this.tris.map((_, i) => i)
    for (let k = 0; k < nx * ny * nz; k++) {
      if (outside[k] || this.cells.has(k)) continue
      const x = k % nx
      const y = Math.floor(k / nx) % ny
      const z = Math.floor(k / (nx * ny))
      const c: V3 = [this.lo[0] + (x + 0.5) * cell, this.lo[1] + (y + 0.5) * cell, this.lo[2] + (z + 0.5) * cell]
      this.inside[k] = this.signed(c, this.pick(c, all)!) < 0 ? 1 : 0
    }
  }

  private key(x: number, y: number, z: number) {
    return x + this.dims[0] * (y + this.dims[1] * z)
  }

  /** the nearest of the triangles in `list` */
  private pick(p: V3, list: number[]): Nearest | null {
    let best: Nearest | null = null
    for (const ti of list) {
      const [a, b, c] = this.tris[ti]!
      const [u, v, w] = closest(p, a, b, c)
      const d = Math.hypot(p[0] - (a[0] * u + b[0] * v + c[0] * w), p[1] - (a[1] * u + b[1] * v + c[1] * w), p[2] - (a[2] * u + b[2] * v + c[2] * w))
      if (!best || d < best.d) best = { tri: ti, u, v, w, d }
    }
    return best
  }

  /** the distance to the nearest point, signed by the pseudonormal of the feature it lies on (face, edge or corner) */
  private signed(p: V3, b: Nearest): number {
    const [a, bb, c] = this.tris[b.tri]!
    const q = [a[0] * b.u + bb[0] * b.v + c[0] * b.w, a[1] * b.u + bb[1] * b.v + c[1] * b.w, a[2] * b.u + bb[2] * b.v + c[2] * b.w]
    const t = this.idx[b.tri]!
    const wts = [b.u, b.v, b.w]
    const zero = wts.map((x) => x < 1e-6)
    const nz = zero.filter(Boolean).length
    let n: V3
    if (nz === 2) n = this.vn.get(t[wts.findIndex((x) => x >= 1e-6)]!)!
    else if (nz === 1) {
      const e = t.filter((_, i) => !zero[i])
      n = this.en.get(e[0]! < e[1]! ? `${e[0]},${e[1]}` : `${e[1]},${e[0]}`)!
    } else n = this.fn[b.tri]!
    return (p[0] - q[0]!) * n[0] + (p[1] - q[1]!) * n[1] + (p[2] - q[2]!) * n[2] < 0 ? -b.d : b.d
  }

  /** the nearest triangle among those listed near p (null: none listed there) */
  nearest(x: number, y: number, z: number): Nearest | null {
    const c = [x, y, z].map((v, i) => Math.floor((v - this.lo[i]!) / this.cell))
    if (c.some((v, i) => v < 0 || v >= this.dims[i]!)) return null
    const list = this.cells.get(this.key(c[0]!, c[1]!, c[2]!))
    return list ? this.pick([x, y, z], list) : null
  }

  dist(x: number, y: number, z: number): number {
    const b = this.nearest(x, y, z)
    if (b) return this.signed([x, y, z], b)
    const c = [x, y, z].map((v, i) => Math.floor((v - this.lo[i]!) / this.cell))
    const inGrid = c.every((v, i) => v >= 0 && v < this.dims[i]!)
    return inGrid && this.inside[this.key(c[0]!, c[1]!, c[2]!)] ? -this.cell : this.cell
  }

  /** as an SDF part for ../../paper/sdf.ts's fields, blending with the parts before it over `k`, grown by `grow` */
  part(name: string, k: number, grow = 0): Part {
    const lo = this.lo
    const hi = this.dims.map((d, i) => lo[i]! + d * this.cell)
    const bc: V3 = [(lo[0] + hi[0]!) / 2, (lo[1] + hi[1]!) / 2, (lo[2] + hi[2]!) / 2]
    return { name, k, bc, br: Math.hypot(hi[0]! - bc[0], hi[1]! - bc[1], hi[2]! - bc[2]), dist: (x, y, z) => this.dist(x, y, z) - grow, info: NO_INFO }
  }
}

/**
 * Closes a triangle mesh's open edges: each boundary loop gets a fan from its centroid, wound to match the triangles
 * beside it. Takes and returns triangles as vertex index triples over `v`, whose loop centroids it appends.
 */
export function capped(v: V3[], tris: [number, number, number][]): [number, number, number][] {
  const edge = new Map<string, [number, number]>()
  for (const [a, b, c] of tris)
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
      const k = p < q ? `${p},${q}` : `${q},${p}`
      if (edge.has(k)) edge.delete(k)
      else edge.set(k, [p, q])
    }
  // an open edge p→q (as its triangle winds it) is capped by q→p→centre
  const next = new Map<number, number>()
  for (const [p, q] of edge.values()) next.set(q, p)
  const out = [...tris]
  const seen = new Set<number>()
  for (const start of next.keys()) {
    if (seen.has(start)) continue
    const loop: number[] = []
    let at: number | undefined = start
    while (at !== undefined && !seen.has(at)) {
      seen.add(at)
      loop.push(at)
      at = next.get(at)
    }
    if (loop.length < 3) continue
    const c: V3 = [0, 0, 0]
    for (const i of loop) for (let k = 0; k < 3; k++) c[k]! += v[i]![k]! / loop.length
    const ci = v.length
    v.push(c)
    for (let i = 0; i < loop.length; i++) out.push([loop[i]!, loop[(i + 1) % loop.length]!, ci])
  }
  return out
}

/**
 * Triangles in a grid of cells, for rays: does a ray from `o` along unit `d` meet any within `maxT`? (Möller–Trumbore
 * against the triangles listed in the cells the ray passes through.)
 */
export class RayGrid {
  private lo: V3
  private cells = new Map<string, number[]>()

  constructor(
    private tris: [V3, V3, V3][],
    private cell: number,
  ) {
    const lo: V3 = [Infinity, Infinity, Infinity]
    for (const t of tris) for (const p of t) for (let i = 0; i < 3; i++) lo[i] = Math.min(lo[i]!, p[i]!)
    this.lo = lo
    tris.forEach((t, ti) => {
      const a = [0, 1, 2].map((i) => Math.floor((Math.min(t[0][i]!, t[1][i]!, t[2][i]!) - lo[i]!) / cell))
      const b = [0, 1, 2].map((i) => Math.floor((Math.max(t[0][i]!, t[1][i]!, t[2][i]!) - lo[i]!) / cell))
      for (let x = a[0]!; x <= b[0]!; x++)
        for (let y = a[1]!; y <= b[1]!; y++)
          for (let z = a[2]!; z <= b[2]!; z++) {
            const k = `${x},${y},${z}`
            const l = this.cells.get(k)
            if (l) l.push(ti)
            else this.cells.set(k, [ti])
          }
    })
  }

  hit(o: V3, d: V3, maxT: number): boolean {
    const seen = new Set<number>()
    const step = this.cell * 0.5
    for (let t = 0; t <= maxT + step; t += step) {
      const k = [0, 1, 2].map((i) => Math.floor((o[i]! + d[i]! * Math.min(t, maxT) - this.lo[i]!) / this.cell)).join(',')
      for (const ti of this.cells.get(k) ?? []) {
        if (seen.has(ti)) continue
        seen.add(ti)
        const h = this.test(o, d, this.tris[ti]!)
        if (h >= 0 && h <= maxT) return true
      }
    }
    return false
  }

  /** the nearest hit along the ray within maxT: how far, and the triangle's normal facing back along the ray */
  cast(o: V3, d: V3, maxT: number): { t: number; n: V3 } | null {
    const seen = new Set<number>()
    const step = this.cell * 0.5
    let best = Infinity
    let tri = -1
    for (let t = 0; t <= maxT + step && t <= best + this.cell; t += step) {
      const k = [0, 1, 2].map((i) => Math.floor((o[i]! + d[i]! * Math.min(t, maxT) - this.lo[i]!) / this.cell)).join(',')
      for (const ti of this.cells.get(k) ?? []) {
        if (seen.has(ti)) continue
        seen.add(ti)
        const h = this.test(o, d, this.tris[ti]!)
        if (h >= 0 && h <= maxT && h < best) {
          best = h
          tri = ti
        }
      }
    }
    if (tri < 0) return null
    const [a, b, c] = this.tris[tri]!
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    let n: V3 = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!]
    const l = Math.hypot(...n) || 1
    n = [n[0] / l, n[1] / l, n[2] / l]
    if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0) n = [-n[0], -n[1], -n[2]]
    return { t: best, n }
  }

  private test(o: V3, d: V3, [a, b, c]: [V3, V3, V3]): number {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const p = [d[1] * e2[2]! - d[2] * e2[1]!, d[2] * e2[0]! - d[0] * e2[2]!, d[0] * e2[1]! - d[1] * e2[0]!]
    const det = e1[0]! * p[0]! + e1[1]! * p[1]! + e1[2]! * p[2]!
    if (Math.abs(det) < 1e-12) return -1
    const inv = 1 / det
    const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]]
    const u = (s[0]! * p[0]! + s[1]! * p[1]! + s[2]! * p[2]!) * inv
    if (u < 0 || u > 1) return -1
    const q = [s[1]! * e1[2]! - s[2]! * e1[1]!, s[2]! * e1[0]! - s[0]! * e1[2]!, s[0]! * e1[1]! - s[1]! * e1[0]!]
    const v = (d[0] * q[0]! + d[1] * q[1]! + d[2] * q[2]!) * inv
    if (v < 0 || u + v > 1) return -1
    return (e2[0]! * q[0]! + e2[1]! * q[1]! + e2[2]! * q[2]!) * inv
  }
}
