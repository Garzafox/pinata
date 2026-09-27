// PROTOTYPE — Horno 3 · D (Cartón): the structural pieces, cut from the cardboard kit (./card.ts). Each is a helper a
// building skill can reuse for any of the park's steel landmarks:
//   lattice      a Warren truss cut from one board (triangular holes, members of equal width)
//   railing      a painted railing panel between two points (flat or sloped): posts, top rail, mid rail, kick board
//   railingRound railings along a polygon's edges, with gaps where stairs arrive
//   platform     a laminated deck (with its railing)
//   flight       a stair flight: stringers, board treads, handrails
//   zigzag       a stair tower of flights and landings climbing through a list of levels
//   louvres      stacked board rings round a polygon (the pavilion's cladding)
import * as THREE from 'three'
import { BOARD, type Card, type Look, type P2, type SlabOpts, UP, type V3, beam, hslab, offsetPoly, panel, tube } from './card'

const vec = (a: V3 | THREE.Vector3) => (a instanceof THREE.Vector3 ? a.clone() : new THREE.Vector3(a[0], a[1], a[2]))

/** a triangle shrunk about its incentre so each side moves in by d (null when too small) */
function inset(t: P2[], d: number): P2[] | null {
  const [a, b, c] = t as [P2, P2, P2]
  const la = Math.hypot(b[0] - c[0], b[1] - c[1])
  const lb = Math.hypot(a[0] - c[0], a[1] - c[1])
  const lc = Math.hypot(a[0] - b[0], a[1] - b[1])
  const per = la + lb + lc
  const ix = (a[0] * la + b[0] * lb + c[0] * lc) / per
  const iy = (a[1] * la + b[1] * lb + c[1] * lc) / per
  const ar = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
  const r = (2 * ar) / per
  const k = (r - d) / r
  if (k < 0.18) return null
  return t.map(([x, y]) => [ix + (x - ix) * k, iy + (y - iy) * k] as P2)
}

/**
 * A Warren truss cut from one board, from a to b, h tall toward `up`: members w wide, `bays` triangles along it, the
 * end posts vertical to the chords.
 */
export function lattice(c: Card, a: V3 | THREE.Vector3, b: V3 | THREE.Vector3, up: THREE.Vector3, h: number, bays: number, w: number, t: number, o: SlabOpts) {
  const L = vec(a).distanceTo(vec(b))
  const x0 = w / 2
  const s = (L - w) / bays
  const yb = w / 2
  const yt = h - w / 2
  const B = (i: number): P2 => [x0 + i * s, yb]
  const T = (i: number): P2 => [Math.min(L - w / 2, Math.max(w / 2, x0 + i * s)), yt]
  const holes: P2[][] = []
  const add = (tri: P2[]) => {
    const q = inset(tri, w / 2)
    if (q) holes.push(q)
  }
  add([B(0), T(0.5), T(0)])
  for (let i = 0; i < bays; i++) {
    add([B(i), B(i + 1), T(i + 0.5)])
    if (i < bays - 1) add([T(i + 0.5), B(i + 1), T(i + 1.5)])
  }
  add([B(bays), T(bays), T(bays - 0.5)])
  return panel(c, a, b, up, h, t, { ...o, holes })
}

export interface RailOpts extends Look {
  h?: number
  /** post spacing (m) */
  post?: number
  t?: number
}

/**
 * A railing panel from a to b (their heights may differ: a stair's handrail), cut from one thin board: vertical posts,
 * a top rail, a mid rail and a kick board.
 */
