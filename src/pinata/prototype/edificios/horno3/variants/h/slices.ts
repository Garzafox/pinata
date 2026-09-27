// PROTOTYPE — variant H's slicers: how a solid becomes a stack of cut cards.
//   stack()      horizontal contour slices: a section function gives each sheet's outline at its height; sheets sit a
//                pitch apart with a gap, each slid and turned a hair (cut by hand), and a dark spacer set back from the
//                edge fills each gap, so the gaps read as crisp shadow lines, never see-through.
//   pipe()       vertical profile slices of a pipe (or a beam) whose centreline lies in one vertical plane: parallel
//                ribbons across its width, each as wide as the round section is at that slice, over a dark core.
//   torusRings() horizontal slices of a ring pipe (the bustle pipe): stacked annuli.
// And the polygon bits they need: ngon, chamfered rectangles, convex inset, rounded polylines.
import * as THREE from 'three'
import { type Cards, type P2, type V3, add, cross, edgeOf, flatAt, mul, norm } from './cards'

export type Rand = () => number
export type Poly = P2[]

export const ngon = (n: number, r: number, cx = 0, cz = 0, rot = 0): Poly =>
  Array.from({ length: n }, (_, i) => {
    const a = rot + (i / n) * Math.PI * 2
    return [cx + r * Math.cos(a), cz + r * Math.sin(a)] as P2
  })

/** a rectangle x0…x1 × z0…z1 with its corners cut off by c (c 0: a plain rectangle) */
export function chamfered(x0: number, z0: number, x1: number, z1: number, c: number | [number, number, number, number]): Poly {
  const [a, b, d, e] = typeof c === 'number' ? [c, c, c, c] : c
  const p: Poly = []
  const pt = (x: number, z: number) => p.push([x, z])
  // round from the NW corner, clockwise seen from above (x east, z south)
  if (a > 0) (pt(x0, z0 + a), pt(x0 + a, z0))
  else pt(x0, z0)
  if (b > 0) (pt(x1 - b, z0), pt(x1, z0 + b))
  else pt(x1, z0)
  if (d > 0) (pt(x1, z1 - d), pt(x1 - d, z1))
  else pt(x1, z1)
  if (e > 0) (pt(x0 + e, z1), pt(x0, z1 - e))
  else pt(x0, z1)
  return p
}

const signedArea = (p: Poly) => {
  let a = 0
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length]!
    a += p[i]![0] * q[1] - q[0] * p[i]![1]
  }
  return a / 2
}

/** a convex polygon with every edge moved in by d (or d[i] for edge i→i+1); null once it has collapsed */
export function insetConvex(poly: Poly, d: number | number[]): Poly | null {
  const N = poly.length
  const ccw = signedArea(poly) > 0
  const lines: { p: P2; dir: P2 }[] = []
  for (let i = 0; i < N; i++) {
    const a = poly[i]!
    const b = poly[(i + 1) % N]!
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const dir: P2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
    const inward: P2 = ccw ? [-dir[1], dir[0]] : [dir[1], -dir[0]]
    const di = typeof d === 'number' ? d : d[i]!
    lines.push({ p: [a[0] + inward[0] * di, a[1] + inward[1] * di], dir })
  }
  const out: Poly = []
  for (let i = 0; i < N; i++) {
    const l0 = lines[(i + N - 1) % N]!
    const l1 = lines[i]!
    const den = l0.dir[0] * l1.dir[1] - l0.dir[1] * l1.dir[0]
    if (Math.abs(den) < 1e-9) {
      out.push(l1.p)
      continue
    }
    const t = ((l1.p[0] - l0.p[0]) * l1.dir[1] - (l1.p[1] - l0.p[1]) * l1.dir[0]) / den
    out.push([l0.p[0] + l0.dir[0] * t, l0.p[1] + l0.dir[1] * t])
  }
  // collapsed: the inset flipped round, or an edge turned backwards
  if (Math.sign(signedArea(out)) !== Math.sign(signedArea(poly)) || Math.abs(signedArea(out)) < 0.05) return null
  for (let i = 0; i < N; i++) {
    const a = out[i]!
    const b = out[(i + 1) % N]!
    const dir = lines[i]!.dir
    if ((b[0] - a[0]) * dir[0] + (b[1] - a[1]) * dir[1] < -1e-6) return null
  }
  return out
}

/** a polygon scaled about its centroid (to size a spacer inside a sheet) */
export function shrink(poly: Poly, by: number): Poly {
  let cx = 0
  let cz = 0
  for (const p of poly) (cx += p[0], cz += p[1])
  cx /= poly.length
  cz /= poly.length
  let r = 0
  for (const p of poly) r += Math.hypot(p[0] - cx, p[1] - cz)
  r /= poly.length
  const k = Math.max(0.1, 1 - by / (r || 1))
  return poly.map((p) => [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k] as P2)
}

export const movePoly = (p: Poly, dx: number, dz: number, rot = 0, cx = 0, cz = 0): Poly =>
  p.map(([x, z]) => {
    const c = Math.cos(rot)
    const s = Math.sin(rot)
    const X = x - cx
    const Z = z - cz
    return [cx + X * c - Z * s + dx, cz + X * s + Z * c + dz] as P2
  })

