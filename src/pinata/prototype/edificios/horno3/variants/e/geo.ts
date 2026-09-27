// PROTOTYPE — Horno 3, variant E (papel picado): a small geometry builder for paper models at building scale. One Geo
// collects the triangles for one material (positions, normals, uvs, vertex colours) and turns them into one indexed
// BufferGeometry, so a whole building is a couple of draw calls. Primitives: flat quads, boxes and beams, lathes (a
// profile turned round an axis), swept pipes with rounded bends, and ring decks round a vessel. Every triangle is wound
// to agree with its normals (the materials are double-sided, so either face of a sheet lights correctly).
import * as THREE from 'three'

export type V3 = [number, number, number]
export type V2 = [number, number]

export const Y: V3 = [0, 1, 0]
export const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1))
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const dist = (a: V3, b: V3) => len(sub(a, b))

/** a colour from a hex string (linear, as vertex colours want) */
export const hex = (h: string) => new THREE.Color(h)
/** a colour a little lighter (t > 0) or darker (t < 0), for paper that isn't all one dye lot */
export const shade = (c: THREE.Color, t: number) => (t >= 0 ? c.clone().lerp(new THREE.Color(1, 1, 1), t) : c.clone().multiplyScalar(1 + t))

export class Geo {
  private p: number[] = []
  private n: number[] = []
  private t: number[] = []
  private c: number[] = []
  private i: number[] = []

  get triangles() {
    return this.i.length / 3
  }

  vert(p: V3, n: V3, u: number, v: number, c: THREE.Color): number {
    this.p.push(p[0], p[1], p[2])
    this.n.push(n[0], n[1], n[2])
    this.t.push(u, v)
    this.c.push(c.r, c.g, c.b)
    return this.p.length / 3 - 1
  }

  /** a triangle, re-wound if it faces away from its first vertex's normal */
  tri(a: number, b: number, c: number) {
    const P = this.p
    const ax = P[a * 3]!, ay = P[a * 3 + 1]!, az = P[a * 3 + 2]!
    const e1: V3 = [P[b * 3]! - ax, P[b * 3 + 1]! - ay, P[b * 3 + 2]! - az]
    const e2: V3 = [P[c * 3]! - ax, P[c * 3 + 1]! - ay, P[c * 3 + 2]! - az]
    const f = cross(e1, e2)
    const n: V3 = [this.n[a * 3]!, this.n[a * 3 + 1]!, this.n[a * 3 + 2]!]
    if (dot(f, n) < 0) this.i.push(a, c, b)
    else this.i.push(a, b, c)
  }

  /** a flat quad p0 p1 p2 p3 (in order round its edge), one uv and one colour per corner or one colour for all */
  quad(p0: V3, p1: V3, p2: V3, p3: V3, uv: [V2, V2, V2, V2], c: THREE.Color | THREE.Color[]) {
    const n = norm(cross(sub(p1, p0), sub(p3, p0)))
    const col = (k: number) => (Array.isArray(c) ? c[k]! : c)
    const a = this.vert(p0, n, uv[0][0], uv[0][1], col(0))
    const b = this.vert(p1, n, uv[1][0], uv[1][1], col(1))
    const d = this.vert(p2, n, uv[2][0], uv[2][1], col(2))
    const e = this.vert(p3, n, uv[3][0], uv[3][1], col(3))
    this.tri(a, b, d)
    this.tri(a, d, e)
  }

  /** a quad with card uvs (metres / 2 along its two edges), for the grained card */
  card(p0: V3, p1: V3, p2: V3, p3: V3, c: THREE.Color | THREE.Color[]) {
    const w = dist(p0, p1) * 0.5
    const h = dist(p0, p3) * 0.5
    this.quad(p0, p1, p2, p3, [[0, 0], [w, 0], [w, h], [0, h]], c)
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.setIndex(this.i)
    g.computeBoundingSphere()
    return g
  }
}

