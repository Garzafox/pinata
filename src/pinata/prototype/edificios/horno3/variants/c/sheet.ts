// PROTOTYPE — Horno 3, variant C (cartonería): the armature. Everything thin on a cartonería figure (rails, struts,
// stairs, a truss) is rolled paper over wire, or a card cut and pasted on. A Sheet collects such pieces into one
// geometry with the painting attributes the shader reads (./paint.ts), so a whole building's worth of struts is one
// draw call. The helpers here are generic steel-structure pieces (tube, member, plate, board, railing, stair, truss),
// in metres, reusable for any landmark.
import * as THREE from 'three'
import type { V3 } from '../../../../paper/sdf'
import { noise3 } from './noise'
import type { Rgb } from './paint'

const TAU = Math.PI * 2
export const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const norm = (a: V3): V3 => scale(a, 1 / (len(a) || 1))
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** a piece's paint: ground colour, pattern, and a random that varies the pattern per piece */
export interface Paint {
  tint: Rgb
  pat: number
  rnd?: number
}

/** painted geometry being gathered: position, normal, tint (rgb, rnd), pp (a, b, v, pat), pq (seam, W, H, R) */
export class Sheet {
  pos: number[] = []
  nrm: number[] = []
  tint: number[] = []
  pp: number[] = []
  pq: number[] = []
  idx: number[] = []
  get count() {
    return this.pos.length / 3
  }
  /** a vertex; for a round piece (R > 0) u is the angle round it, else u is across in metres */
  vert(p: V3, n: V3, paint: Paint, u: number, v: number, seam: number, W: number, H: number, R: number) {
    this.pos.push(p[0], p[1], p[2])
    this.nrm.push(n[0], n[1], n[2])
    this.tint.push(...paint.tint, paint.rnd ?? 0)
    if (R > 0) this.pp.push(Math.cos(u), Math.sin(u), v, paint.pat)
    else this.pp.push(u, 0, v, paint.pat)
    this.pq.push(seam, W, H, R)
    return this.count - 1
  }
  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c)
  }
  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, a, c, d)
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.tint, 4))
    g.setAttribute('pp', new THREE.Float32BufferAttribute(this.pp, 4))
    g.setAttribute('pq', new THREE.Float32BufferAttribute(this.pq, 4))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

