// PROTOTYPE — Horno 3 · D (Cartón): the cardboard kit. A builder that collects flat-shaded pieces into one geometry, the
// cardboard material that paints them per pixel, and the basic cuts:
//   slab   a polygon of board (with holes) extruded to its thickness: the liner faces, and on every cut edge the
//          corrugation (liner, fluted medium, liner), one band per laminated layer
//   tube   a rolled, spiral-wound cardboard tube along a path (pipes, columns)
//   lathe  kraft paper wrapped (and crumpled) round a turned armature (the furnace, the dust catcher)
//   tape   brown packing tape: ribbons along a line, bands round a beam or a lathe
// Each vertex carries `cb` = (u, v, kind, seed): the material paints the kind (liner, cut edge, tape, kraft, tube,
// plain; +10 when painted) from u, v. Real scale (metres), ground at y = 0.
import * as THREE from 'three'

export type P2 = [number, number]
export type V3 = [number, number, number]

export const KIND = { liner: 0, edge: 1, tape: 2, kraft: 3, tube: 4, plain: 5 } as const
export type Kind = keyof typeof KIND

/** one board's thickness (m): the model is built of a single corrugated board, laminated where it's thicker */
export const BOARD = 0.55
/** the flutes' pitch over the board's thickness */
const PITCH = 1.35

export interface Look {
  /** sRGB hex or a colour (linear) */
  color: string | THREE.Color
  /** painted over (brush streaks, dry-brush patches, the corrugation still showing through) */
  paint?: boolean
  seed?: number
}

export function rng(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

/** a colour, lightened or darkened a touch (each piece of recycled board is its own shade) */
export function tone(hex: string, r: () => number, spread = 0.08) {
  const c = new THREE.Color(hex)
  return c.multiplyScalar(1 + (r() - 0.5) * 2 * spread)
}

const vec = (a: V3 | THREE.Vector3) => (a instanceof THREE.Vector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]))
export const UP = new THREE.Vector3(0, 1, 0)

/** a plane to cut a slab in: x, y span the polygon, the slab is extruded along z = x × y from o */
export interface Frame {
  o: THREE.Vector3
  x: THREE.Vector3
  y: THREE.Vector3
  z: THREE.Vector3
}
export function frame(o: V3 | THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3): Frame {
  const X = x.clone().normalize()
  const Z = new THREE.Vector3().crossVectors(X, y).normalize()
  const Y = new THREE.Vector3().crossVectors(Z, X)
  return { o: vec(o), x: X, y: Y, z: Z }
}

export function area(p: P2[]) {
  let a = 0
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i]!
    const [x1, y1] = p[(i + 1) % p.length]!
    a += x0 * y1 - x1 * y0
  }
  return a / 2
}

/** a polygon grown outward by d (mitred corners); d < 0 shrinks it */
export function offsetPoly(p: P2[], d: number): P2[] {
  const s = area(p) > 0 ? 1 : -1
  const n = p.length
  const nrm = (a: P2, b: P2): P2 => {
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    return [(s * dy) / l, (-s * dx) / l]
  }
  return p.map((q, i) => {
    const n1 = nrm(p[(i + n - 1) % n]!, q)
    const n2 = nrm(q, p[(i + 1) % n]!)
    const k = d / (1 + n1[0] * n2[0] + n1[1] * n2[1])
    return [q[0] + (n1[0] + n2[0]) * k, q[1] + (n1[1] + n2[1]) * k]
  })
}

/** a regular polygon (x, z) round a centre; `phase` turns it */
export function ngon(cx: number, cz: number, r: number, n: number, phase = 0): P2[] {
  return Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * Math.PI * 2
    return [cx + Math.cos(a) * r, cz + Math.sin(a) * r] as P2
  })
}
export const square = (cx: number, cz: number, hx: number, hz = hx): P2[] => [
  [cx - hx, cz - hz],
  [cx + hx, cz - hz],
  [cx + hx, cz + hz],
  [cx - hx, cz + hz],
]

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()

export class Card {
  pos: number[] = []
  nrm: number[] = []
  col: number[] = []
  cb: number[] = []
  idx: number[] = []

  vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, kind: number, seed: number, c: THREE.Color) {
    this.pos.push(p.x, p.y, p.z)
    this.nrm.push(n.x, n.y, n.z)
    this.col.push(c.r, c.g, c.b)
    this.cb.push(u, v, kind, seed)
    return this.pos.length / 3 - 1
  }

  /** a triangle of three vertices already pushed, turned to face n */
  tri(i: number, j: number, k: number, n: THREE.Vector3) {
    const P = this.pos
    _a.set(P[j * 3]! - P[i * 3]!, P[j * 3 + 1]! - P[i * 3 + 1]!, P[j * 3 + 2]! - P[i * 3 + 2]!)
    _b.set(P[k * 3]! - P[i * 3]!, P[k * 3 + 1]! - P[i * 3 + 1]!, P[k * 3 + 2]! - P[i * 3 + 2]!)
    if (_a.cross(_b).dot(n) >= 0) this.idx.push(i, j, k)
    else this.idx.push(i, k, j)
  }

  /** a flat quad facing n */
  quad(p: THREE.Vector3[], n: THREE.Vector3, uv: P2[], kind: number, seed: number, c: THREE.Color) {
    const i = p.map((q, k) => this.vert(q, n, uv[k]![0], uv[k]![1], kind, seed, c))
    this.tri(i[0]!, i[1]!, i[2]!, n)
    this.tri(i[0]!, i[2]!, i[3]!, n)
  }

  get triangles() {
    return this.idx.length / 3
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('cb', new THREE.Float32BufferAttribute(this.cb, 4))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    g.computeBoundingBox()
    return g
  }
}

const code = (kind: Kind, paint?: boolean) => KIND[kind] + (paint ? 10 : 0)
const colorOf = (c: string | THREE.Color) => (typeof c === 'string' ? new THREE.Color(c) : c)
let seedN = 1
const nextSeed = () => (seedN = (seedN * 7919 + 13) % 997) / 997

export interface SlabOpts extends Look {
  /** faces drawn: top (+z), bottom, sides; default all */
  top?: boolean
  bottom?: boolean
  sides?: boolean
  /** the faces' kind (liner by default; kraft for a paper-covered board) */
  face?: Kind
}

/**
 * A board cut to `poly` (with `holes`) in frame f, extruded from f.o along f.z by t. Its cut edges show the
 * corrugation, one band per board laminated (t / BOARD).
 */
export function slab(c: Card, poly: P2[], holes: P2[][], f: Frame, t: number, o: SlabOpts) {
  const color = colorOf(o.color)
  const seed = o.seed ?? nextSeed()
  const layers = Math.max(1, Math.round(t / BOARD))
  const pitch = (t / layers) * PITCH
  const contour = area(poly) > 0 ? poly : [...poly].reverse()
  const hs = holes.map((h) => (area(h) < 0 ? h : [...h].reverse()))
  const W = (x: number, y: number, z: number) => f.o.clone().addScaledVector(f.x, x).addScaledVector(f.y, y).addScaledVector(f.z, z)
  if (o.top !== false || o.bottom !== false) {
    const all = [contour, ...hs].flat()
    const tris = THREE.ShapeUtils.triangulateShape(
      contour.map(([x, y]) => new THREE.Vector2(x, y)),
      hs.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y))),
    )
    const fk = code(o.face ?? 'liner', o.paint)
    for (const [z, n, on] of [
      [t, f.z, o.top !== false],
      [0, f.z.clone().negate(), o.bottom !== false],
    ] as const) {
      if (!on) continue
      const base = all.map(([x, y]) => c.vert(W(x, y, z), n, x / pitch, y, fk, seed, color))
      for (const t3 of tris) c.tri(base[t3[0]!]!, base[t3[1]!]!, base[t3[2]!]!, n)
    }
  }
  if (o.sides === false) return
  const ek = code('edge', o.paint)
  for (const ring of [contour, ...hs]) {
    let s = 0
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % ring.length]!
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const l = Math.hypot(dx, dy)
      if (l < 1e-5) continue
      const n = f.x.clone().multiplyScalar(dy / l).addScaledVector(f.y, -dx / l)
      c.quad(
        [W(a[0], a[1], 0), W(b[0], b[1], 0), W(b[0], b[1], t), W(a[0], a[1], t)],
        n,
        [
          [s / pitch, 0],
          [(s + l) / pitch, 0],
          [(s + l) / pitch, layers],
          [s / pitch, layers],
        ],
        ek,
        seed,
        color,
      )
      s += l
    }
  }
}