/** two unit vectors perpendicular to `t` (and to each other) */
export function basis(t: V3, hint: V3 = Y): [V3, V3] {
  const h = Math.abs(dot(norm(hint), t)) > 0.95 ? ([1, 0, 0] as V3) : hint
  const s = norm(cross(t, h))
  return [s, cross(s, t)]
}

/** a box round `c` on the axes `ax` (unit), half sizes `h` */
export function box(g: Geo, c: V3, ax: [V3, V3, V3], h: V3, col: THREE.Color) {
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3
    const d = (a + 2) % 3
    for (const s of [-1, 1]) {
      const f = add(c, ax[a]!, s * h[a]!)
      const B = mul(ax[b]!, h[b]!)
      const D = mul(ax[d]!, h[d]!)
      g.card(add(sub(f, B), D, -1), add(add(f, B), D, -1), add(add(f, B), D), add(sub(f, B), D), shade(col, s * a * 0.03))
    }
  }
}

/** a beam from a to b, w wide (along the side) and h deep (toward `hint`) */
export function beam(g: Geo, a: V3, b: V3, w: number, h: number, col: THREE.Color, hint: V3 = Y) {
  const t = norm(sub(b, a))
  const [s, u] = basis(t, hint)
  box(g, lerp(a, b, 0.5), [s, u, t], [w / 2, h / 2, dist(a, b) / 2], col)
}

/**
 * A lathe: the profile (radius, height) turned round the vertical axis through `c`, `seg` sides. Each profile segment
 * is its own band (a hard crease between bands, like strips of card glued round), coloured by `colorOf(k)`.
 */
export function lathe(g: Geo, c: V3, prof: V2[], seg: number, colorOf: (k: number) => THREE.Color, turn = 0) {
  for (let k = 0; k + 1 < prof.length; k++) {
    const [r0, y0] = prof[k]!
    const [r1, y1] = prof[k + 1]!
    const dr = r1 - r0
    const dy = y1 - y0
    const l = Math.hypot(dr, dy) || 1
    const nr = dy / l
    const ny = -dr / l
    const col = colorOf(k)
    const row0: number[] = []
    const row1: number[] = []
    for (let j = 0; j <= seg; j++) {
      const a = turn + (j / seg) * Math.PI * 2
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const n: V3 = [ca * nr, ny, sa * nr]
      const u = (j / seg) * Math.PI * Math.max(r0, r1, 0.5)
      row0.push(g.vert([c[0] + ca * r0, c[1] + y0, c[2] + sa * r0], n, u, y0 * 0.5, col))
      row1.push(g.vert([c[0] + ca * r1, c[1] + y1, c[2] + sa * r1], n, u, y1 * 0.5, col))
    }
    for (let j = 0; j < seg; j++) {
      g.tri(row0[j]!, row0[j + 1]!, row1[j + 1]!)
      g.tri(row0[j]!, row1[j + 1]!, row1[j]!)
    }
  }
}

/** a polyline with each corner rounded off (radius r, `steps` points per bend) */
export function roundPath(pts: V3[], r: number, steps = 6): V3[] {
  if (pts.length < 3) return pts
  const out: V3[] = [pts[0]!]
  for (let i = 1; i + 1 < pts.length; i++) {
    const p = pts[i]!
    const a = pts[i - 1]!
    const b = pts[i + 1]!
    const d0 = norm(sub(p, a))
    const d1 = norm(sub(b, p))
    const turn = Math.acos(Math.max(-1, Math.min(1, dot(d0, d1))))
    const t = Math.min(r * Math.tan(turn / 2), dist(p, a) * 0.45, dist(p, b) * 0.45)
    const s = add(p, d0, -t)
    const e = add(p, d1, t)
    for (let k = 0; k <= steps; k++) {
      const u = k / steps
      // a quadratic Bézier with the corner as its control point
      out.push(add(add(mul(s, (1 - u) * (1 - u)), p, 2 * u * (1 - u)), e, u * u))
    }
  }
  out.push(pts[pts.length - 1]!)
  return out
}