export function railing(c: Card, a: V3 | THREE.Vector3, b: V3 | THREE.Vector3, o: RailOpts) {
  const A = vec(a)
  const B = vec(b)
  const h = o.h ?? 1.6
  const t = o.t ?? 0.2
  const dx = B.x - A.x
  const dz = B.z - A.z
  const Lh = Math.hypot(dx, dz)
  if (Lh < 0.4) return
  const dy = B.y - A.y
  const x = new THREE.Vector3(dx / Lh, 0, dz / Lh)
  const pw = 0.26
  const rail = 0.26
  const kick = 0.3
  const mid = h * 0.52
  const base = (px: number) => (dy * px) / Lh
  const n = Math.max(1, Math.round(Lh / (o.post ?? 2.6)))
  const holes: P2[][] = []
  for (let i = 0; i < n; i++) {
    const p0 = (i * Lh) / n + (i === 0 ? pw : pw / 2)
    const p1 = ((i + 1) * Lh) / n - (i === n - 1 ? pw : pw / 2)
    if (p1 - p0 < 0.3) continue
    for (const [y0, y1] of [
      [kick, mid - 0.09],
      [mid + 0.09, h - rail],
    ] as const)
      holes.push([
        [p0, base(p0) + y0],
        [p1, base(p1) + y0],
        [p1, base(p1) + y1],
        [p0, base(p0) + y1],
      ])
  }
  const poly: P2[] = [
    [0, 0],
    [Lh, dy],
    [Lh, dy + h],
    [0, h],
  ]
  panel(c, A, A.clone().addScaledVector(x, Lh), UP, h, t, { ...o, poly, holes })
}

/** railings along a polygon (x, z) at height y, set in by `inset`; gaps (x, z, half-width) left open for stairs */
export function railingRound(c: Card, poly: P2[], y: number, o: RailOpts & { inset?: number; gaps?: [number, number, number][] }) {
  const p = offsetPoly(poly, -(o.inset ?? 0.2))
  for (let i = 0; i < p.length; i++) {
    const a = new THREE.Vector3(p[i]![0], y, p[i]![1])
    const b = new THREE.Vector3(p[(i + 1) % p.length]![0], y, p[(i + 1) % p.length]![1])
    const L = a.distanceTo(b)
    const d = b.clone().sub(a).normalize()
    // cut the edge where a gap's centre is near it
    let segs: [number, number][] = [[0, L]]
    for (const [gx, gz, hw] of o.gaps ?? []) {
      const g = new THREE.Vector3(gx, y, gz)
      const s = g.clone().sub(a).dot(d)
      const off = g.clone().sub(a).addScaledVector(d, -s).length()
      if (off > 1.5 || s < -hw || s > L + hw) continue
      segs = segs.flatMap(([s0, s1]) => [
        [s0, Math.min(s1, s - hw)],
        [Math.max(s0, s + hw), s1],
      ]).filter((q) => q[1]! - q[0]! > 0.5) as [number, number][]
    }
    for (const [s0, s1] of segs) railing(c, a.clone().addScaledVector(d, s0), a.clone().addScaledVector(d, s1), o)
  }
}

/** a laminated deck, top at y, with railings round it */
export function platform(c: Card, poly: P2[], y: number, deck: SlabOpts & { t?: number }, rail: (RailOpts & { gaps?: [number, number, number][] }) | null) {
  const t = deck.t ?? BOARD * 2
  hslab(c, poly, y - t, t, deck)
  if (rail) railingRound(c, poly, y, rail)
}

/** a stair flight from a (bottom) to b (top), `w` wide: two board stringers, board treads, handrails both sides */
export function flight(c: Card, a: V3 | THREE.Vector3, b: V3 | THREE.Vector3, w: number, board: SlabOpts, rail: RailOpts) {
  const A = vec(a)
  const B = vec(b)
  const rise = B.y - A.y
  const run = new THREE.Vector3(B.x - A.x, 0, B.z - A.z)
  const L = run.length()
  const d = run.normalize()
  const side = new THREE.Vector3().crossVectors(d, UP).normalize()
  const n = Math.max(2, Math.round(rise / 0.62))
  for (const k of [-1, 1]) {
    const off = side.clone().multiplyScalar((k * w) / 2)
    beam(c, A.clone().add(off).addScaledVector(UP, -0.3), B.clone().add(off).addScaledVector(UP, -0.3), 0.8, 0.22, { ...board, up: UP })
    railing(c, A.clone().add(off).addScaledVector(side, k * 0.05), B.clone().add(off).addScaledVector(side, k * 0.05), { ...rail, post: 3 })
  }
  // treads: each a small board, stepping up
  const tr = L / n
  for (let i = 0; i < n; i++) {
    const p = A.clone().addScaledVector(d, (i + 0.5) * tr).addScaledVector(UP, ((i + 1) * rise) / n - 0.2)
    const q0 = p.clone().addScaledVector(d, -tr * 0.55)
    const q1 = p.clone().addScaledVector(d, tr * 0.55)
    // a board lying flat: panel in the plane of (d, side), extruded up
    beam(c, q0, q1, w - 0.1, 0.2, { ...board, up: side })
  }
}