/** a horizontal board: poly in (x, z), from y0 up by t */
export function hslab(c: Card, poly: P2[], y0: number, t: number, o: SlabOpts, holes: P2[][] = []) {
  const f = frame([0, y0, 0], new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1))
  slab(
    c,
    poly.map(([x, z]) => [x, -z]),
    holes.map((h) => h.map(([x, z]) => [x, -z] as P2)),
    f,
    t,
    o,
  )
}

/**
 * A panel in the plane through a → b and `up`: poly in (along a→b, along up), centred on its thickness. With no poly,
 * the rectangle from a to b, `h` tall (from a, or centred on the line when `centre`).
 */
export function panel(c: Card, a: V3 | THREE.Vector3, b: V3 | THREE.Vector3, up: THREE.Vector3, h: number, t: number, o: SlabOpts & { holes?: P2[][]; poly?: P2[]; centre?: boolean }) {
  const A = vec(a)
  const B = vec(b)
  const L = A.distanceTo(B)
  const f = frame(A, B.clone().sub(A), up)
  f.o.addScaledVector(f.z, -t / 2)
  const y0 = o.centre ? -h / 2 : 0
  const poly = o.poly ?? [
    [0, y0],
    [L, y0],
    [L, y0 + h],
    [0, y0 + h],
  ]
  slab(c, poly, o.holes ?? [], f, t, o)
  return f
}

/** a laminated board beam from a to b: w wide (across, in the plane of `up`), t thick */
export function beam(c: Card, a: V3 | THREE.Vector3, b: V3 | THREE.Vector3, w: number, t: number, o: SlabOpts & { up?: THREE.Vector3 }) {
  const A = vec(a)
  const B = vec(b)
  const d = B.clone().sub(A).normalize()
  let up = o.up ?? UP
  if (Math.abs(d.dot(up)) > 0.98) up = new THREE.Vector3(1, 0, 0)
  return panel(c, A, B, up, w, t, { ...o, centre: true })
}

/** an axis-aligned box of board: centre, size (x, y, z); the y size is laminated board */
export function box(c: Card, cx: number, y0: number, cz: number, sx: number, sy: number, sz: number, o: SlabOpts) {
  hslab(c, [[cx - sx / 2, cz - sz / 2], [cx + sx / 2, cz - sz / 2], [cx + sx / 2, cz + sz / 2], [cx - sx / 2, cz + sz / 2]], y0, sy, o)
}

// ── tubes ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** a smooth path through points: a Catmull-Rom curve sampled every `step` metres (straight runs stay straight) */
export function smoothPath(pts: (V3 | THREE.Vector3)[], step = 1.5, tension = 0.5): THREE.Vector3[] {
  const curve = new THREE.CatmullRomCurve3(pts.map(vec), false, 'centripetal', tension)
  const n = Math.max(2, Math.ceil(curve.getLength() / step))
  return curve.getSpacedPoints(n)
}

export interface TubeOpts extends Look {
  sides?: number
  /** open ends: the tube's wall and its dark hollow */
  caps?: boolean
  kind?: Kind
}

