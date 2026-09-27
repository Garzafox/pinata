// PROTOTYPE — Horno 3, variant E (papel picado): cladding as rows of cut paper strips.
//   louvres   a wall of tilted card strips (each one's foot kicked out) over a dark backing, like a metal louvre skin
//   shingles  a sloped roof facet of overlapping strips, each row's lower edge lifted so the rows cast little shadows
//   mullions  thin card posts standing proud of a wall
import type * as THREE from 'three'
import { type Geo, type V3, add, beam, cross, lerp, mul, norm, shade, sub } from './geo'

/** a louvred wall along the bottom edge a→b (y ignored), from y0 to y1, `out` the outward unit normal */
export function louvres(g: Geo, a: V3, b: V3, y0: number, y1: number, out: V3, cols: THREE.Color[], pitch = 0.42, kick = 0.28) {
  const at = (p: V3, y: number, o: number): V3 => [p[0] + out[0] * o, y, p[2] + out[2] * o]
  const back = shade(cols[0]!, -0.55)
  g.card(at(a, y0, -0.35), at(b, y0, -0.35), at(b, y1, -0.35), at(a, y1, -0.35), back)
  const rows = Math.max(1, Math.round((y1 - y0) / pitch))
  const p = (y1 - y0) / rows
  for (let k = 0; k < rows; k++) {
    const y = y0 + k * p
    const c = cols[k % cols.length]!
    g.card(at(a, y, kick), at(b, y, kick), at(b, y + p * 1.18, 0), at(a, y + p * 1.18, 0), [c, c, shade(c, 0.1), shade(c, 0.1)])
  }
}

/** a roof facet: lower edge l0→l1, upper edge u0→u1, `rows` overlapping strips over a dark backing */
export function shingles(g: Geo, l0: V3, l1: V3, u1: V3, u0: V3, rows: number, cols: THREE.Color[], lift = 0.22) {
  let n = norm(cross(sub(l1, l0), sub(u0, l0)))
  if (n[1] < 0) n = mul(n, -1)
  g.card(l0, l1, u1, u0, shade(cols[0]!, -0.5))
  for (let k = 0; k < rows; k++) {
    const t0 = k / rows
    const t1 = Math.min(1, (k + 1.25) / rows)
    const c = cols[k % cols.length]!
    g.card(
      add(lerp(l0, u0, t0), n, lift),
      add(lerp(l1, u1, t0), n, lift),
      add(lerp(l1, u1, t1), n, 0.02),
      add(lerp(l0, u0, t1), n, 0.02),
      [shade(c, -0.12), shade(c, -0.12), c, c],
    )
  }
}

/** thin posts proud of a wall, at the fractions `at` along a→b, from y0 to y1 */
export function mullions(g: Geo, a: V3, b: V3, y0: number, y1: number, out: V3, at: number[], col: THREE.Color, w = 0.26) {
  for (const t of at) {
    const p = add(lerp(a, b, t), out, 0.36)
    beam(g, [p[0], y0, p[2]], [p[0], y1, p[2]], w, w, col, out)
  }
}

/** a horizontal strip (eave fascia) along a→b at height y, h tall, standing `o` out */
export function fascia(g: Geo, a: V3, b: V3, y: number, h: number, out: V3, col: THREE.Color, o = 0.3) {
  const p = (q: V3, yy: number): V3 => [q[0] + out[0] * o, yy, q[2] + out[2] * o]
  g.card(p(a, y - h), p(b, y - h), p(b, y), p(a, y), col)
  g.card(p(a, y), p(b, y), add(p(b, y), out, -o - 0.4), add(p(a, y), out, -o - 0.4), shade(col, 0.1))
}