/** a frame across direction d: two unit vectors perpendicular to it and each other */
export function across(d: V3): [V3, V3] {
  const a = norm(cross(d, Math.abs(d[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]))
  return [a, cross(d, a)]
}

/** a smooth path through pts (Catmull-Rom), `per` samples per span */
export function smooth(pts: V3[], per: number): V3[] {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal')
  return c.getPoints((pts.length - 1) * per).map((v) => [v.x, v.y, v.z] as V3)
}

export interface TubeOpts {
  sides?: number
  /** ink rings at the ends (default true) */
  inkEnds?: boolean
  /** close the ends with a flat cap (default true) */
  caps?: boolean
  /** hand-rolled lumps, as a share of the radius (default 0.08) */
  lump?: number
  /** a band for the zig pattern: centre along the tube and half-height, m */
  band?: [number, number]
}

/**
 * A rolled-paper tube along a polyline, radius per point (or one). Frames are carried along the path so it doesn't
 * twist; u = the angle round it, v = the distance along it; the ends are inked.
 */
export function tube(s: Sheet, pts: V3[], radius: number | number[], paint: Paint, o: TubeOpts = {}) {
  const sides = o.sides ?? 7
  const lump = o.lump ?? 0.08
  let rs = typeof radius === 'number' ? pts.map(() => radius) : radius
  if (o.inkEnds !== false) {
    // a ring a little way in from each end, so the ink stays a ring at the end instead of spreading down the tube
    const e = 0.35
    const P = [...pts]
    const R = [...rs]
    const l0 = len(sub(P[1]!, P[0]!))
    if (l0 > 3 * e) {
      P.splice(1, 0, lerp(P[0]!, P[1]!, e / l0))
      R.splice(1, 0, R[0]! + ((R[1]! - R[0]!) * e) / l0)
    }
    const m = P.length
    const l1 = len(sub(P[m - 1]!, P[m - 2]!))
    if (l1 > 3 * e) {
      P.splice(m - 1, 0, lerp(P[m - 1]!, P[m - 2]!, e / l1))
      R.splice(m - 1, 0, R[m - 1]! + ((R[m - 2]! - R[m - 1]!) * e) / l1)
    }
    pts = P
    rs = R
  }
  const n = pts.length
  const tangents = pts.map((_, i) => norm(sub(pts[Math.min(n - 1, i + 1)]!, pts[Math.max(0, i - 1)]!)))
  const along: number[] = [0]
  for (let i = 1; i < n; i++) along.push(along[i - 1]! + len(sub(pts[i]!, pts[i - 1]!)))
  const L = along[n - 1]!
  let [a, b] = across(tangents[0]!)
  const rows: number[][] = []
  const Rn = rs.reduce((x, y) => x + y, 0) / n
  const seed = Math.floor((paint.rnd ?? 0.5) * 1000)
  for (let i = 0; i < n; i++) {
    const t = tangents[i]!
    // parallel transport: take a off the new tangent
    a = norm(sub(a, scale(t, dot(a, t))))
    b = cross(t, a)
    const row: number[] = []
    const inkD = o.inkEnds === false ? 1 : Math.min(along[i]!, L - along[i]!)
    for (let j = 0; j <= sides; j++) {
      const th = (j / sides) * TAU
      const nn = add(scale(a, Math.cos(th)), b, Math.sin(th))
      const p0 = pts[i]!
      const r = rs[i]! * (1 + lump * (noise3(p0[0] * 0.7 + Math.cos(th) * 1.3, p0[1] * 0.7 + Math.sin(th) * 1.3, p0[2] * 0.7, seed) - 0.5) * 2)
      row.push(s.vert(add(p0, nn, r), nn, paint, th, along[i]!, inkD, o.band?.[0] ?? 0, o.band?.[1] ?? 0, Rn))
    }
    rows.push(row)
  }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < sides; j++) s.quad(rows[i]![j]!, rows[i]![j + 1]!, rows[i + 1]![j + 1]!, rows[i + 1]![j]!)
  if (o.caps !== false)
    for (const [i, sign] of [[0, -1], [n - 1, 1]] as const) {
      const nn = scale(tangents[i]!, sign)
      const c = s.vert(pts[i]!, nn, paint, 0, along[i]!, 0, 0, 0, 0)
      const ring = rows[i]!.map((k) => s.vert([s.pos[k * 3]!, s.pos[k * 3 + 1]!, s.pos[k * 3 + 2]!], nn, paint, 0, along[i]!, 0, 0, 0, 0))
      for (let j = 0; j < sides; j++) (sign > 0 ? s.tri(c, ring[j]!, ring[j + 1]!) : s.tri(c, ring[j + 1]!, ring[j]!))
    }
}

/** a straight member from a to b (a strut, a rail, a post) */
export function member(s: Sheet, a: V3, b: V3, r: number, paint: Paint, sides = 5) {
  tube(s, [a, b], r, paint, { sides, lump: 0.05 })
}

/** one painted quad p0, p0+du, p0+du+dv, p0+dv, facing du×dv; u across and v up in metres (seam 1, or 0 to ink it) */
export function face(s: Sheet, p0: V3, du: V3, dv: V3, paint: Paint, seam = 1) {
  const W = len(du)
  const H = len(dv)
  const n = norm(cross(du, dv))
  const q = [p0, add(p0, du), add(add(p0, du), dv), add(p0, dv)]
  const uv = [[0, 0], [W, 0], [W, H], [0, H]]
  const k = q.map((x, i) => s.vert(x, n, paint, uv[i]![0]!, uv[i]![1]!, seam, W, H, 0))
  s.quad(k[0]!, k[1]!, k[2]!, k[3]!)
}

