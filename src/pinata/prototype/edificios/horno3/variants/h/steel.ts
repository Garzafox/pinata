// PROTOTYPE — variant H's steelwork, all thin cut card: a truss is one card with its triangles cut out (Warren or
// X-braced), a railing a card band with its bays cut out, a stair a card cut to a sawtooth and given the stair's
// width, a column an H of three strips, a sheave a disc with its spokes cut out. Reusable for any landmark's trusses,
// railings and stairs (Nave Lewis's roof trusses, the chimneys' ladders).
import type * as THREE from 'three'
import { type Cards, type P2, type V3, add, cross, flatAt, frameAlong, len, mul, norm, sub } from './cards'
import { type Poly, insetConvex, ngon } from './slices'

export interface TrussOpts {
  /** a panel's length along the truss (m, rounded to fit) */
  panel: number
  /** the chords' (and end posts') width, and the web members' width */
  chord: number
  web: number
  /** the card's thickness */
  thick: number
  /** 'warren': zig-zag diagonals; 'x': X-braced panels with struts between them */
  pattern?: 'warren' | 'x'
}

/** A truss cut from one card, from a to b, `depth` deep toward `up` (made square to a→b). */
export function truss(out: Cards, a: V3, b: V3, up: V3, depth: number, o: TrussOpts, color: THREE.Color) {
  const f = frameAlong(a, b, up)
  const L = len(sub(b, a))
  const D = depth
  const n = Math.max(1, Math.round(L / o.panel))
  const P = L / n
  const c = o.chord
  const w = o.web / 2
  const holes: Poly[] = []
  const push = (poly: Poly, d: number[]) => {
    const h = insetConvex(poly, d)
    if (h) holes.push(h)
  }
  if ((o.pattern ?? 'warren') === 'warren') {
    const T = (i: number): P2 => [(i + 0.5) * P, D]
    const B = (i: number): P2 => [i * P, 0]
    for (let i = 0; i < n; i++) push([B(i), B(i + 1), T(i)], [c, w, w])
    for (let i = 0; i < n - 1; i++) push([T(i), B(i + 1), T(i + 1)], [w, w, c])
    push([B(0), T(0), [0, D]], [w, c, c])
    push([B(n), [L, D], T(n - 1)], [c, c, w])
  } else {
    for (let i = 0; i < n; i++) {
      const s0 = i * P
      const s1 = (i + 1) * P
      const m: P2 = [(s0 + s1) / 2, D / 2]
      const strut = i === 0 ? c : c * 0.7
      const strut1 = i === n - 1 ? c : c * 0.7
      push([[s0, 0], [s1, 0], m], [c, w, w])
      push([[s1, 0], [s1, D], m], [strut1, w, w])
      push([[s1, D], [s0, D], m], [c, w, w])
      push([[s0, D], [s0, 0], m], [strut, w, w])
    }
  }
  out.card([[0, 0], [L, 0], [L, D], [0, D]], holes, f, -o.thick / 2, o.thick / 2, color)
  return f
}

/** A railing card along a→b (points at deck level), `h` tall, its bays cut out between posts. */
export function railing(out: Cards, a: V3, b: V3, color: THREE.Color, h = 1.15, bay = 1.7, thick = 0.07) {
  const f = frameAlong(a, b, [0, 1, 0])
  const L = len(sub(b, a))
  if (L < 0.3) return
  const n = Math.max(1, Math.round(L / bay))
  const post = 0.13
  const holes: Poly[] = []
  for (let i = 0; i < n; i++) {
    const s0 = (i * L) / n + post / 2
    const s1 = ((i + 1) * L) / n - post / 2
    if (s1 - s0 < 0.2) continue
    holes.push([[s0, 0.16], [s1, 0.16], [s1, h * 0.48], [s0, h * 0.48]])
    holes.push([[s0, h * 0.58], [s1, h * 0.58], [s1, h - 0.12], [s0, h - 0.12]])
  }
  out.card([[0, 0], [L, 0], [L, h], [0, h]], holes, f, -thick / 2, thick / 2, color)
}

/** Railings round a polygon's edges at deck height y (skip: which edges to leave open). */
export function railAround(out: Cards, poly: Poly, y: number, color: THREE.Color, inset = 0.12, skip: (i: number) => boolean = () => false) {
  const small = insetConvex(poly, inset) ?? poly
  for (let i = 0; i < small.length; i++) {
    if (skip(i)) continue
    const p = small[i]!
    const q = small[(i + 1) % small.length]!
    railing(out, [p[0], y, p[1]], [q[0], y, q[1]], color)
  }
}