/** a rolled cardboard tube of radius r along path (parallel-transported rings, smooth shading) */
export function tube(c: Card, path: THREE.Vector3[], r: number | ((i: number) => number), o: TubeOpts) {
  const sides = o.sides ?? 12
  const color = colorOf(o.color)
  const seed = o.seed ?? nextSeed()
  const kind = code(o.kind ?? 'tube', o.paint)
  const R = typeof r === 'number' ? () => r : r
  const n = path.length
  const T = path.map((p, i) => path[Math.min(n - 1, i + 1)]!.clone().sub(path[Math.max(0, i - 1)]!).normalize())
  let N = new THREE.Vector3().crossVectors(T[0]!, Math.abs(T[0]!.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize()
  const rings: number[][] = []
  let s = 0
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      s += path[i]!.distanceTo(path[i - 1]!)
      const q = new THREE.Quaternion().setFromUnitVectors(T[i - 1]!, T[i]!)
      N = N.applyQuaternion(q).normalize()
    }
    const B = new THREE.Vector3().crossVectors(T[i]!, N)
    const ri = R(i)
    const ring: number[] = []
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2
      const nn = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a))
      ring.push(c.vert(path[i]!.clone().addScaledVector(nn, ri), nn, (j / sides) * Math.PI * 2 * ri, s, kind, seed, color))
    }
    rings.push(ring)
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = rings[i]![j]!
      const b = rings[i]![j + 1]!
      const d = rings[i + 1]![j]!
      const e = rings[i + 1]![j + 1]!
      const out = new THREE.Vector3(c.nrm[a * 3]!, c.nrm[a * 3 + 1]!, c.nrm[a * 3 + 2]!)
      c.tri(a, b, e, out)
      c.tri(a, e, d, out)
    }
  if (o.caps) {
    for (const [i, dir] of [
      [0, -1],
      [n - 1, 1],
    ] as const) {
      const r0 = R(i)
      tubeEnd(c, path[i]!, T[i]!.clone().multiplyScalar(dir), r0, sides, color, seed)
    }
  }
}

