// PROTOTYPE — Horno 3, variant C (cartonería): the sculpting. The big forms (the furnace vessel, its pipes, the museum
// pavilion, a stove) are pieces of papier-mâché: SDF parts blended into one field, pushed lumpy by hand (low noise in
// the field), meshed with surface nets and simplified. Every piece says how it's painted (./paint.ts): its tint and
// pattern, and a map from a point to its painting coordinates (round it, or across it, and along it). Where pieces of
// different `line`s meet, the seam is inked.
// The parts here that paper/sdf.ts lacks are building shapes: a torus (a ring girder, a bustle pipe), a rounded box
// (a hoist house) and a hipped hall (a convex polygon with walls and a hipped roof, e.g. a museum pavilion).
import * as THREE from 'three'
import { type Part, type V3, fieldOf, smin, surfaceNets, tube } from '../../../../paper/sdf'
import { simplifyMesh } from '../../../../paper/simplify'
import { lumpy } from './noise'
import type { Paint } from './sheet'

/** painting coordinates at a point: angle round (rad) or across (m), along (m) */
export type PaintMap = (x: number, y: number, z: number) => [number, number]

export interface Piece {
  part: Part
  paint: Paint
  line: number
  map: PaintMap
  /** R > 0: round, of that nominal radius (so a pattern's period fits round it); 0: flat */
  R: number
  /** the zig pattern's band: centre along, half-height */
  band?: [number, number]
}

const noInfo: Part['info'] = (_x, _y, _z, out) => {
  out.t = 0
  out.a = 0
  out.r = 0
}

/** round a vertical axis through (cx, cz): the angle, and the height */
export const aroundY =
  (cx: number, cz: number): PaintMap =>
  (x, y, z) => [Math.atan2(z - cz, x - cx), y]

/** round a straight axis a→b: the angle, and the distance along it */
export function aroundAxis(a: V3, b: V3): PaintMap {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  const L = d.length()
  d.normalize()
  const e1 = new THREE.Vector3().crossVectors(d, Math.abs(d.y) < 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize()
  const e2 = new THREE.Vector3().crossVectors(d, e1)
  const r = new THREE.Vector3()
  return (x, y, z) => {
    r.set(x - a[0], y - a[1], z - a[2])
    const t = Math.min(L + 2, Math.max(-2, r.dot(d)))
    return [Math.atan2(r.dot(e2), r.dot(e1)), t]
  }
}

/** round a polyline: the angle round its nearest segment, and the distance along the whole */
export function aroundPath(pts: V3[]): PaintMap {
  const maps = pts.slice(1).map((b, i) => aroundAxis(pts[i]!, b))
  const segs = pts.slice(1).map((b, i) => ({ a: pts[i]!, b }))
  const cum: number[] = [0]
  segs.forEach(({ a, b }) => cum.push(cum[cum.length - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])))
  return (x, y, z) => {
    let best = Infinity
    let k = 0
    segs.forEach(({ a, b }, i) => {
      const bx = b[0] - a[0]
      const by = b[1] - a[1]
      const bz = b[2] - a[2]
      const t = Math.min(1, Math.max(0, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz)))
      const d = (x - a[0] - bx * t) ** 2 + (y - a[1] - by * t) ** 2 + (z - a[2] - bz * t) ** 2
      if (d < best) {
        best = d
        k = i
      }
    })
    const [ang, along] = maps[k]!(x, y, z)
    return [ang, cum[k]! + along]
  }
}

// ── building parts ───────────────────────────────────────────────────────────────────────────────────────────────

/** a horizontal ring: centre c, ring radius R, tube radius r */
export function torus(name: string, c: V3, R: number, r: number, k: number): Part {
  return {
    name,
    k,
    bc: c,
    br: R + r,
    dist(x, y, z) {
      const q = Math.hypot(x - c[0], z - c[2]) - R
      return Math.hypot(q, y - c[1]) - r
    },
    info: noInfo,
  }
}

/** a box of half-sizes h, edges rounded by rr, turned by yaw round y */
export function roundBox(name: string, c: V3, h: V3, rr: number, yaw: number, k: number): Part {
  const ca = Math.cos(yaw)
  const sa = Math.sin(yaw)
  return {
    name,
    k,
    bc: c,
    br: Math.hypot(...h),
    dist(x, y, z) {
      const dx = x - c[0]
      const dz = z - c[2]
      const lx = Math.abs(ca * dx - sa * dz) - h[0] + rr
      const ly = Math.abs(y - c[1]) - h[1] + rr
      const lz = Math.abs(sa * dx + ca * dz) - h[2] + rr
      return Math.hypot(Math.max(lx, 0), Math.max(ly, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, ly, lz), 0) - rr
    },
    info: noInfo,
  }
}

const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)

