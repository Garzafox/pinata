// PROTOTYPE — the interiors' drawing helpers: paper pieces laid on a kit Sheet (../../kit/sheet) in a building's own
// frame (../info: u along its long side, v across, y up), so a room's furniture is written in the plan's numbers. Every
// face is wound outward; bottoms are left out where nothing sees them.
import * as THREE from 'three'
import type { Paint } from '../../kit/paint'
import type { V3 } from '../../kit/parts'
import { type Sheet, cross, norm, sub } from '../../kit/sheet'
import type { Frame } from '../info'

/** a frame point (u, y, v) in the landmark's frame */
export const W = (f: Frame, u: number, y: number, v: number): V3 => f.at3(u, y, v)
/** a frame direction (du, dy, dv) in the landmark's frame */
export const D = (f: Frame, du: number, dy: number, dv: number): V3 => [f.u[0] * du + f.v[0] * dv, dy, f.u[1] * du + f.v[1] * dv]

/** a quad (or any flat convex face) from frame points, facing `out` (a frame direction) */
export function quad(s: Sheet, p: Paint, f: Frame, pts: V3[], out: V3) {
  s.use(p, f.yaw).face(pts.map(([u, y, v]) => W(f, u, y, v)), D(f, ...out))
}

export interface BoxOpts {
  /** the top's paper (default the sides'), or false for none */
  top?: Paint | false
  /** draw the bottom too */
  bottom?: boolean
  /** per side papers: −u, +u, −v, +v */
  sides?: [Paint?, Paint?, Paint?, Paint?]
  /** leave these sides out (−u, +u, −v, +v) */
  skip?: [boolean?, boolean?, boolean?, boolean?]
}
/** an upright box over u0…u1, y0…y1, v0…v1 */
export function box(s: Sheet, p: Paint, f: Frame, u0: number, u1: number, y0: number, y1: number, v0: number, v1: number, o: BoxOpts = {}) {
  if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4 || v1 - v0 < 1e-4) return
  const sp = o.sides ?? []
  const sk = o.skip ?? []
  if (!sk[0]) quad(s, sp[0] ?? p, f, [[u0, y0, v0], [u0, y0, v1], [u0, y1, v1], [u0, y1, v0]], [-1, 0, 0])
  if (!sk[1]) quad(s, sp[1] ?? p, f, [[u1, y0, v0], [u1, y0, v1], [u1, y1, v1], [u1, y1, v0]], [1, 0, 0])
  if (!sk[2]) quad(s, sp[2] ?? p, f, [[u0, y0, v0], [u1, y0, v0], [u1, y1, v0], [u0, y1, v0]], [0, 0, -1])
  if (!sk[3]) quad(s, sp[3] ?? p, f, [[u0, y0, v1], [u1, y0, v1], [u1, y1, v1], [u0, y1, v1]], [0, 0, 1])
  if (o.top !== false) quad(s, o.top ?? p, f, [[u0, y1, v0], [u1, y1, v0], [u1, y1, v1], [u0, y1, v1]], [0, 1, 0])
  if (o.bottom) quad(s, p, f, [[u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1]], [0, -1, 0])
}
/** a box centred at (u, v), w along u, d along v, from y0 up h */
export const boxAt = (s: Sheet, p: Paint, f: Frame, u: number, v: number, w: number, d: number, y0: number, h: number, o: BoxOpts = {}) =>
  box(s, p, f, u - w / 2, u + w / 2, y0, y0 + h, v - d / 2, v + d / 2, o)

/** a bar (a square-ish member) between two frame points, w across (level) and d the other way */
export function bar(s: Sheet, p: Paint, f: Frame, a: V3, b: V3, w: number, d = w) {
  s.use(p, f.yaw).bar(W(f, ...a), W(f, ...b), w, d)
}

