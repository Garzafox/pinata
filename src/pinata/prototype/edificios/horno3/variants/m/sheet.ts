// PROTOTYPE — variant M's paper sink: everything in "Papel recortado" is cut paper, collected into vertex-coloured
// geometry. A Sheet holds positions, flat normals, colours and a print pattern per vertex (./paper.ts draws the pattern
// in world space: louvre lines, paving, planting, solar cells, glazing). Two kinds of paper go in:
//   card     a cut piece with thickness: its face (and optionally its back) in the paper's colour and its cut edge a
//            paler band where the knife went through, so every layer reads as a separate sheet
//   strip    a thin single sheet (railings, lattices, stairs, flags), drawn double-sided
// and a few folded forms built from them: faceted lathes, mitred polygon tubes, collars, boxes.
// Every vertex also carries the landmark effects' tags (../../../fx/tag.ts): the part and the role the Sheet is set to
// when it's written (`part`, `role`), and a `glow` of M's own (./paper.ts): 1 takes the stage's night light, 0 doesn't
// (cladding and furniture), 2 is a lit lantern, 3 catches the lanterns' light (the papel picado).
import * as THREE from 'three'
import { FX_PART, FX_ROLE, pushTag } from '../../../fx/tag'

export type V3 = [number, number, number]
export type P2 = [number, number]

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1))
export const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const UP: V3 = [0, 1, 0]

/** the print patterns (./paper.ts) */
export const PAT = { PLAIN: 0, LOUVRE: 1, PAVING: 2, PLANTING: 3, SOLAR: 4, GLASS: 5, GRAVEL: 6 } as const
/** how a vertex takes the night (./paper.ts): none, the stage's light, a lantern of M's own, or its lanterns' light */
export const GLOW = { OFF: 0, FX: 1, LANTERN: 2, CATCH: 3 } as const
export type Pattern = (typeof PAT)[keyof typeof PAT]

/** a plane to lay a card in: (s, t) sits at o + s·u + t·v; the card's thickness runs along n */
export interface Frame {
  o: V3
  u: V3
  v: V3
  n: V3
}

/** a frame on a → b: u along it, v the given `up` made square to it, n = u × v */
export function frameAlong(a: V3, b: V3, up: V3): Frame {
  const u = norm(sub(b, a))
  let v = sub(up, mul(u, dot(up, u)))
  if (len(v) < 1e-6) v = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  v = norm(v)
  return { o: a, u, v, n: cross(u, v) }
}
/** the horizontal frame at height y: (s, t) = (x, z), thickness up */
export const flatAt = (y: number): Frame => ({ o: [0, y, 0], u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] })

export const area2 = (p: P2[]) => {
  let a = 0
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length]!
    a += p[i]![0] * q[1] - q[0] * p[i]![1]
  }
  return a / 2
}

/** sRGB hex → working colour */
export const hex = (h: string) => new THREE.Color(h)
/** a colour a shade lighter (k > 0) or darker (k < 0), in linear light */
export const shade = (c: THREE.Color, k: number) => c.clone().multiplyScalar(1 + k)
const CORE = new THREE.Color('#e8dcc8')
/** the cut edge: a little of the paper's pale core shows where the knife went through */
export const edgeOf = (c: THREE.Color, core = 0.32) => c.clone().lerp(CORE, core)

export interface CardOpts {
  /** the cut edge's colour (default edgeOf(face)); false: no edge */
  edge?: THREE.Color | false
  /** the back face's colour (default face × 0.8); false: no back */
  back?: THREE.Color | false
  pattern?: Pattern
}

export class Sheet {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  pat: number[] = []
  idx: number[] = []
  parts: number[] = []
  roles: number[] = []
  glows: number[] = []
  /** the pattern new vertices are printed with */
  pattern: Pattern = PAT.PLAIN
  /** the tags new vertices get: the part's index in PARTS, the role's in ROLES, and the glow */
  part = -1
  role = 0
  glow: number = GLOW.FX