/**
 * A hall: a convex polygon (x, z; counter-clockwise by angle) with walls up to `eave`, a hipped roof pitched `pitch`
 * rad up from every edge, cut flat at `top`; the edges rounded over about `round` m, like a pressed paper form.
 */
export function hall(name: string, poly: [number, number][], eave: number, pitch: number, top: number, round: number, k: number): Part {
  const n = poly.length
  const cs = Math.cos(pitch)
  const sn = Math.sin(pitch)
  const edges = poly.map(([x0, z0], i) => {
    const [x1, z1] = poly[(i + 1) % n]!
    const d = Math.hypot(x1 - x0, z1 - z0)
    return { x0, z0, nx: (z1 - z0) / d, nz: -(x1 - x0) / d }
  })
  const cx = poly.reduce((s, p) => s + p[0], 0) / n
  const cz = poly.reduce((s, p) => s + p[1], 0) / n
  const br = Math.max(...poly.map(([x, z]) => Math.hypot(x - cx, z - cz)), top) + 1
  return {
    name,
    k,
    bc: [cx, top / 2, cz],
    br: Math.hypot(br, top / 2),
    dist(x, y, z) {
      let d = Math.max(-y - 1, y - top)
      for (const e of edges) {
        const w = (x - e.x0) * e.nx + (z - e.z0) * e.nz
        d = smax(d, w, round)
        d = smax(d, w * sn + (y - eave) * cs, round)
      }
      return d
    },
    info: noInfo,
  }
}

/** a round piece along a polyline (a tube part), painted round it */
export function pipe(name: string, pts: V3[], radii: number[], k: number, paint: Paint, line: number, band?: [number, number]): Piece {
  return { part: tube(name, pts, radii, k), paint, line, map: aroundPath(pts), R: radii.reduce((a, b) => a + b, 0) / radii.length, band }
}

// ── meshing and the paint's attributes ───────────────────────────────────────────────────────────────────────────

/** the paint's attributes on a mesh of `own` pieces (`others`: pieces of other meshes it meets, for the ink seams) */
export function paintAttributes(geo: THREE.BufferGeometry, own: Piece[], others: Piece[] = []) {
  const pos = geo.attributes.position!.array as Float32Array
  const n = pos.length / 3
  const tint = new Float32Array(n * 4)
  const pp = new Float32Array(n * 4)
  const pq = new Float32Array(n * 4)
  const all = [...own, ...others]
  const d = new Float64Array(all.length)
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3]!
    const y = pos[v * 3 + 1]!
    const z = pos[v * 3 + 2]!
    let best = 0
    for (let i = 0; i < all.length; i++) {
      const p = all[i]!.part
      const lb = Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br
      d[i] = lb > 2 ? lb : p.dist(x, y, z)
      if (i < own.length && d[i]! < d[best]!) best = i
    }
    const me = all[best]!
    let s = 2
    for (let i = 0; i < all.length; i++) if (all[i]!.line !== me.line) s = Math.min(s, d[i]! - d[best]!)
    const [u, along] = me.map(x, y, z)
    tint.set([...me.paint.tint, me.paint.rnd ?? 0], v * 4)
    if (me.R > 0) pp.set([Math.cos(u), Math.sin(u), along, me.paint.pat], v * 4)
    else pp.set([u, 0, along, me.paint.pat], v * 4)
    pq.set([Math.max(0, s), me.band?.[0] ?? 0, me.band?.[1] ?? 0, me.R], v * 4)
  }
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 4))
  geo.setAttribute('pp', new THREE.BufferAttribute(pp, 4))
  geo.setAttribute('pq', new THREE.BufferAttribute(pq, 4))
  return geo
}

export interface SculptOpts {
  /** surface nets cell, m */
  h: number
  /** lumps: amplitude (m), frequency (1/m) */
  lump: number
  freq: number
  seed: number
  /** simplification error, m */
  error: number
  /** the bounds (default: the pieces' bounding spheres, padded, cut just under the ground) */
  min?: V3
  max?: V3
}

/** the pieces' bounds, padded; the bottom cut just under the ground */
export function bounds(pieces: Piece[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const { part } of pieces)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, part.bc[i]! - part.br - pad)
      max[i] = Math.max(max[i]!, part.bc[i]! + part.br + pad)
    }
  min[1] = Math.max(min[1], -0.3)
  return { min, max }
}

/** pieces → one lumpy papier-mâché mesh, painted, simplified */
export function sculpt(own: Piece[], others: Piece[], o: SculptOpts): THREE.BufferGeometry {
  const b = o.min && o.max ? { min: o.min, max: o.max } : bounds(own, o.lump * 3 + o.h * 2)
  const f = lumpy(fieldOf(own.map((p) => p.part)), o.lump, o.freq, o.seed)
  const fine = paintAttributes(surfaceNets(f, b.min, b.max, o.h), own, others)
  return simplifyMesh(fine, { error: o.error, weights: { normal: 1.5, pq: 3, tint: 2 } })
}