/**
 * A stair tower beside a structure: from corner `o` (x, z), flights run along `dir` (horizontal) and alternate lanes
 * offset along `lane`, climbing through `levels`: two flights per level, landings at both ends, a board bridge at
 * each level back toward the structure (`bridge` long, against `lane`), tube columns at the corners.
 */
export function zigzag(
  c: Card,
  o: { x: number; z: number; dir: THREE.Vector3; lane: THREE.Vector3; levels: number[]; run: number; w: number; land: number; bridge: number[] },
  board: SlabOpts,
  rail: RailOpts,
  column: Look,
) {
  const { dir, lane, run, w, land } = o
  const P = (along: number, ln: number, y: number) => new THREE.Vector3(o.x, y, o.z).addScaledVector(dir, along).addScaledVector(lane, ln)
  const deck = (a0: number, a1: number, l0: number, l1: number, y: number) => {
    const ps = [P(a0, l0, 0), P(a1, l0, 0), P(a1, l1, 0), P(a0, l1, 0)].map((p) => [p.x, p.z] as P2)
    hslab(c, ps, y - 0.5, 0.5, board)
  }
  const L = o.levels
  for (let i = 0; i < L.length - 1; i++) {
    const y0 = L[i]!
    const y1 = L[i + 1]!
    const ym = (y0 + y1) / 2
    flight(c, P(0, w / 2, y0), P(run, w / 2, ym), w, board, rail)
    deck(run, run + land, 0, 2 * w + 0.3, ym)
    railing(c, P(run + land - 0.1, 0, ym), P(run + land - 0.1, 2 * w + 0.3, ym), rail)
    flight(c, P(run, w * 1.5 + 0.3, ym), P(0, w * 1.5 + 0.3, y1), w, board, rail)
  }
  for (let i = 0; i < L.length; i++) {
    deck(-land, 0, 0, 2 * w + 0.3, L[i]!)
    railing(c, P(-land + 0.1, 2 * w + 0.3, L[i]!), P(-land + 0.1, 0, L[i]!), rail)
    const br = o.bridge[i] ?? 0
    if (br > 0) deck(-land, 0, -br, 0, L[i]!)
  }
  const y0 = 0
  const y1 = L[L.length - 1]!
  for (const [a, l] of [
    [-land, 0],
    [-land, 2 * w + 0.3],
    [run + land, 0],
    [run + land, 2 * w + 0.3],
  ] as const) {
    const p = P(a, l, 0)
    tube(c, [new THREE.Vector3(p.x, y0, p.z), new THREE.Vector3(p.x, y1, p.z)], 0.3, { ...column, sides: 8 })
  }
}

/**
 * The pavilion's cladding: board rings round `poly` (x, z) stacked from y0 to y1, each `depth` proud of the wall and
 * `t` thick, `gap` between them (the dark wall shows through).
 */
export function louvres(c: Card, poly: P2[], y0: number, y1: number, o: SlabOpts & { depth: number; t: number; gap: number; tones?: (i: number) => SlabOpts['color'] }) {
  const outer = offsetPoly(poly, o.depth)
  const n = Math.max(1, Math.floor((y1 - y0 + o.gap) / (o.t + o.gap)))
  const step = (y1 - y0 - o.t) / Math.max(1, n - 1)
  for (let i = 0; i < n; i++) hslab(c, outer, y0 + i * step, o.t, { ...o, color: o.tones ? o.tones(i) : o.color }, [poly])
}