/**
 * A flat card: front face (o, o+U, o+U+V, o+V) facing U×V, thickness t behind it; both faces painted with u across
 * and v up in metres (so a banner or sign's border and motif fit its size), the cut edges inked.
 */
export function board(s: Sheet, o: V3, U: V3, V: V3, t: number, paint: Paint) {
  const T = scale(norm(cross(U, V)), t)
  const ob = sub(o, T)
  face(s, o, U, V, paint)
  face(s, add(ob, U), scale(U, -1), V, paint)
  face(s, ob, U, T, paint, 0)
  face(s, sub(add(o, V), T), T, U, paint, 0)
  face(s, ob, T, V, paint, 0)
  face(s, add(ob, U), V, T, paint, 0)
}

/** a block of card: centre c, half-sizes h, turned by yaw round y; each face painted to its own size */
export function block(s: Sheet, c: V3, h: V3, yaw: number, paint: Paint) {
  const ca = Math.cos(yaw)
  const sa = Math.sin(yaw)
  const X: V3 = [ca * h[0] * 2, 0, -sa * h[0] * 2]
  const Y: V3 = [0, h[1] * 2, 0]
  const Z: V3 = [sa * h[2] * 2, 0, ca * h[2] * 2]
  const o = sub(sub(sub(c, scale(X, 0.5)), scale(Y, 0.5)), scale(Z, 0.5))
  face(s, add(o, Z), X, Y, paint)
  face(s, add(o, X), scale(X, -1), Y, paint)
  face(s, add(add(o, X), Z), scale(Z, -1), Y, paint)
  face(s, o, Z, Y, paint)
  face(s, add(o, Y), Z, X, paint)
  face(s, o, X, Z, paint)
}

/**
 * A plate: a polygon (x, z, ccw seen from above) at height y, thickness t, as one pasted card: top and bottom fans
 * from the centroid and a fascia round the rim (the deck pattern greets the top, the fascia gets rivets).
 */
export function plate(s: Sheet, poly: [number, number][], y: number, t: number, paint: Paint) {
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length
  const cz = poly.reduce((a, p) => a + p[1], 0) / poly.length
  const n = poly.length
  for (const [yy, ny] of [[y, 1], [y - t, -1]] as const) {
    const c = s.vert([cx, yy, cz], [0, ny, 0], paint, cx, cz, 1, 0, 0, 0)
    const ring = poly.map(([x, z]) => s.vert([x, yy, z], [0, ny, 0], paint, x, z, 1, 0, 0, 0))
    for (let i = 0; i < n; i++) (ny > 0 ? s.tri(c, ring[(i + 1) % n]!, ring[i]!) : s.tri(c, ring[i]!, ring[(i + 1) % n]!))
  }
  let acc = 0
  for (let i = 0; i < n; i++) {
    const [x0, z0] = poly[i]!
    const [x1, z1] = poly[(i + 1) % n]!
    const d = Math.hypot(x1 - x0, z1 - z0)
    const nn: V3 = [(z1 - z0) / d, 0, -(x1 - x0) / d]
    const k = [
      s.vert([x0, y, z0], nn, paint, acc, t, 1, 0, 0, 0),
      s.vert([x1, y, z1], nn, paint, acc + d, t, 1, 0, 0, 0),
      s.vert([x1, y - t, z1], nn, paint, acc + d, 0, 1, 0, 0, 0),
      s.vert([x0, y - t, z0], nn, paint, acc, 0, 1, 0, 0, 0),
    ]
    s.quad(k[0]!, k[1]!, k[2]!, k[3]!)
    acc += d
  }
}

/** a railing along a path: posts every `gap` m, a top rail and a mid rail */
export function railing(s: Sheet, path: V3[], paint: Paint, o: { height?: number; gap?: number; r?: number; closed?: boolean } = {}) {
  const h = o.height ?? 1.3
  const gap = o.gap ?? 2.2
  const r = o.r ?? 0.1
  const pts = o.closed ? [...path, path[0]!] : path
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!
    const b = pts[i + 1]!
    const L = len(sub(b, a))
    const k = Math.max(1, Math.round(L / gap))
    for (let j = 0; j < k + (i === pts.length - 2 && !o.closed ? 1 : 0); j++) {
      const p = lerp(a, b, j / k)
      member(s, p, add(p, [0, h, 0]), r, paint, 4)
    }
  }
  for (const f of [1, 0.5]) tube(s, pts.map((p) => add(p, [0, h * f, 0])), r * (f === 1 ? 1.2 : 0.8), paint, { sides: 4, lump: 0.02, caps: false })
}

