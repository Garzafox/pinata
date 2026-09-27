// PROTOTYPE — variant H (cartonería): the sculpting. Each tree is a few papier-mâché pieces (a trunk with its limbs,
// a crown of lobes, flowers), each piece an SDF of blended tubes and ellipsoids, pushed lumpy by hand (low noise in the
// field), meshed with surface nets and simplified. Every vertex carries what the paint needs (./carton.ts): its lobe's
// tint, the distance to a seam with a lobe of another line (inked), the nearest axis point, the axis direction, the
// length along the piece and a random per lobe.
import * as THREE from 'three'
import { type Field, type Part, type V3, ellipsoid, fieldOf, surfaceNets, tube } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'

export type Rgb = [number, number, number]
/** '#rrggbb' → sRGB 0…1 */
export const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb

export interface Piece {
  part: Part
  tint: Rgb
  /** pieces on different lines get an ink line where they meet */
  line: number
  /** the polyline the paint's bands go round (a single point: a centre, bands round y) */
  axis: V3[]
  lobe: number
}

export function seg(name: string, pts: V3[], radii: number[], k: number, tint: Rgb, line: number, lobe = 0): Piece {
  return { part: tube(name, pts, radii, k), tint, line, axis: pts, lobe }
}
export function blob(name: string, c: V3, r: V3, k: number, tint: Rgb, line: number, lobe = 0): Piece {
  return { part: ellipsoid(name, c, r, k), tint, line, axis: [c], lobe }
}
/** grooves round a vertical piece: `n` flutes `depth` deep, fading out from y0 to y1 */
export function fluted(p: Piece, n: number, depth: number, y0: number, y1: number): Piece {
  const d0 = p.part.dist
  return {
    ...p,
    part: {
      ...p.part,
      dist(x, y, z) {
        const f = Math.min(1, Math.max(0, (y1 - y) / (y1 - y0)))
        const a = Math.atan2(z, x) + 0.25 * Math.sin(y * 1.7)
        return d0(x, y, z) + depth * f * (0.5 + 0.5 * Math.cos(n * a))
      },
    },
  }
}

// ── noise, for the hand-pressed lumps ────────────────────────────────────────────────────────────────────────────

function hash(i: number, j: number, k: number, s: number) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(s, 2654435761)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export function noise3(x: number, y: number, z: number, s: number) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const k = Math.floor(z)
  let fx = x - i
  let fy = y - j
  let fz = z - k
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  fz = fz * fz * (3 - 2 * fz)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(
    l(l(hash(i, j, k, s), hash(i + 1, j, k, s), fx), l(hash(i, j + 1, k, s), hash(i + 1, j + 1, k, s), fx), fy),
    l(l(hash(i, j, k + 1, s), hash(i + 1, j, k + 1, s), fx), l(hash(i, j + 1, k + 1, s), hash(i + 1, j + 1, k + 1, s), fx), fy),
    fz,
  )
}
/** the field, pressed lumpy: two octaves of value noise, amp (m) at freq (1/m) and a third of it at 2.7× (skipped far
 * from the surface, where only the sign matters) */
export function lumpy(f: Field, amp: number, freq: number, seed: number): Field {
  return (x, y, z) => {
    const d = f(x, y, z)
    if (Math.abs(d) > amp * 4) return d
    return (
      d +
      amp * (noise3(x * freq, y * freq, z * freq, seed) - 0.5) * 2 +
      amp * 0.33 * (noise3(x * freq * 2.7, y * freq * 2.7, z * freq * 2.7, seed + 7) - 0.5) * 2
    )
  }
}

// ── meshing and the paint's attributes ───────────────────────────────────────────────────────────────────────────

function nearestOnPolyline(pts: V3[], x: number, y: number, z: number, out: { c: V3; d: V3; s: number }) {
  if (pts.length === 1) {
    out.c = pts[0]!
    out.d = [0, 1, 0]
    out.s = y - pts[0]![1]
    return
  }
  let best = Infinity
  let acc = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!
    const b = pts[i + 1]!
    const bx = b[0] - a[0]
    const by = b[1] - a[1]
    const bz = b[2] - a[2]
    const l2 = bx * bx + by * by + bz * bz
    const len = Math.sqrt(l2)
    const t = Math.min(1, Math.max(0, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / l2))
    const cx = a[0] + bx * t
    const cy = a[1] + by * t
    const cz = a[2] + bz * t
    const d = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2
    if (d < best) {
      best = d
      out.c = [cx, cy, cz]
      out.d = [bx / len, by / len, bz / len]
      out.s = acc + t * len
    }
    acc += len
  }
}

/** the paint's attributes on a mesh of `own` pieces (`others`: pieces of other meshes it meets, for the ink seams) */
export function paintAttributes(geo: THREE.BufferGeometry, own: Piece[], others: Piece[] = []) {
  const pos = geo.attributes.position!.array as Float32Array
  const n = pos.length / 3
  const tint = new Float32Array(n * 3)
  const seam = new Float32Array(n)
  const ctr = new Float32Array(n * 3)
  const axis = new Float32Array(n * 3)
  const along = new Float32Array(n)
  const lobe = new Float32Array(n)
  const all = [...own, ...others]
  const d = new Float64Array(all.length)
  const near = { c: [0, 0, 0] as V3, d: [0, 1, 0] as V3, s: 0 }
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3]!
    const y = pos[v * 3 + 1]!
    const z = pos[v * 3 + 2]!
    let best = 0
    for (let i = 0; i < all.length; i++) {
      const p = all[i]!.part
      // far parts: a lower bound is enough
      const lb = Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br
      d[i] = lb > 1 ? lb : p.dist(x, y, z)
      if (i < own.length && d[i]! < d[best]!) best = i
    }
    const me = all[best]!
    let s = 0.5
    for (let i = 0; i < all.length; i++) if (all[i]!.line !== me.line) s = Math.min(s, d[i]! - d[best]!)
    seam[v] = Math.max(0, s)
    tint.set(me.tint, v * 3)
    nearestOnPolyline(me.axis, x, y, z, near)
    ctr.set(near.c, v * 3)
    axis.set(near.d, v * 3)
    along[v] = near.s
    lobe[v] = me.lobe
  }
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3))
  geo.setAttribute('seam', new THREE.BufferAttribute(seam, 1))
  geo.setAttribute('ctr', new THREE.BufferAttribute(ctr, 3))
  geo.setAttribute('axis', new THREE.BufferAttribute(axis, 3))
  geo.setAttribute('along', new THREE.BufferAttribute(along, 1))
  geo.setAttribute('lobe', new THREE.BufferAttribute(lobe, 1))
  return geo
}

export interface SculptOpts {
  min: V3
  max: V3
  /** surface nets cell, m */
  h: number
  /** lumps: amplitude (m), frequency (1/m) */
  lump: number
  freq: number
  seed: number
  /** simplification error, m */
  error: number
  /** how much the seams (ink lines) weigh against simplifying (default 6) */
  seamWeight?: number
}

/** pieces → one lumpy papier-mâché mesh, painted attributes on, simplified */
export function sculpt(own: Piece[], others: Piece[], o: SculptOpts) {
  const f = lumpy(fieldOf(own.map((p) => p.part)), o.lump, o.freq, o.seed)
  const fine = paintAttributes(surfaceNets(f, o.min, o.max, o.h), own, others)
  const geometry = simplifyMesh(fine, { error: o.error, weights: { normal: 2, seam: o.seamWeight ?? 6, tint: 2 } })
  return { geometry, fine }
}

export const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position!.count) / 3
