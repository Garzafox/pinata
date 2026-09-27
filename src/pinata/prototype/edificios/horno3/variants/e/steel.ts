// PROTOTYPE — Horno 3, variant E (papel picado): industrial steelwork as punched paper. Every openwork piece is a flat
// sheet mapped onto one band of the papel picado atlas (./paper.ts), repeated along its length in whole panels:
//   sheet     one punched sheet from a to b, h tall toward `up`
//   truss     a box truss: two Warren-truss sides, X-braced top and bottom, card angle-chords at the corners
//   railing   railing sheets along a polyline; apron: flower flags hanging from a deck's edge
//   platform  a deck round a vessel (chamfered square), its railing, its apron and knee braces
//   stair     a folded-card flight between two points with railings on both sides
//   festoon   a string of papel picado flags sagging between two points
// The solid pieces go into `card` (grained card), the punched ones into `cut` (the atlas). Reusable for any landmark.
import type * as THREE from 'three'
import { type Band, type Atlas } from './paper'
import { type Geo, type V2, type V3, Y, add, basis, beam, cross, dist, lerp, mul, norm, pipe, ringDeck, shade, sub } from './geo'

export interface Sheets {
  cut: Geo
  card: Geo
  atlas: Atlas
}

/** one punched sheet: the parallelogram a, b, b + up·h, a + up·h; `tiles` repeats (default: whole panels by aspect) */
export function sheet(g: Geo, band: Band, a: V3, b: V3, up: V3, h: number, col: THREE.Color, tiles?: number) {
  const n = tiles ?? Math.max(1, Math.round(dist(a, b) / (h * band.aspect)))
  g.quad(a, b, add(b, up, h), add(a, up, h), [[0, band.v0], [n, band.v0], [n, band.v1], [0, band.v1]], col)
}

/** a four-cornered punched sheet stretched over any quad (one repeat): bottom a b, top d c */
export function sheetQuad(g: Geo, band: Band, a: V3, b: V3, c: V3, d: V3, col: THREE.Color, tiles = 1) {
  g.quad(a, b, c, d, [[0, band.v0], [tiles, band.v0], [tiles, band.v1], [0, band.v1]], col)
}

/**
 * A box truss from a to b, w wide and d deep (the depth toward `hint`, usually up): Warren sides, X-braced top and
 * bottom, and four card angle-chords down its corners (they carry the silhouette from far away).
 */
export function truss(s: Sheets, a: V3, b: V3, w: number, d: number, col: THREE.Color, chord: THREE.Color, hint: V3 = Y) {
  const t = norm(sub(b, a))
  const [side, up] = basis(t, hint)
  for (const k of [-1, 1]) {
    const o = add(mul(side, (k * w) / 2), up, -d / 2)
    sheet(s.cut, s.atlas.truss, add(a, o), add(b, o), up, d, col)
    const o2 = add(mul(up, (k * d) / 2), side, -w / 2)
    sheet(s.cut, s.atlas.xbrace, add(a, o2), add(b, o2), side, w, shade(col, -0.08))
  }
  const cw = Math.min(w, d) * 0.1
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const o = add(mul(side, (i * (w - cw)) / 2), up, (j * (d - cw)) / 2)
      beam(s.card, add(a, o), add(b, o), cw, cw, chord, up)
    }
}

/** railing sheets h tall along the polyline (closed: back to the start) */
export function railing(s: Sheets, pts: V3[], h: number, col: THREE.Color, closed = false) {
  const n = closed ? pts.length : pts.length - 1
  for (let i = 0; i < n; i++) sheet(s.cut, s.atlas.rail, pts[i]!, pts[(i + 1) % pts.length]!, Y, h, col)
}

/** papel picado flags hanging h down from the polyline (a deck's edge, a beam) */
export function apron(s: Sheets, pts: V3[], h: number, col: THREE.Color, closed = false) {
  const n = closed ? pts.length : pts.length - 1
  for (let i = 0; i < n; i++) sheet(s.cut, s.atlas.flower, add(pts[i]!, Y, -h), add(pts[(i + 1) % pts.length]!, Y, -h), Y, h, col)
}

/** a square of half-size S with its corners cut off by c, as (x, z) round the centre */
export const chamfered = (S: number, c: number): V2[] => [
  [S - c, -S], [S, -S + c], [S, S - c], [S - c, S], [-S + c, S], [-S, S - c], [-S, -S + c], [-S + c, -S],
]