/** a polyline through the points with its corners rounded by radius r (seg steps per corner) */
export function rounded(pts: P2[], r: number, seg = 8): P2[] {
  const out: P2[] = [pts[0]!]
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    const c = pts[i + 1]!
    const la = Math.hypot(a[0] - b[0], a[1] - b[1])
    const lc = Math.hypot(c[0] - b[0], c[1] - b[1])
    const da: P2 = [(a[0] - b[0]) / la, (a[1] - b[1]) / la]
    const dc: P2 = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc]
    const ang = Math.acos(Math.max(-1, Math.min(1, da[0] * dc[0] + da[1] * dc[1])))
    // a straight run through this point: nothing to round
    if (ang > Math.PI - 0.02) {
      out.push(b)
      continue
    }
    const t = Math.min(r / Math.tan(ang / 2), la * 0.49, lc * 0.49)
    const p0: P2 = [b[0] + da[0] * t, b[1] + da[1] * t]
    const p1: P2 = [b[0] + dc[0] * t, b[1] + dc[1] * t]
    // a quadratic through the corner is close enough to an arc for card
    for (let k = 0; k <= seg; k++) {
      const u = k / seg
      const w0 = (1 - u) * (1 - u)
      const w1 = 2 * u * (1 - u)
      const w2 = u * u
      out.push([w0 * p0[0] + w1 * b[0] + w2 * p1[0], w0 * p0[1] + w1 * b[1] + w2 * p1[1]])
    }
  }
  out.push(pts[pts.length - 1]!)
  // drop repeated points (a corner's ends can meet its neighbours')
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1]![0], p[1] - out[i - 1]![1]) > 1e-3)
}

/** a straight run split into steps no longer than `step` (so a ribbon's colour can ramp along it) */
export function subdivide(pts: P2[], step: number): P2[] {
  const out: P2[] = [pts[0]!]
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  return out
}

// ── horizontal contour stacks ─────────────────────────────────────────────────────────────────────────────────────

export interface Section {
  poly: Poly
  holes?: Poly[]
  color: THREE.Color
  /** a sheet thicker or thinner than the stack's */
  thick?: number
}

export interface StackSpec {
  y0: number
  y1: number
  pitch: number
  thick: number
  /** the sheet's outline at height y (the sheet's middle), or null for no sheet there */
  section: (y: number, i: number) => Section | null
  /** how far the spacer between two sheets sits back from their edge (m); 0 for no spacers */
  spacer: number
  /** the spacer's colour, darker than the sheets */
  spacerColor?: (y: number) => THREE.Color
  /** how far a sheet may slide off true (m), and turn (rad) */
  slide?: number
  turn?: number
  /** turn about this point (the stack's axis) */
  axis?: P2
}

/** Slices a solid into horizontal sheets y0…y1 and lays them into the cards; returns the sheet tops' heights. */
export function stack(out: Cards, spec: StackSpec, rand: Rand) {
  const count = Math.max(1, Math.round((spec.y1 - spec.y0) / spec.pitch))
  const pitch = (spec.y1 - spec.y0) / count
  const tops: number[] = []
  let prev: Poly | null = null
  const [ax, az] = spec.axis ?? [0, 0]
  for (let k = 0; k < count; k++) {
    const yb = spec.y0 + k * pitch
    const s = spec.section(yb + spec.thick / 2, k)
    if (!s) {
      prev = null
      continue
    }
    const th = s.thick ?? spec.thick
    const sl = spec.slide ?? 0
    const poly = movePoly(s.poly, (rand() - 0.5) * 2 * sl, (rand() - 0.5) * 2 * sl, (rand() - 0.5) * 2 * (spec.turn ?? 0), ax, az)
    out.card(poly, s.holes ?? [], flatAt(yb), 0, th, s.color, { back: s.color.clone().multiplyScalar(0.62) })
    tops.push(yb + th)
    // the spacer under this sheet, down to the one below: only its edge shows, deep in the gap
    if (prev && spec.spacer > 0 && k > 0) {
      const below = spec.y0 + (k - 1) * pitch + spec.thick
      if (yb - below > 0.01) {
        const small = shrink(signedAreaAbs(poly) < signedAreaAbs(prev) ? poly : prev, spec.spacer)
        const c = spec.spacerColor?.(yb) ?? s.color.clone().multiplyScalar(0.3)
        out.card(small, [], flatAt(below), 0, yb - below, c, { faces: false, edge: c })
      }
    }
    prev = poly
  }
  return tops
}

const signedAreaAbs = (p: Poly) => Math.abs(signedArea(p))

// ── vertical profile slices of a pipe ─────────────────────────────────────────────────────────────────────────────

