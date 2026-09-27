// PROTOTYPE — Horno 3, variant A: the thin steelwork, built as plain paper strips and rods (flat-shaded prisms) rather
// than meshed, so hundreds of members stay cheap. A Kit collects faces into one geometry (one mesh per paper); the
// helpers below lay out the industrial pieces every landmark reuses: a railing round a deck, a stair flight, a box
// truss between two points, a deck with its railing and brackets.
import * as THREE from 'three'
import type { V3 } from '../../../../paper/sdf'

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(...a)
export const norm = (a: V3): V3 => mul(a, 1 / (len(a) || 1))
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** a frame round the axis a→b: d along it, u as near `up` as it gets, v = d × u */
function frame(a: V3, b: V3, up: V3): { d: V3; u: V3; v: V3 } {
  const d = norm(sub(b, a))
  let u = sub(up, mul(d, dot(up, d)))
  if (len(u) < 1e-4) u = sub([1, 0, 0], mul(d, d[0]))
  u = norm(u)
  return { d, u, v: cross(d, u) }
}

export class Kit {
  pos: number[] = []
  nrm: number[] = []

  /** a flat convex face, turned so its normal agrees with `out` */
  face(vs: V3[], out: V3) {
    let n: V3 = [0, 0, 0]
    for (let i = 0; i < vs.length; i++) {
      const a = vs[i]!
      const b = vs[(i + 1) % vs.length]!
      n = add(n, [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])])
    }
    if (dot(n, out) < 0) {
      vs = [...vs].reverse()
      n = mul(n, -1)
    }
    n = norm(n)
    for (let i = 1; i < vs.length - 1; i++)
      for (const p of [vs[0]!, vs[i]!, vs[i + 1]!]) {
        this.pos.push(...p)
        this.nrm.push(...n)
      }
  }

  /** a prism from ring r0 to ring r1 (same count), capped */
  prism(r0: V3[], r1: V3[], c0: V3, c1: V3, caps = true) {
    const n = r0.length
    const mid = lerp(c0, c1, 0.5)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const q = [r0[i]!, r0[j]!, r1[j]!, r1[i]!]
      const fc = mul(add(add(q[0]!, q[1]!), add(q[2]!, q[3]!)), 0.25)
      this.face(q, sub(fc, mid))
    }
    if (caps) {
      this.face(r0, sub(c0, c1))
      this.face(r1, sub(c1, c0))
    }
  }

  /** a strip of rectangular section from a to b: `w` across (v), `h` deep (u, toward `up`) */
  bar(a: V3, b: V3, w: number, h: number, up: V3 = [0, 1, 0]) {
    const { u, v } = frame(a, b, up)
    const corners = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ].map(([sv, su]) => add(mul(v, (sv! * w) / 2), mul(u, (su! * h) / 2)))
    this.prism(
      corners.map((c) => add(a, c)),
      corners.map((c) => add(b, c)),
      a,
      b,
    )
  }

  /** a round rod (n-sided) from a to b, radius r0 → r1 */
  rod(a: V3, b: V3, r0: number, r1 = r0, sides = 6) {
    const { u, v } = frame(a, b, [0, 1, 0])
    const ring = (c: V3, r: number) =>
      Array.from({ length: sides }, (_, i) => {
        const t = ((i + 0.5) / sides) * Math.PI * 2
        return add(c, add(mul(u, Math.cos(t) * r), mul(v, Math.sin(t) * r)))
      })
    this.prism(ring(a, r0), ring(b, r1), a, b)
  }

  /** a flat slab on a convex plan (x, z) from y0 to y1 */
  slab(plan: [number, number][], y0: number, y1: number) {
    const cx = plan.reduce((s, p) => s + p[0], 0) / plan.length
    const cz = plan.reduce((s, p) => s + p[1], 0) / plan.length
    this.prism(
      plan.map(([x, z]) => [x, y0, z] as V3),
      plan.map(([x, z]) => [x, y1, z] as V3),
      [cx, y0, cz],
      [cx, y1, cz],
    )
  }

  get triangles() {
    return this.pos.length / 9
  }

  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.computeBoundingSphere()
    return g
  }
}

// ── steelwork ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface RailStyle {
  h: number
  post: number
  /** post and rail thickness */
  t: number
}
export const RAIL: RailStyle = { h: 1.15, post: 1.8, t: 0.13 }

/** a railing along a path of floor points (closed: back to the start): posts, a top rail and a knee rail */
export function railing(kit: Kit, pts: V3[], closed: boolean, s: RailStyle = RAIL) {
  const n = closed ? pts.length : pts.length - 1
  for (let i = 0; i < n; i++) {
    const a = pts[i]!
    const b = pts[(i + 1) % pts.length]!
    const L = len(sub(b, a))
    const posts = Math.max(1, Math.round(L / s.post))
    for (let k = 0; k < posts + (closed || i < n - 1 ? 0 : 1); k++) {
      const p = lerp(a, b, k / posts)
      kit.bar(p, add(p, [0, s.h, 0]), s.t, s.t, [1, 0, 0])
    }
    kit.bar(add(a, [0, s.h, 0]), add(b, [0, s.h, 0]), s.t * 1.5, s.t * 1.2)
    kit.bar(add(a, [0, s.h * 0.5, 0]), add(b, [0, s.h * 0.5, 0]), s.t, s.t)
  }
}