export interface PlatformSpec {
  /** the vessel's axis (x, z) and the deck's height */
  at: V3
  outline: V2[]
  /** the vessel's radius at the deck (the deck's inner edge) */
  inner: number
  deck: THREE.Color
  rail: THREE.Color
  apron: THREE.Color
  apronH?: number
  railH?: number
}

/** a gallery round a vessel: deck, railing, flag apron under its edge, knee braces from the vessel to its corners */
export function platform(s: Sheets, p: PlatformSpec) {
  const t = 0.35
  ringDeck(s.card, p.at, p.outline, p.inner, t, p.deck)
  const edge = p.outline.map(([x, z]): V3 => [p.at[0] + x, p.at[1], p.at[2] + z])
  railing(s, edge, p.railH ?? 1.1, p.rail, true)
  apron(s, edge.map((e) => add(e, Y, -t * 0.5)), p.apronH ?? 1.0, p.apron, true)
  for (const e of edge) {
    const d = norm([e[0] - p.at[0], 0, e[2] - p.at[2]])
    const foot: V3 = [p.at[0] + d[0] * p.inner, p.at[1] - 3.2, p.at[2] + d[2] * p.inner]
    beam(s.card, foot, add(lerp(foot, e, 1), Y, -t), 0.3, 0.3, shade(p.deck, -0.25))
  }
}

/**
 * A flight of stairs from a (the foot, on the lower deck) to b (the head): one folded card strip of treads and risers,
 * card stringers, and railing sheets up both sides.
 */
export function stair(s: Sheets, a: V3, b: V3, width: number, step: THREE.Color, rail: THREE.Color) {
  const rise = b[1] - a[1]
  const run: V3 = [b[0] - a[0], 0, b[2] - a[2]]
  const hd = norm(run)
  const side = norm(cross(hd, Y))
  const n = Math.max(2, Math.round(rise / 0.24))
  const half = mul(side, width / 2)
  for (let k = 0; k < n; k++) {
    const p0 = add(a, run, k / n)
    const p1 = add(a, run, (k + 1) / n)
    const y0 = a[1] + (rise * k) / n
    const y1 = a[1] + (rise * (k + 1)) / n
    const r0: V3 = [p0[0], y0, p0[2]]
    const r1: V3 = [p0[0], y1, p0[2]]
    const t1: V3 = [p1[0], y1, p1[2]]
    s.card.card(sub(r0, half), add(r0, half), add(r1, half), sub(r1, half), shade(step, -0.18))
    s.card.card(sub(r1, half), add(r1, half), add(t1, half), sub(t1, half), shade(step, (k % 2) * 0.05))
  }
  for (const k of [-1, 1]) {
    const o = mul(half, k * 1.04)
    sheet(s.cut, s.atlas.rail, add(a, o), add(b, o), Y, 1.0, rail)
    beam(s.card, add(add(a, o), Y, -0.15), add(add(b, o), Y, -0.15), 0.12, 0.3, shade(step, -0.3), side)
  }
}

/** a sagging string of papel picado flags from p to q; flags w wide, h tall, coloured in turn, a little twisted */
export function festoon(s: Sheets, p: V3, q: V3, sag: number, cols: THREE.Color[], rand: () => number, w = 0.75, h = 0.58) {
  const L = dist(p, q)
  const at = (t: number): V3 => add(lerp(p, q, t), Y, -4 * sag * t * (1 - t))
  const n = Math.max(2, Math.floor(L / (w + 0.12)))
  const line: V3[] = Array.from({ length: 13 }, (_, k) => at(k / 12))
  pipe(s.card, line, 0.03, 3, cols[0]!.clone().multiplyScalar(0.25), { caps: false })
  const dir = norm(sub(q, p))
  const flat = norm([dir[0], 0, dir[2]])
  const face = norm(cross(flat, Y))
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n
    const c = at(t)
    const tw = (rand() - 0.5) * 0.5
    const down = norm(add(mul(Y, -1), face, Math.sin(tw)))
    const l = add(c, flat, -w / 2)
    const r = add(c, flat, w / 2)
    sheetQuad(s.cut, s.atlas.flower, add(l, down, h), add(r, down, h), r, l, cols[k % cols.length]!)
  }
}