/** a pipe of radius r swept along `path` (use roundPath for bends), `seg` sides, capped at the ends */
export function pipe(g: Geo, path: V3[], r: number, seg: number, col: THREE.Color, { caps = true, closed = false } = {}) {
  const n = path.length
  const tan = (i: number): V3 => {
    const a = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]!
    const b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!
    return norm(sub(b, a))
  }
  let [s] = basis(tan(0))
  const rings: number[][] = []
  let along = 0
  for (let i = 0; i < n; i++) {
    const t = tan(i)
    // parallel transport: keep the side vector square to the new tangent
    s = norm(sub(s, mul(t, dot(s, t))))
    const u = cross(t, s)
    if (i > 0) along += dist(path[i]!, path[i - 1]!)
    const ring: number[] = []
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const d = add(mul(s, Math.cos(a)), u, Math.sin(a))
      ring.push(g.vert(add(path[i]!, d, r), d, (j / seg) * Math.PI * r, along * 0.5, col))
    }
    rings.push(ring)
  }
  const last = closed ? n : n - 1
  for (let i = 0; i < last; i++) {
    const A = rings[i]!
    const B = rings[(i + 1) % n]!
    for (let j = 0; j < seg; j++) {
      g.tri(A[j]!, A[j + 1]!, B[j + 1]!)
      g.tri(A[j]!, B[j + 1]!, B[j]!)
    }
  }
  if (caps && !closed) {
    for (const [i, sign] of [[0, -1], [n - 1, 1]] as const) {
      const t = mul(tan(i), sign)
      const cIdx = g.vert(path[i]!, t, 0, 0, shade(col, -0.2))
      const ring: number[] = []
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2
        const d = add(mul(s, Math.cos(a)), cross(tan(i), s), Math.sin(a))
        ring.push(g.vert(add(path[i]!, d, r), t, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, shade(col, -0.2)))
      }
      for (let j = 0; j < seg; j++) g.tri(cIdx, ring[j]!, ring[j + 1]!)
    }
  }
}

/** points round a circle (x, z) of radius r at height y, `n` of them */
export function circle(c: V3, r: number, n: number, turn = 0): V3[] {
  return Array.from({ length: n }, (_, k) => {
    const a = turn + (k / n) * Math.PI * 2
    return [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r] as V3
  })
}

/**
 * A deck: the flat ring between a polygon `outline` (x, z offsets round `c`, at height c.y) and a circle of radius
 * `inner` round the same centre (the vessel it wraps), `t` thick, each outline edge cut into `per` pieces.
 */
export function ringDeck(g: Geo, c: V3, outline: V2[], inner: number, t: number, top: THREE.Color, per = 3) {
  const pts: V3[] = []
  for (let k = 0; k < outline.length; k++) {
    const a = outline[k]!
    const b = outline[(k + 1) % outline.length]!
    for (let j = 0; j < per; j++) {
      const u = j / per
      pts.push([c[0] + a[0] + (b[0] - a[0]) * u, c[1], c[2] + a[1] + (b[1] - a[1]) * u])
    }
  }
  const ins = pts.map((p): V3 => {
    const d = norm([p[0] - c[0], 0, p[2] - c[2]])
    return [c[0] + d[0] * inner, c[1], c[2] + d[2] * inner]
  })
  const under = shade(top, -0.35)
  const down: V3 = [0, -t, 0]
  for (let k = 0; k < pts.length; k++) {
    const k1 = (k + 1) % pts.length
    const [o0, o1, i0, i1] = [pts[k]!, pts[k1]!, ins[k]!, ins[k1]!]
    g.card(i0, o0, o1, i1, shade(top, (k % 2) * 0.04))
    g.card(add(i0, down), add(o0, down), add(o1, down), add(i1, down), under)
    g.card(add(o0, down), add(o1, down), o1, o0, shade(top, -0.15))
  }
}