/** A stair flight from a (the bottom step's centre, floor level) to b (the top floor's edge), `width` wide: two
 * stringers, a tread per rise and a handrail each side. */
export function stair(kit: Kit, a: V3, b: V3, width: number, rise = 0.24) {
  const run = sub(b, a)
  const flat = norm([run[0], 0, run[2]])
  const side = mul(norm(cross(flat, [0, 1, 0])), width / 2)
  const n = Math.max(2, Math.round((b[1] - a[1]) / rise))
  const tread = len([run[0], 0, run[2]]) / n
  for (let i = 0; i < n; i++) {
    const c = lerp(a, b, i / n)
    const top = add(c, [0, (b[1] - a[1]) / n, 0])
    const mid = add(top, mul(flat, tread * 0.5))
    kit.bar(add(mid, side), sub(mid, side), tread * 0.95, 0.12, [0, 1, 0])
  }
  for (const sd of [side, mul(side, -1)]) {
    const s0 = add(add(a, sd), [0, -0.1, 0])
    const s1 = add(add(b, sd), [0, -0.1, 0])
    kit.bar(s0, s1, 0.14, 0.4, [0, 1, 0])
    railing(kit, [add(a, sd), add(b, sd)], false, { ...RAIL, post: 2.6 })
  }
}

/** A box truss from a to b: four chords, verticals and alternating diagonals on each side, cross ties, cross-section
 * `w` wide by `h` deep (h toward `up`), panels about `panel` long. Returns the chords' ends (bottom-left, bottom-right,
 * top-left, top-right) for hanging things off it. */
export function truss(kit: Kit, a: V3, b: V3, up: V3, w: number, h: number, panel: number, chord = 0.5, web = 0.3) {
  const { u, v } = frame(a, b, up)
  const off = (sv: number, su: number) => add(mul(v, (sv * w) / 2), mul(u, su * h))
  const corners = [off(-1, 0), off(1, 0), off(-1, 1), off(1, 1)]
  for (const c of corners) kit.bar(add(a, c), add(b, c), chord, chord, u)
  const n = Math.max(1, Math.round(len(sub(b, a)) / panel))
  const at = (t: number, c: V3) => add(lerp(a, b, t), c)
  const [bl, br, tl, tr] = corners as [V3, V3, V3, V3]
  for (let i = 0; i <= n; i++) {
    const t = i / n
    // verticals on both sides, cross ties top and bottom
    kit.bar(at(t, bl), at(t, tl), web, web, v)
    kit.bar(at(t, br), at(t, tr), web, web, v)
    kit.bar(at(t, bl), at(t, br), web, web, u)
    kit.bar(at(t, tl), at(t, tr), web, web, u)
    if (i === n) break
    const t1 = (i + 1) / n
    // diagonals, alternating (a Warren/Pratt mix), and a top-plane brace
    const flip = i % 2 === 0
    kit.bar(at(flip ? t : t1, bl), at(flip ? t1 : t, tl), web, web, v)
    kit.bar(at(flip ? t : t1, br), at(flip ? t1 : t, tr), web, web, v)
    kit.bar(at(t, tl), at(t1, tr), web * 0.8, web * 0.8, u)
  }
  return { u, v, corners: corners.map((c) => [add(a, c), add(b, c)] as [V3, V3]) }
}

/** a regular n-gon plan of circumradius R (turned by `turn` rad) */
export const ngon = (n: number, R: number, turn = 0, c: [number, number] = [0, 0]): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const t = turn + (i / n) * Math.PI * 2
    return [c[0] + Math.cos(t) * R, c[1] + Math.sin(t) * R] as [number, number]
  })

/** a deck (a slab `t` thick with its top at y) with an edge girder under its rim; returns the rim as floor points */
export function deck(kit: Kit, plan: [number, number][], y: number, t = 0.45): V3[] {
  kit.slab(plan, y - t, y)
  const rim = plan.map(([x, z]) => [x, y, z] as V3)
  const cx = plan.reduce((s, p) => s + p[0], 0) / plan.length
  const cz = plan.reduce((s, p) => s + p[1], 0) / plan.length
  // the girder sits a hand in from the rim, under the slab
  const inset = (p: V3): V3 => {
    const d = norm([cx - p[0], 0, cz - p[2]])
    return [p[0] + d[0] * 0.3, y - t - 0.35, p[2] + d[2] * 0.3]
  }
  for (let i = 0; i < rim.length; i++) kit.bar(inset(rim[i]!), inset(rim[(i + 1) % rim.length]!), 0.35, 0.7)
  return rim
}