/** the open end of a tube: its wall (a ring of board) and the dark hollow a little inside */
export function tubeEnd(c: Card, p: THREE.Vector3, out: THREE.Vector3, r: number, sides: number, color: THREE.Color, seed: number) {
  const N = new THREE.Vector3().crossVectors(out, Math.abs(out.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize()
  const B = new THREE.Vector3().crossVectors(out, N)
  const at = (rr: number, a: number, d: number) => p.clone().addScaledVector(N, Math.cos(a) * rr).addScaledVector(B, Math.sin(a) * rr).addScaledVector(out, d)
  const wall = color.clone().multiplyScalar(1.12)
  const dark = color.clone().multiplyScalar(0.22)
  const ri = r * 0.84
  for (let j = 0; j < sides; j++) {
    const a0 = (j / sides) * Math.PI * 2
    const a1 = ((j + 1) / sides) * Math.PI * 2
    c.quad([at(r, a0, 0), at(r, a1, 0), at(ri, a1, 0), at(ri, a0, 0)], out, [[0, 0], [1, 0], [1, 1], [0, 1]], KIND.plain, seed, wall)
    const k = [c.vert(at(ri, a0, -r * 0.5), out, 0, 0, KIND.plain, seed, dark), c.vert(at(ri, a1, -r * 0.5), out, 0, 0, KIND.plain, seed, dark), c.vert(at(0, 0, -r * 0.5), out, 0, 0, KIND.plain, seed, dark)]
    c.tri(k[0]!, k[1]!, k[2]!, out)
    // the hollow's inside wall
    const inn = at(1, (a0 + a1) / 2, 0).sub(p).normalize().negate()
    c.quad([at(ri, a0, 0), at(ri, a1, 0), at(ri, a1, -r * 0.5), at(ri, a0, -r * 0.5)], inn, [[0, 0], [1, 0], [1, 1], [0, 1]], KIND.plain, seed, dark.clone().multiplyScalar(2))
  }
}

// ── lathe ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface LatheOpts extends Look {
  sides?: number
  /** crumple: how far each wrapped vertex is pushed about (m) */
  jitter?: number
  kind?: Kind
  /** the angle the first side starts at */
  phase?: number
  /** subdivide the profile so rings are at most this far apart (m) */
  ring?: number
}

/**
 * Kraft paper wrapped round a turned armature: profile (r, y) from the bottom up, round centre (x, z). Flat facets,
 * each vertex nudged (the paper creases), so it reads crumpled and hand-wrapped.
 */
export function lathe(c: Card, cx: number, cz: number, profile: P2[], o: LatheOpts) {
  const sides = o.sides ?? 20
  const color = colorOf(o.color)
  const seed = o.seed ?? nextSeed()
  const kind = code(o.kind ?? 'kraft', o.paint)
  // rings no more than `o.ring` apart, so the crumple runs up it too
  if (o.ring) {
    const fine: P2[] = [profile[0]!]
    for (let i = 1; i < profile.length; i++) {
      const [r0, y0] = profile[i - 1]!
      const [r1, y1] = profile[i]!
      const n = Math.max(1, Math.ceil(Math.hypot(r1 - r0, y1 - y0) / o.ring))
      for (let k = 1; k <= n; k++) fine.push([r0 + ((r1 - r0) * k) / n, y0 + ((y1 - y0) * k) / n])
    }
    profile = fine
  }
  const jit = o.jitter ?? 0
  const ph = o.phase ?? 0
  const h = (i: number, j: number, k: number) => {
    const v = Math.sin(i * 127.1 + (j % sides) * 311.7 + k * 74.7 + seed * 1000) * 43758.5453
    return v - Math.floor(v) - 0.5
  }
  const P = (i: number, j: number) => {
    const [r, y] = profile[i]!
    const a = ph + (j / sides) * Math.PI * 2
    const rr = r > 0.01 ? r + h(i, j, 1) * jit : 0
    const yy = i > 0 && i < profile.length - 1 ? y + h(i, j, 2) * jit * 0.6 : y
    const aa = a + (r > 0.01 ? (h(i, j, 3) * jit * 0.5) / r : 0)
    return { p: new THREE.Vector3(cx + Math.cos(aa) * rr, yy, cz + Math.sin(aa) * rr), u: (j / sides) * Math.PI * 2 * Math.max(r, 1) }
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i]!
    const [r1, y1] = profile[i + 1]!
    const dr = r1 - r0
    const dy = y1 - y0
    for (let j = 0; j < sides; j++) {
      const a = ph + ((j + 0.5) / sides) * Math.PI * 2
      const radial = new THREE.Vector3(Math.cos(a), 0, Math.sin(a))
      const want = radial.multiplyScalar(dy).addScaledVector(UP, -dr).normalize()
      const q = [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)]
      const vv = [y0, y0, y1, y1]
      for (const tri of [
        [0, 1, 2],
        [0, 2, 3],
      ]) {
        const ps = tri.map((k) => q[k]!.p)
        if (ps[0]!.distanceTo(ps[1]!) < 1e-4 || ps[1]!.distanceTo(ps[2]!) < 1e-4 || ps[0]!.distanceTo(ps[2]!) < 1e-4) continue
        const n = new THREE.Vector3().subVectors(ps[1]!, ps[0]!).cross(new THREE.Vector3().subVectors(ps[2]!, ps[0]!)).normalize()
        if (n.dot(want) < 0) n.negate()
        const ids = tri.map((k) => c.vert(q[k]!.p, n, q[k]!.u, vv[k]!, kind, seed, color))
        c.tri(ids[0]!, ids[1]!, ids[2]!, n)
      }
    }
  }
}

// ── tape ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export const TAPE = '#b77a3c'

/**
 * Packing tape along a line of points lying on a surface whose outward normal at each point is `normals[i]`: a ribbon
 * `w` wide, lifted a hair off the surface.
 */
export function tape(c: Card, pts: THREE.Vector3[], normals: THREE.Vector3[], w: number, o: Partial<Look> = {}) {
  const color = colorOf(o.color ?? TAPE)
  const seed = o.seed ?? nextSeed()
  let s = 0
  const row: [number, number][] = []
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) s += pts[i]!.distanceTo(pts[i - 1]!)
    const t = pts[Math.min(pts.length - 1, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize()
    const n = normals[i]!.clone().normalize()
    const side = new THREE.Vector3().crossVectors(t, n).normalize()
    const p = pts[i]!.clone().addScaledVector(n, 0.04)
    row.push([c.vert(p.clone().addScaledVector(side, -w / 2), n, s, 0, KIND.tape, seed, color), c.vert(p.clone().addScaledVector(side, w / 2), n, s, 1, KIND.tape, seed, color)])
  }
  for (let i = 0; i < row.length - 1; i++) {
    const n = normals[i]!
    c.tri(row[i]![0], row[i]![1], row[i + 1]![1], n)
    c.tri(row[i]![0], row[i + 1]![1], row[i + 1]![0], n)
  }
}