/** a stair flight from a (bottom, centre of the first tread) to b (top), width w: two stringers, chunky treads,
 * a handrail each side */
export function stair(s: Sheet, a: V3, b: V3, w: number, frame: Paint, tread: Paint) {
  const d = sub(b, a)
  const flat = norm([d[0], 0, d[2]])
  const side: V3 = [-flat[2], 0, flat[0]]
  const steps = Math.max(3, Math.round(d[1] / 0.45))
  for (const sgn of [-1, 1]) {
    const o = scale(side, (sgn * w) / 2)
    member(s, add(a, o), add(b, o), 0.13, frame, 4)
    railing(s, [add(a, o), add(b, o)], frame, { height: 1.1, gap: 3, r: 0.08 })
  }
  for (let i = 0; i < steps; i++) {
    const p = lerp(a, b, (i + 0.5) / steps)
    const run = len([d[0], 0, d[2]]) / steps
    plate(
      s,
      [
        [p[0] - side[0] * w * 0.5 - flat[0] * run * 0.45, p[2] - side[2] * w * 0.5 - flat[2] * run * 0.45],
        [p[0] - side[0] * w * 0.5 + flat[0] * run * 0.45, p[2] - side[2] * w * 0.5 + flat[2] * run * 0.45],
        [p[0] + side[0] * w * 0.5 + flat[0] * run * 0.45, p[2] + side[2] * w * 0.5 + flat[2] * run * 0.45],
        [p[0] + side[0] * w * 0.5 - flat[0] * run * 0.45, p[2] + side[2] * w * 0.5 - flat[2] * run * 0.45],
      ] as [number, number][],
      p[1],
      0.12,
      tread,
    )
  }
}

/**
 * A box truss from a to b: `w` wide (across, horizontal) and `dp` deep (the other way), panels of about `panel` m.
 * Four chords, a vertical and a cross strut at each panel point, and zig-zag diagonals on all four faces.
 * Returns the frame: the corner offsets and the panel points, to hang a deck or a stair on.
 */
export function truss(s: Sheet, a: V3, b: V3, w: number, dp: number, panel: number, paint: Paint, o: { chord?: number; web?: number } = {}) {
  const d = norm(sub(b, a))
  const L = len(sub(b, a))
  const side = norm(cross(d, [0, 1, 0]))
  const up = cross(side, d)
  const rc = o.chord ?? 0.4
  const rw = o.web ?? 0.22
  const corners: V3[] = [
    add(scale(side, -w / 2), up, -dp / 2),
    add(scale(side, w / 2), up, -dp / 2),
    add(scale(side, w / 2), up, dp / 2),
    add(scale(side, -w / 2), up, dp / 2),
  ]
  for (const c of corners) tube(s, [add(a, c), add(b, c)], rc, paint, { sides: 6, lump: 0.05 })
  const k = Math.max(1, Math.round(L / panel))
  const at = (i: number, c: V3) => add(add(a, d, (L * i) / k), c)
  for (let i = 0; i <= k; i++)
    for (let f = 0; f < 4; f++) member(s, at(i, corners[f]!), at(i, corners[(f + 1) % 4]!), rw, paint)
  for (let i = 0; i < k; i++)
    for (let f = 0; f < 4; f++) {
      const c0 = corners[f]!
      const c1 = corners[(f + 1) % 4]!
      if ((i + f) % 2) member(s, at(i, c0), at(i + 1, c1), rw * 0.85, paint)
      else member(s, at(i, c1), at(i + 1, c0), rw * 0.85, paint)
    }
  return { d, side, up, L, corners }
}