/** an upright cylinder (n sides) at (u, v), radius r (or r0 at its foot, r1 at its head), y0…y1; `cap` closes its top */
export function cyl(s: Sheet, p: Paint, f: Frame, u: number, v: number, r: number, y0: number, y1: number, n = 8, cap: Paint | false = p, r1 = r) {
  const ring = (rad: number, y: number) => Array.from({ length: n }, (_, k): V3 => [u + rad * Math.cos((k / n) * Math.PI * 2), y, v + rad * Math.sin((k / n) * Math.PI * 2)])
  const lo = ring(r, y0)
  const hi = ring(r1, y1)
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n
    const mid = ((k + 0.5) / n) * Math.PI * 2
    quad(s, p, f, [lo[k]!, lo[j]!, hi[j]!, hi[k]!], [Math.cos(mid), 0, Math.sin(mid)])
  }
  if (cap && r1 > 1e-3) quad(s, cap, f, hi, [0, 1, 0])
}

/** a lying cylinder along a frame direction `axis` (unit, in frame terms) from centre `c`, half-length h, radius r */
export function drum(s: Sheet, p: Paint, f: Frame, c: V3, axis: V3, h: number, r: number, n = 10, cap: Paint = p) {
  const a = new THREE.Vector3(...D(f, ...axis)).normalize()
  const t = new THREE.Vector3().crossVectors(a, Math.abs(a.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize()
  const b = new THREE.Vector3().crossVectors(a, t)
  const C = new THREE.Vector3(...W(f, ...c))
  const pt = (k: number, e: number): V3 => {
    const ang = (k / n) * Math.PI * 2
    const q = C.clone().addScaledVector(a, e * h).addScaledVector(t, Math.cos(ang) * r).addScaledVector(b, Math.sin(ang) * r)
    return [q.x, q.y, q.z]
  }
  s.use(p, f.yaw)
  for (let k = 0; k < n; k++) {
    const mid = ((k + 0.5) / n) * Math.PI * 2
    const out = t.clone().multiplyScalar(Math.cos(mid)).addScaledVector(b, Math.sin(mid))
    s.face([pt(k, -1), pt(k + 1, -1), pt(k + 1, 1), pt(k, 1)], [out.x, out.y, out.z])
  }
  s.use(cap, f.yaw)
  for (const e of [-1, 1]) {
    const ring = Array.from({ length: n }, (_, k) => pt(k, e))
    s.face(ring, [a.x * e, a.y * e, a.z * e])
  }
}

/** a low-poly ball (an icosahedron, detail 0 or 1) at a frame point */
export function ball(s: Sheet, p: Paint, f: Frame, c: V3, r: number, detail = 0, squash: V3 = [1, 1, 1]) {
  const g = new THREE.IcosahedronGeometry(r, detail)
  g.scale(...squash)
  const w = W(f, ...c)
  g.rotateY(f.yaw)
  g.translate(...w)
  s.use(p, f.yaw).geometry(g, (q) => sub(q, w))
}

/** a flat convex polygon lying level at height y (frame points u, v), facing up (or down) */
export function flat(s: Sheet, p: Paint, f: Frame, pts: [number, number][], y: number, up = true) {
  quad(s, p, f, pts.map(([u, v]): V3 => [u, y, v]), [0, up ? 1 : -1, 0])
}

/** any outline lying level (convex or not), triangulated, facing up or down, in world plan points */
export function level(s: Sheet, p: Paint, yaw: number, outline: [number, number][], y: number, up = true) {
  const tris = THREE.ShapeUtils.triangulateShape(outline.map(([x, z]) => new THREE.Vector2(x, z)), [])
  s.use(p, yaw)
  for (const [a, b, c] of tris) {
    const q = [a!, b!, c!].map((i): V3 => [outline[i]![0], y, outline[i]![1]])
    s.face(q, [0, up ? 1 : -1, 0])
  }
}

/** a triangle-fanned upright gable (or any flat polygon) from frame points facing `out` */
export const poly = quad

/** the unit normal of a world triangle */
export const normalOf = (a: V3, b: V3, c: V3) => norm(cross(sub(b, a), sub(c, a)))