  vert(p: V3, n: V3, c: THREE.Color) {
    this.pos.push(p[0], p[1], p[2])
    this.nor.push(n[0], n[1], n[2])
    this.col.push(c.r, c.g, c.b)
    this.pat.push(this.pattern)
    pushTag(this.parts, this.roles, this.part, this.role, 1)
    this.glows.push(this.glow)
    return this.pos.length / 3 - 1
  }

  /** draws `fn` with the role (and the glow) switched, then switches them back */
  as(role: number, fn: () => void, glow: number = this.glow) {
    const [r, g] = [this.role, this.glow]
    this.role = role
    this.glow = glow
    fn()
    this.role = r
    this.glow = g
  }

  /** a triangle facing n (its winding fixed to match) */
  tri(a: number, b: number, c: number, n: V3) {
    const P = this.pos
    const ab: V3 = [P[b * 3]! - P[a * 3]!, P[b * 3 + 1]! - P[a * 3 + 1]!, P[b * 3 + 2]! - P[a * 3 + 2]!]
    const ac: V3 = [P[c * 3]! - P[a * 3]!, P[c * 3 + 1]! - P[a * 3 + 1]!, P[c * 3 + 2]! - P[a * 3 + 2]!]
    if (dot(cross(ab, ac), n) >= 0) this.idx.push(a, b, c)
    else this.idx.push(a, c, b)
  }

  /** a flat quad a b c d facing n */
  quad(a: V3, b: V3, c: V3, d: V3, n: V3, col: THREE.Color, col2: THREE.Color = col) {
    const i = this.vert(a, n, col)
    const j = this.vert(b, n, col)
    const k = this.vert(c, n, col2)
    const l = this.vert(d, n, col2)
    this.tri(i, j, k, n)
    this.tri(i, k, l, n)
  }

  /** a flat quad facing outward from `inside` (its normal from its own corners) */
  facet(a: V3, b: V3, c: V3, d: V3, col: THREE.Color, out?: V3) {
    let n = norm(cross(sub(b, a), sub(d, a)))
    if (len(n) < 0.5) n = norm(cross(sub(c, b), sub(a, b)))
    if (out && dot(n, out) < 0) n = mul(n, -1)
    this.quad(a, b, c, d, n, col)
  }

  /** a flat convex polygon facing n */
  poly(pts: V3[], n: V3, col: THREE.Color) {
    const i0 = this.pos.length / 3
    for (const p of pts) this.vert(p, n, col)
    for (let k = 1; k < pts.length - 1; k++) this.tri(i0, i0 + k, i0 + k + 1, n)
  }