/** a band of tape wrapped round a frame's box section (a beam: the frame from `beam`, at length s, w across, t thick) */
export function tapeBand(c: Card, f: Frame, s: number, w: number, t: number, width: number, o: Partial<Look> = {}) {
  const e = 0.03
  const corners: [number, number][] = [
    [-w / 2 - e, -e],
    [w / 2 + e, -e],
    [w / 2 + e, t + e],
    [-w / 2 - e, t + e],
    [-w / 2 - e, -e],
  ]
  const pts = corners.map(([y, z]) => f.o.clone().addScaledVector(f.x, s).addScaledVector(f.y, y).addScaledVector(f.z, z))
  // each side its own ribbon (hard corners)
  for (let i = 0; i < 4; i++) {
    const a = pts[i]!
    const b = pts[i + 1]!
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const centre = f.o.clone().addScaledVector(f.x, s).addScaledVector(f.z, t / 2)
    const d = b.clone().sub(a).normalize()
    const n = mid.clone().sub(centre)
    n.addScaledVector(d, -n.dot(d)).normalize()
    tape(c, [a.clone().addScaledVector(n, -0.04), b.clone().addScaledVector(n, -0.04)], [n, n], width, o)
  }
}

/** a ring of tape round a lathe at height y and radius r */
export function tapeRing(c: Card, cx: number, cz: number, y: number, r: number, width: number, o: Partial<Look> = {}, sides = 24) {
  const pts: THREE.Vector3[] = []
  const ns: THREE.Vector3[] = []
  for (let j = 0; j <= sides; j++) {
    const a = (j / sides) * Math.PI * 2
    ns.push(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)))
    pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r))
  }
  tape(c, pts, ns, width, o)
}

// ── the material ──────────────────────────────────────────────────────────────────────────────────────────────────

const NOISE = /* glsl */ `
  varying vec4 vCb;
  float cbH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float cbN(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(cbH(i), cbH(i + vec2(1.0, 0.0)), f.x), mix(cbH(i + vec2(0.0, 1.0)), cbH(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // cells: (distance to the nearest point, distance to the cell's edge (straight, like a fold), the cell's own hash)
  vec3 cbVor(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    float id = 0.0;
    for (int y = -1; y <= 1; y++)
      for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        vec2 r = g + vec2(cbH(i + g), cbH(i + g + 17.3)) - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; id = cbH(i + g + 3.1); }
        else if (d < d2) d2 = d;
      }
    return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), id);
  }
`