export interface PipeSpec {
  /** the pipe's plane: a centreline point (s, y) sits at o + s·u + (0, y, 0); u is horizontal */
  o: V3
  u: V3
  /** the centreline, (s, y) */
  path: P2[]
  /** the round pipe's radius, or a beam's half-width across the plane (with `square`) */
  r: number
  /** a square section (a beam): every slice as wide as the middle one */
  square?: boolean
  /** a beam's half-thickness across the plane (defaults to r) */
  half?: number
  /** how many slices across, and the gap between them (m) */
  slices: number
  gap: number
  /** the colour at height y for slice j (0…slices−1) */
  color: (y: number, j: number) => THREE.Color
  /** the core's colour (between the slices), or null for none */
  core?: THREE.Color | null
}

/** Offsets a 2D polyline by ±w (w per point) → the left and right rails, (s, y). */
function offsets(path: P2[], w: (i: number) => number): { l: P2[]; r: P2[] } {
  const N = path.length
  const l: P2[] = []
  const r: P2[] = []
  for (let i = 0; i < N; i++) {
    const a = path[Math.max(0, i - 1)]!
    const b = path[Math.min(N - 1, i + 1)]!
    let tx = b[0] - a[0]
    let ty = b[1] - a[1]
    const L = Math.hypot(tx, ty) || 1
    tx /= L
    ty /= L
    // miter: scale by 1/cos of the half-turn so the ribbon keeps its width through bends
    let k = 1
    if (i > 0 && i < N - 1) {
      const p = path[i - 1]!
      const q = path[i]!
      const d0x = q[0] - p[0]
      const d0y = q[1] - p[1]
      const L0 = Math.hypot(d0x, d0y) || 1
      const c = (d0x / L0) * tx + (d0y / L0) * ty
      k = 1 / Math.max(0.6, Math.sqrt((1 + c) / 2))
    }
    const nx = -ty
    const ny = tx
    const ww = w(i) * k
    const p = path[i]!
    l.push([p[0] + nx * ww, p[1] + ny * ww])
    r.push([p[0] - nx * ww, p[1] - ny * ww])
  }
  return { l, r }
}

/** Slices a pipe into parallel vertical ribbons across its width (and a dark core between them). */
export function pipe(out: Cards, spec: PipeSpec) {
  const up: V3 = [0, 1, 0]
  const u = norm(spec.u)
  const n = norm(cross(u, up))
  const half = spec.half ?? spec.r
  const K = spec.slices
  const th = (2 * half - (K - 1) * spec.gap) / K
  const to3 = (p: P2, d: number): V3 => add(add(spec.o, mul(u, p[0])), [n[0] * d, p[1] + n[1] * d, n[2] * d])
  for (let j = 0; j < K; j++) {
    const front = -half + (j + 1) * th + j * spec.gap
    const mid = front - th / 2
    const w = spec.square ? spec.r : spec.r * Math.sqrt(Math.max(0.12, 1 - (mid / half) ** 2))
    const { l, r } = offsets(spec.path, () => w)
    const face = spec.path.map((p) => spec.color(spec.o[1] + p[1], j))
    const edge = face.map((c) => edgeOf(c))
    out.ribbon(l.map((p) => to3(p, front)), r.map((p) => to3(p, front)), n, th, face, edge)
  }
  if (spec.core !== null && K > 1) {
    const c = spec.core ?? spec.color(spec.o[1], 0).clone().multiplyScalar(0.3)
    const w = spec.r * (spec.square ? 0.8 : 0.55)
    const { l, r } = offsets(spec.path, () => w)
    const d = half - th
    const cs = spec.path.map(() => c)
    out.ribbon(l.map((p) => to3(p, d)), r.map((p) => to3(p, d)), n, 2 * d, cs, cs)
  }
}

/** A straight beam from a to b sliced like a pipe: square section, `w` wide in its vertical plane, `t` thick across. */
export function beam(out: Cards, a: V3, b: V3, w: number, t: number, slices: number, gap: number, color: (y: number, j: number) => THREE.Color) {
  const dx = b[0] - a[0]
  const dz = b[2] - a[2]
  const h = Math.hypot(dx, dz)
  const u: V3 = h > 1e-6 ? [dx / h, 0, dz / h] : [1, 0, 0]
  pipe(out, { o: a, u, path: subdivide([[0, 0], [h, b[1] - a[1]]], 6), r: w / 2, half: t / 2, square: true, slices, gap, color })
}

/** Horizontal slices of a ring pipe round the y axis at (cx, cz): major radius R, minor radius a, centred at height yc. */
export function torusRings(out: Cards, cx: number, cz: number, yc: number, R: number, a: number, pitch: number, thick: number, sides: number, color: (y: number) => THREE.Color) {
  const n = Math.max(2, Math.round((2 * a) / pitch))
  for (let k = 0; k < n; k++) {
    const yb = yc - a + (k * 2 * a) / n + ((2 * a) / n - thick) / 2
    const dy = yb + thick / 2 - yc
    const w = Math.sqrt(Math.max(0, a * a - dy * dy))
    if (w < 0.08) continue
    const c = color(yb)
    out.card(ngon(sides, R + w, cx, cz), [ngon(sides, R - w, cx, cz)], flatAt(yb), 0, thick, c)
  }
}