  /**
   * A cut card: `outline` (with `holes`) in the frame's plane, thick from z0 to z1 along n. The face (at z1) faces +n,
   * the back (at z0) −n, the cut edge runs round the outline and every hole.
   */
  card(outline: P2[], holes: P2[][], f: Frame, z0: number, z1: number, face: THREE.Color, opts: CardOpts = {}) {
    const prev = this.pattern
    if (opts.pattern !== undefined) this.pattern = opts.pattern
    const ol = area2(outline) < 0 ? [...outline].reverse() : outline
    const hs = holes.filter((h) => h.length >= 3 && Math.abs(area2(h)) > 1e-6).map((h) => (area2(h) > 0 ? [...h].reverse() : h))
    const at = (p: P2, z: number): V3 => [
      f.o[0] + p[0] * f.u[0] + p[1] * f.v[0] + z * f.n[0],
      f.o[1] + p[0] * f.u[1] + p[1] * f.v[1] + z * f.n[1],
      f.o[2] + p[0] * f.u[2] + p[1] * f.v[2] + z * f.n[2],
    ]
    const tris = ol.length === 4 && !hs.length
      ? [[0, 1, 2], [0, 2, 3]]
      : THREE.ShapeUtils.triangulateShape(ol.map((p) => new THREE.Vector2(p[0], p[1])), hs.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1]))))
    const all = [...ol, ...hs.flat()]
    const f0 = this.pos.length / 3
    for (const p of all) this.vert(at(p, z1), f.n, face)
    for (const [a, b, c] of tris) this.tri(f0 + a!, f0 + b!, f0 + c!, f.n)
    if (opts.back !== false) {
      const back = opts.back ?? shade(face, -0.2)
      const nb = mul(f.n, -1)
      const b0 = this.pos.length / 3
      for (const p of all) this.vert(at(p, z0), nb, back)
      for (const [a, b, c] of tris) this.tri(b0 + a!, b0 + b!, b0 + c!, nb)
    }
    if (opts.edge !== false && z1 - z0 > 1e-4) {
      const edge = opts.edge ?? edgeOf(face)
      const lo = shade(edge, -0.12)
      for (const loop of [ol, ...hs]) {
        const N = loop.length
        for (let i = 0; i < N; i++) {
          const p = loop[i]!
          const q = loop[(i + 1) % N]!
          const n = norm(add(mul(f.u, q[1] - p[1]), mul(f.v, -(q[0] - p[0]))))
          this.quad(at(p, z1), at(q, z1), at(q, z0), at(p, z0), n, edge, lo)
        }
      }
    }
    this.pattern = prev
  }

  /** a thin single-sheet strip from a to b, w wide across `side` (made square to it) */
  strip(a: V3, b: V3, side: V3, w: number, c: THREE.Color) {
    const f = frameAlong(a, b, side)
    const s = mul(f.v, w / 2)
    this.quad(sub(a, s), sub(b, s), add(b, s), add(a, s), f.n, c)
  }

  /** a box-section bar from a to b: w across `side`, d the other way (4 faces and the end caps) */
  bar(a: V3, b: V3, side: V3, w: number, d: number, c: THREE.Color, caps = true) {
    const f = frameAlong(a, b, side)
    const corner = (i: number, j: number) => add(mul(f.v, (i * w) / 2), mul(f.n, (j * d) / 2))
    const cs = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
    for (let k = 0; k < 4; k++) {
      const p = cs[k]!
      const q = cs[(k + 1) % 4]!
      const out = norm(add(p, q))
      this.quad(add(a, p), add(a, q), add(b, q), add(b, p), out, shade(c, k === 2 ? 0.08 : k === 0 ? -0.12 : 0))
    }
    if (caps) {
      this.poly(cs.map((p) => add(a, p)), mul(f.u, -1), c)
      this.poly(cs.map((p) => add(b, p)), f.u, c)
    }
  }

  /** an axis-aligned (then yawed) box on its base centre: 5 faces (no bottom) with its colour per face */
  box(at: V3, size: V3, yaw: number, c: THREE.Color, top: THREE.Color = shade(c, 0.1), bottom = false) {
    const [sx, sy, sz] = size
    const cy = Math.cos(yaw)
    const sw = Math.sin(yaw)
    const P = (x: number, y: number, z: number): V3 => [at[0] + x * cy + z * sw, at[1] + y, at[2] - x * sw + z * cy]
    const N = (x: number, z: number): V3 => [x * cy + z * sw, 0, -x * sw + z * cy]
    const hx = sx / 2
    const hz = sz / 2
    this.quad(P(-hx, 0, hz), P(hx, 0, hz), P(hx, sy, hz), P(-hx, sy, hz), N(0, 1), c)
    this.quad(P(hx, 0, -hz), P(-hx, 0, -hz), P(-hx, sy, -hz), P(hx, sy, -hz), N(0, -1), shade(c, -0.1))
    this.quad(P(hx, 0, hz), P(hx, 0, -hz), P(hx, sy, -hz), P(hx, sy, hz), N(1, 0), shade(c, -0.04))
    this.quad(P(-hx, 0, -hz), P(-hx, 0, hz), P(-hx, sy, hz), P(-hx, sy, -hz), N(-1, 0), shade(c, -0.08))
    this.quad(P(-hx, sy, hz), P(hx, sy, hz), P(hx, sy, -hz), P(-hx, sy, -hz), UP, top)
    if (bottom) this.quad(P(-hx, 0, -hz), P(hx, 0, -hz), P(hx, 0, hz), P(-hx, 0, hz), [0, -1, 0], shade(c, -0.3))
  }

  /**
   * A faceted body of revolution (folded paper, one flat facet per side and row): profile [radius, y] from `at`,
   * coloured per row. Caps the bottom, and the top with `topCap` (a dark inside for an open vessel).
   */
  lathe(at: V3, profile: [number, number][], sides: number, yaw: number, color: (row: number, y: number) => THREE.Color, topCap?: THREE.Color | false, bottomCap = true) {
    const ring = (r: number, y: number): V3[] =>
      Array.from({ length: sides }, (_, k) => {
        const a = yaw + (k / sides) * Math.PI * 2
        return [at[0] + r * Math.cos(a), at[1] + y, at[2] - r * Math.sin(a)] as V3
      })
    const axis: V3 = [at[0], 0, at[2]]
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1]!
      const [r1, y1] = profile[i]!
      if (r0 < 1e-3 && r1 < 1e-3) continue
      const A = ring(r0, y0)
      const B = ring(r1, y1)
      const c = color(i - 1, (y0 + y1) / 2)
      for (let k = 0; k < sides; k++) {
        const a = A[k]!
        const b = A[(k + 1) % sides]!
        const cc = B[(k + 1) % sides]!
        const d = B[k]!
        const mid = mul(add(add(a, b), add(cc, d)), 0.25)
        // outward in the profile's plane: (dy, −dr) — radial on a wall, down under a ledge, up on a roof
        const radial = norm([mid[0] - axis[0], 0, mid[2] - axis[2]])
        const out = add(mul(radial, y1 - y0), mul(UP, -(r1 - r0)))
        if (r1 < 1e-3) {
          const n = norm(cross(sub(b, a), sub(d, a)))
          const i0 = this.vert(a, dot(n, out) < 0 ? mul(n, -1) : n, c)
          this.vert(b, dot(n, out) < 0 ? mul(n, -1) : n, c)
          this.vert(d, dot(n, out) < 0 ? mul(n, -1) : n, c)
          this.tri(i0, i0 + 1, i0 + 2, dot(n, out) < 0 ? mul(n, -1) : n)
        } else if (r0 < 1e-3) {
          const n = norm(cross(sub(cc, a), sub(d, a)))
          const nn = dot(n, out) < 0 ? mul(n, -1) : n
          const i0 = this.vert(a, nn, c)
          this.vert(cc, nn, c)
          this.vert(d, nn, c)
          this.tri(i0, i0 + 1, i0 + 2, nn)
        } else this.facet(a, b, cc, d, c, out)
      }
    }
    const [rb, yb] = profile[0]!
    if (rb > 1e-3 && bottomCap) this.poly(ring(rb, yb), [0, -1, 0], shade(color(0, yb), -0.3))
    const [rt, yt] = profile[profile.length - 1]!
    if (rt > 1e-3 && topCap !== false) this.poly(ring(rt, yt), UP, topCap ?? shade(color(profile.length - 2, yt), 0.1))
  }

  /** a proud collar round a vertical axis: its outer wall from y0 to y1 at radius r, and its top and bottom ledges down to r0 */
  collar(at: V3, r0: number, r: number, y0: number, y1: number, sides: number, yaw: number, c: THREE.Color) {
    this.lathe(at, [[r0, y0], [r, y0], [r, y1], [r0, y1]], sides, yaw, (row) => (row === 1 ? c : row === 2 ? edgeOf(c, 0.2) : shade(c, -0.25)), false, false)
  }

  /**
   * A polygon tube along a polyline, mitred at the corners (a paper tube folded from one strip): `sides` flat facets,
   * the cross-section carried along without twisting; `closed` makes a ring. Open ends get a dark cap.
   */
  tube(points: V3[], r: number, sides: number, color: (seg: number) => THREE.Color, closed = false, cap?: THREE.Color) {
    const pts = closed ? points : points.filter((p, i) => i === 0 || len(sub(p, points[i - 1]!)) > 1e-4)
    const n = pts.length
    if (n < 2) return
    const segs = closed ? n : n - 1
    const dir = (i: number) => norm(sub(pts[(i + 1) % n]!, pts[i]!))
    // a start frame square to the first segment
    const d0 = closed ? dir(n - 1) : dir(0)
    let e1 = norm(cross(d0, Math.abs(d0[1]) < 0.9 ? UP : [1, 0, 0]))
    const rings: V3[][] = []
    for (let i = 0; i <= segs; i++) {
      const p = pts[i % n]!
      const dIn = i === 0 ? (closed ? dir(n - 1) : dir(0)) : dir(i - 1)
      const dOut = i === segs ? (closed ? dir(0) : dIn) : dir(i % n)
      // carry the frame round the bend (rotate e1 from dIn to dOut)
      if (i > 0) {
        const prevD = dir(i - 1)
        const e = sub(e1, mul(prevD, dot(e1, prevD)))
        e1 = norm(e)
      }
      const e2 = cross(dIn, e1)
      const m = norm(add(dIn, dOut))
      const ring: V3[] = []
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2
        const o = add(mul(e1, r * Math.cos(a)), mul(e2, r * Math.sin(a)))
        // project along dIn onto the mitre plane through p
        const t = dot(o, m) / (dot(dIn, m) || 1)
        ring.push(sub(add(p, o), mul(dIn, t)))
      }
      rings.push(ring)
      // turn the frame into the next segment
      if (i < segs) {
        const nd = dir(i % n)
        const ax = cross(dIn, nd)
        const s = len(ax)
        if (s > 1e-6) {
          const ang = Math.atan2(s, dot(dIn, nd))
          e1 = rotate(e1, norm(ax), ang)
        }
      }
    }
    for (let i = 0; i < segs; i++) {
      const A = rings[i]!
      const B = rings[i + 1]!
      const c = color(i)
      const ctr = mul(add(pts[i]!, pts[(i + 1) % n]!), 0.5)
      for (let k = 0; k < sides; k++) {
        const a = A[k]!
        const b = A[(k + 1) % sides]!
        const cc = B[(k + 1) % sides]!
        const d = B[k]!
        const mid = mul(add(add(a, b), add(cc, d)), 0.25)
        this.facet(a, b, cc, d, c, sub(mid, ctr))
      }
    }
    if (!closed && cap) {
      this.poly(rings[0]!, mul(dir(0), -1), cap)
      this.poly(rings[segs]!, dir(n - 2), cap)
    }
  }

  get triangles() {
    return this.idx.length / 3
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('pat', new THREE.Float32BufferAttribute(this.pat, 1))
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.glows, 1))
    g.setAttribute(FX_PART, new THREE.Float32BufferAttribute(this.parts, 1))
    g.setAttribute(FX_ROLE, new THREE.Float32BufferAttribute(this.roles, 1))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

/** v turned about the unit axis k by ang (Rodrigues) */
export function rotate(v: V3, k: V3, ang: number): V3 {
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)))
}

/** a polygon clipped to the horizontal band y0 ≤ y ≤ y1 (points are [x, y]) */
export function clipBand(poly: P2[], y0: number, y1: number): P2[] {
  const clip = (pts: P2[], keep: (p: P2) => boolean, cut: (a: P2, b: P2) => P2) => {
    const out: P2[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!
      const b = pts[(i + 1) % pts.length]!
      if (keep(a)) out.push(a)
      if (keep(a) !== keep(b)) out.push(cut(a, b))
    }
    return out
  }
  const at = (y: number) => (a: P2, b: P2): P2 => [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y]
  return clip(clip(poly, (p) => p[1] >= y0, at(y0)), (p) => p[1] <= y1, at(y1))
}