const PAINT = /* glsl */ `
  float cbRough = 0.93;
  {
    float k = floor(vCb.z + 0.5);
    float painted = step(9.5, k);
    k -= painted * 10.0;
    vec2 uv = vCb.xy;
    float sd = vCb.w * 37.0;
    float lum = 1.0;
    if (k < 0.5) {
      // liner: the flutes telegraph through as soft ridges; blotchy recycled fibre
      float fw = fwidth(uv.x);
      lum = 1.0 + 0.05 * sin(6.2832 * uv.x) * (1.0 - smoothstep(0.1, 0.45, fw));
      lum *= 0.93 + 0.13 * cbN(vec2(uv.x * 0.7, uv.y * 0.3) + sd);
      lum *= 0.97 + 0.06 * cbN(uv * vec2(5.0, 2.0) + sd * 3.0);
    } else if (k < 1.5) {
      // a cut edge: liner, the fluted medium, liner; the hollows between dark
      float u = uv.x;
      float v = fract(uv.y);
      float fwu = fwidth(u);
      float fwv = fwidth(uv.y);
      float wave = 0.5 + 0.32 * sin(6.2832 * u);
      float sl = 0.32 * 6.2832 * cos(6.2832 * u) / ${PITCH.toFixed(2)};
      float d = abs(v - wave) / sqrt(1.0 + sl * sl);
      float aa = fwv * 1.2 + 1e-4;
      float med = 1.0 - smoothstep(0.055 - aa, 0.055 + aa, d);
      float ld = min(v, 1.0 - v);
      float lin = 1.0 - smoothstep(0.09 - aa, 0.09 + aa, ld);
      float deep = min(d, ld - 0.09);
      float hol = 0.6 - 0.32 * smoothstep(0.0, 0.16, deep);
      float l = mix(hol, 1.06, max(med, lin));
      // glue line between laminated boards
      l *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.02 + aa, ld));
      float far = smoothstep(0.22, 0.6, max(fwu, fwv * 3.0));
      lum = mix(l, 0.74, far);
      lum *= 0.94 + 0.12 * cbN(vec2(u * 0.5, sd));
    } else if (k < 2.5) {
      // packing tape: glossy, streaked along its length, darker at the edges, crinkled here and there
      float v = uv.y;
      lum = 1.0 + 0.05 * sin(v * 60.0 + cbN(vec2(uv.x * 0.6, v * 3.0) + sd) * 5.0);
      lum *= mix(0.8, 1.0, smoothstep(0.0, 0.08, min(v, 1.0 - v)));
      float wr = cbN(vec2(uv.x * 1.4, sd));
      lum *= 0.88 + 0.22 * wr;
      cbRough = 0.34;
    } else if (k < 3.5) {
      // kraft paper, crumpled round its armature: ridged creases, a mottled tone
      // crumpled: flat facets, each catching the light its own way, split by straight folds
      vec2 p = uv * vec2(0.36, 0.3) + sd;
      vec3 big = cbVor(p);
      vec3 small = cbVor(p * 2.3 + 5.0);
      float aa = fwidth(p.x) + fwidth(p.y) + 1e-4;
      float fade = 1.0 - smoothstep(0.25, 0.8, aa);
      float fold = (1.0 - smoothstep(0.0, 0.04 + aa, big.y)) * 0.22 + (1.0 - smoothstep(0.0, 0.03 + aa * 2.3, small.y)) * 0.08;
      float facet = 0.84 + 0.2 * big.z + 0.07 * small.z;
      lum = mix(0.95, facet * (1.0 - fold), fade);
      lum *= 0.9 + 0.16 * cbN(uv * vec2(0.12, 0.08) + sd * 2.0);
      cbRough = 0.86;
    } else if (k < 4.5) {
      // a spiral-wound tube: the plies' seams wind round it
      float s = (uv.y + uv.x * 0.6) / 1.7;
      float f = fract(s);
      float aa = fwidth(s) * 1.5 + 1e-4;
      float seam = 1.0 - smoothstep(0.025, 0.025 + aa, min(f, 1.0 - f));
      lum = (mod(floor(s), 2.0) < 1.0 ? 1.0 : 0.94) * (1.0 - 0.3 * seam * (1.0 - smoothstep(0.08, 0.4, aa)));
      lum *= 0.95 + 0.1 * cbN(uv * vec2(1.2, 0.4) + sd);
    } else {
      lum = 0.94 + 0.12 * cbN(uv * 3.0 + sd);
    }
    if (painted > 0.5) {
      // poster paint over the board: brush streaks, the board's texture still there, thin patches showing brown
      float br = cbN(vec2(uv.x * 0.25, uv.y * 5.0) + sd * 1.7);
      float keep = (k > 0.5 && k < 1.5) ? 0.8 : 0.5;
      lum = mix(1.0, lum, keep) * (0.9 + 0.16 * br);
      float dry = smoothstep(0.74, 0.95, cbN(vec2(uv.x * 1.6, uv.y * 7.0) + sd * 4.3) * (0.55 + 0.6 * cbN(uv * 0.35 + sd)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.17, 0.08), dry * 0.3);
      cbRough = 0.66;
    }
    diffuseColor.rgb *= lum;
  }
`

/** the cardboard material: board, tape, kraft, tubes and poster paint, painted per pixel from `cb` */
export function cardMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 cb;\nvarying vec4 vCb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCb = cb;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = cbRough;')
  }
  m.customProgramCacheKey = () => 'horno3-d-carton'
  return m
}

/** clear acetate for the glazing: a faint blue sheen */
export function acetateMaterial() {
  return new THREE.MeshStandardMaterial({ color: '#bcd6e0', roughness: 0.15, metalness: 0, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
}