/** A platform: a flat card (its top at y) with holes where things pass through, railed round its edge. */
export function platform(out: Cards, poly: Poly, holes: Poly[], y: number, thick: number, deck: THREE.Color, rail: THREE.Color, skip?: (i: number) => boolean) {
  out.card(poly, holes, flatAt(y - thick), 0, thick, deck, { back: deck.clone().multiplyScalar(0.55) })
  railAround(out, poly, y, rail, 0.12, skip)
}

/**
 * A stair flight from a (its foot, on the lower deck) to b (its head, on the upper deck), `width` wide: a card cut to
 * the steps' sawtooth over a stringer, as thick as the stair is wide; with a handrail on the `side` (+1/−1) edge.
 */
export function stair(out: Cards, a: V3, b: V3, width: number, color: THREE.Color, rail: THREE.Color | null, side = 1, riser = 0.3) {
  const run = Math.hypot(b[0] - a[0], b[2] - a[2])
  const rise = b[1] - a[1]
  const u: V3 = [(b[0] - a[0]) / run, 0, (b[2] - a[2]) / run]
  const f = { o: a, u, v: [0, 1, 0] as V3, n: norm(cross(u, [0, 1, 0])) }
  const steps = Math.max(2, Math.round(rise / riser))
  const g = run / steps
  const h = rise / steps
  const depth = Math.min(0.55, rise * 0.3)
  const prof: P2[] = [[0, 0]]
  for (let k = 0; k < steps; k++) prof.push([k * g, (k + 1) * h], [(k + 1) * g, (k + 1) * h])
  prof.push([run, rise - depth], [(depth * run) / rise, 0])
  out.card(prof, [], f, -width / 2, width / 2, color)
  if (rail) {
    const off = mul(f.n, (side * width) / 2)
    const lift: V3 = [0, 1.0, 0]
    out.strip(add(add(a, off), lift), add(add(b, off), lift), [0, 1, 0], 0.12, 0.06, rail)
    const posts = Math.max(2, Math.round(run / 1.6))
    for (let k = 0; k <= posts; k++) {
      const t = k / posts
      const p: V3 = add([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], off)
      out.strip(add(p, [0, 0.1, 0]), add(p, lift), u, 0.08, 0.06, rail)
    }
  }
}

/** A column (or girder) of three strips, an H: two flanges `size` wide and a web between them, from a to b. */
export function hbeam(out: Cards, a: V3, b: V3, side: V3, size: number, color: THREE.Color, t = 0.1) {
  const f = frameAlong(a, b, side)
  const across = f.n
  const half = size / 2 - t / 2
  out.strip(add(a, mul(across, half)), add(b, mul(across, half)), f.v, size, t, color)
  out.strip(add(a, mul(across, -half)), add(b, mul(across, -half)), f.v, size, t, color)
  out.strip(a, b, across, size - 2 * t, t, color.clone().multiplyScalar(0.7))
}

/** A sheave: a disc of card with its spokes cut out, at c, facing n. */
export function sheave(out: Cards, c: V3, n: V3, r: number, color: THREE.Color, thick = 0.14, spokes = 6) {
  const nn = norm(n)
  const any: V3 = Math.abs(nn[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const u = norm(cross(any, nn))
  const v = cross(nn, u)
  const holes: Poly[] = []
  const hub = r * 0.22
  const rim = r * 0.8
  for (let k = 0; k < spokes; k++) {
    const a0 = (k / spokes) * Math.PI * 2 + 0.12
    const a1 = ((k + 1) / spokes) * Math.PI * 2 - 0.12
    const h: Poly = []
    for (let i = 0; i <= 4; i++) {
      const a = a0 + ((a1 - a0) * i) / 4
      h.push([rim * Math.cos(a), rim * Math.sin(a)])
    }
    const am = (a0 + a1) / 2
    h.push([hub * 1.6 * Math.cos(am), hub * 1.6 * Math.sin(am)])
    holes.push(h)
  }
  out.card(ngon(20, r), holes, { o: c, u, v, n: nn }, -thick / 2, thick / 2, color)
}
