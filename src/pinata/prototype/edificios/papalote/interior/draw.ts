// PROTOTYPE — Papalote's interior: drawing in a nave's own frame (./frame.ts) on the kit's paper (../../kit/sheet): boxes
// squared to the nave, lathes, spheres, extruded shapes and bars, each laid on a Sheet in a Paint with the mosaic's
// tiles squared to the naves.
import * as THREE from 'three'
import type { Paint } from '../../kit/paint'
import type { V3 } from '../../kit/parts'
import type { Sheet } from '../../kit/sheet'
import { yawZ } from '../info'
import { ALONG } from '../info'
import { A3, type NaveKey, P, S3, toNave } from './frame'

/** the mosaic's tile grid squared to the naves */
export const TILE_YAW = yawZ(ALONG)

const UP: V3 = [0, 1, 0]
const DOWN: V3 = [0, -1, 0]
const neg = (v: V3): V3 => [-v[0], -v[1], -v[2]]

/** a nave's drawer: everything in its local (a along, y up, s across) */
export class Nave {
  constructor(readonly n: NaveKey) {}

  p = (a: number, y: number, s: number) => P(this.n, a, y, s)

  /** an axis-aligned local block a0…a1 × y0…y1 × s0…s1; `skip` leaves faces out ('t' top, 'b' bottom, 'w' −a, 'e' +a,
   *  'n' −s, 's' +s); the top in its own paper */
  box(sh: Sheet, paint: Paint, a0: number, a1: number, y0: number, y1: number, s0: number, s1: number, top: Paint = paint, skip = '') {
    const p = this.p
    sh.use(paint, TILE_YAW)
    if (!skip.includes('w')) sh.face([p(a0, y0, s0), p(a0, y0, s1), p(a0, y1, s1), p(a0, y1, s0)], neg(A3))
    if (!skip.includes('e')) sh.face([p(a1, y0, s0), p(a1, y0, s1), p(a1, y1, s1), p(a1, y1, s0)], A3)
    if (!skip.includes('n')) sh.face([p(a0, y0, s0), p(a1, y0, s0), p(a1, y1, s0), p(a0, y1, s0)], neg(S3))
    if (!skip.includes('s')) sh.face([p(a0, y0, s1), p(a1, y0, s1), p(a1, y1, s1), p(a0, y1, s1)], S3)
    if (!skip.includes('b')) sh.face([p(a0, y0, s0), p(a1, y0, s0), p(a1, y0, s1), p(a0, y0, s1)], DOWN)
    if (!skip.includes('t')) sh.use(top, TILE_YAW).face([p(a0, y1, s0), p(a1, y1, s0), p(a1, y1, s1), p(a0, y1, s1)], UP)
  }

  /** a block by its middle (a, s), its foot y and its size [along, up, across] */
  block(sh: Sheet, paint: Paint, a: number, y: number, s: number, size: V3, top: Paint = paint, skip = '') {
    this.box(sh, paint, a - size[0] / 2, a + size[0] / 2, y, y + size[1], s - size[2] / 2, s + size[2] / 2, top, skip)
  }

  /** a flat local rectangle at height y, facing up (or down) */
  flat(sh: Sheet, paint: Paint, a0: number, a1: number, s0: number, s1: number, y: number, down = false) {
    const p = this.p
    sh.use(paint, TILE_YAW).face([p(a0, y, s0), p(a1, y, s0), p(a1, y, s1), p(a0, y, s1)], down ? DOWN : UP)
  }

  /** any geometry built about the local origin, moved to (a, y, s) in the nave and laid on the sheet */
  geo(sh: Sheet, paint: Paint, g: THREE.BufferGeometry, a = 0, y = 0, s = 0, lock = -1) {
    g.translate(a, y, s)
    toNave(this.n, g)
    sh.use(paint, TILE_YAW, lock).geometry(g)
  }

  /** an upright cylinder (or cone, rTop ≠ r) standing on (a, y, s) */
  cyl(sh: Sheet, paint: Paint, a: number, y: number, s: number, r: number, h: number, sides = 12, rTop = r, open = false) {
    this.geo(sh, paint, new THREE.CylinderGeometry(rTop, r, h, sides, 1, open).translate(0, h / 2, 0), a, y, s)
  }

  /** a ball */
  ball(sh: Sheet, paint: Paint, a: number, y: number, s: number, r: number, w = 8, h = 6) {
    this.geo(sh, paint, new THREE.SphereGeometry(r, w, h), a, y, s)
  }

  /** a bar between two local points, w across (level) and d the other way */
  bar(sh: Sheet, paint: Paint, a0: number, y0: number, s0: number, a1: number, y1: number, s1: number, w: number, d = w) {
    sh.use(paint, TILE_YAW).bar(this.p(a0, y0, s0), this.p(a1, y1, s1), w, d)
  }

  /** a flat shape in the a–y plane (x = a, y up), extruded `depth` along s from s0 */
  plate(sh: Sheet, paint: Paint, shape: THREE.Shape, depth: number, a: number, y: number, s0: number, segs = 6) {
    this.geo(sh, paint, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: segs }), a, y, s0)
  }

  /** a flat shape in the s–y plane (x = s), extruded `depth` along a from a0 (facing ±a) */
  plateS(sh: Sheet, paint: Paint, shape: THREE.Shape, depth: number, a0: number, y: number, s: number, segs = 6) {
    // the shape's x runs along s: turn the extrusion (along z) onto −a… then mirror back to +a
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: segs }).rotateY(-Math.PI / 2)
    this.geo(sh, paint, g, a0 + depth, y, s)
  }
}

/** a gear's outline: `teeth` teeth round a pitch radius r, a hole in the middle */
export function gearShape(r: number, teeth: number, hole = r * 0.18) {
  const sh = new THREE.Shape()
  const depth = Math.min(0.16, r * 0.16)
  const n = teeth * 4
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    const k = i % 4
    const rr = k === 1 || k === 2 ? r + depth / 2 : r - depth / 2
    const x = Math.cos(a) * rr
    const y = Math.sin(a) * rr
    if (i === 0) sh.moveTo(x, y)
    else sh.lineTo(x, y)
  }
  const h = new THREE.Path()
  h.absarc(0, 0, hole, 0, Math.PI * 2, true)
  sh.holes.push(h)
  return sh
}

/** a kite (the logo's papalote): a diamond, its long point down */
export function kiteShape(w: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(0, h * 0.35)
  s.lineTo(w / 2, 0)
  s.lineTo(0, -h * 0.65)
  s.lineTo(-w / 2, 0)
  s.closePath()
  return s
}

/** a star's outline (the piñata's points, flat) */
export function starShape(r0: number, r1: number, points = 5) {
  const s = new THREE.Shape()
  for (let i = 0; i <= points * 2; i++) {
    const a = Math.PI / 2 + (i / (points * 2)) * Math.PI * 2
    const r = i % 2 ? r1 : r0
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  return s
}
