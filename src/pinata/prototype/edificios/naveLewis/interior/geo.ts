// PROTOTYPE — Nave Lewis inside: the build's helpers, in the nave's frame (./blueprint.ts): the tile-mosaic paper's
// drawing (blocks, struts, cylinders, balls laid on the kit's Sheet), the unlit Glow (the gold that catches the
// spotlights, the lamps' bulbs) and the spotlights' Beams (additive light cones), a seeded random, the straight-grid
// glass.
import * as THREE from 'three'
import { mosaicMaterial } from '../../kit/mosaic'
import type { Paint } from '../../kit/paint'
import type { Person } from '../../interior/people'
import type { Role, V3 } from '../../kit/parts'
import { Sheet } from '../../kit/sheet'
import { HALL_U, N } from '../info'
import { U_DIR } from './blueprint'
import { board, PAPER } from './paint'
import type { Prints } from './prints'

export const FRAME = HALL_U
export const Q = (u: number, y: number, v: number) => N(u, y, v)
export const UP: V3 = [0, 1, 0]
export const TAU = Math.PI * 2
export const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]

/** a seeded random */
export function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 100000) / 100000
  }
}

// ── sheets and helpers ────────────────────────────────────────────────────────────────────────────────────────────

/** lays a geometry's triangles on a sheet (without its downward faces, `skipDown`: a slab's underside on the floor) */
export function lay(sheet: Sheet, g: THREE.BufferGeometry, skipDown = false) {
  const n = g.index ? g.toNonIndexed() : g
  const p = n.attributes.position as THREE.BufferAttribute
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    const nm = b.clone().sub(a).cross(c.clone().sub(a))
    const l = nm.length()
    if (l < 1e-9) continue
    if (skipDown && nm.y / l < -0.9) continue
    sheet.tri(a.toArray() as V3, b.toArray() as V3, c.toArray() as V3)
  }
  if (n !== g) n.dispose()
  g.dispose()
}

/** a block on the plan rectangle u0…u1 × v0…v1 from y0 to y1 */
export function blk(sh: Sheet, u0: number, v0: number, u1: number, v1: number, y0: number, y1: number) {
  const [cu, cv] = [(u0 + u1) / 2, (v0 + v1) / 2]
  sh.bar(Q(cu, y0, cv), Q(cu, y1, cv), Math.abs(u1 - u0), Math.abs(v1 - v0), U_DIR)
}

/** a strut a → b, w × d, its four long faces only (its ends sunk in what it joins) */
export function strut(sh: Sheet, a: V3, b: V3, w: number, d: number, side?: V3) {
  const ax = norm(sub(b, a))
  let u = side ?? cross(ax, UP)
  if (Math.hypot(...u) < 1e-4) u = U_DIR
  u = norm(u)
  const v = norm(cross(u, ax))
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(mul(u, (i! * w) / 2), mul(v, (j! * d) / 2)))
  const mid = mul(add(a, b), 0.5)
  for (let k = 0; k < 4; k++) {
    const q = [add(a, cs[k]!), add(a, cs[(k + 1) % 4]!), add(b, cs[(k + 1) % 4]!), add(b, cs[k]!)]
    sh.face(q, sub(mul(add(q[0]!, q[2]!), 0.5), mid))
  }
}

/** a cylinder a → b (radius r at a, r2 at b) */
export function cyl(sh: Sheet, a: V3, b: V3, r: number, sides = 8, r2 = r, open = false) {
  const A = new THREE.Vector3(...a)
  const Bv = new THREE.Vector3(...b)
  const g = new THREE.CylinderGeometry(r2, r, A.distanceTo(Bv), sides, 1, open)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize()))
  g.translate(...(A.add(Bv).multiplyScalar(0.5).toArray() as V3))
  sh.geometry(g)
}

export function ball(sh: Sheet, c: V3, r: number, w = 8, h = 5, sy = 1) {
  sh.geometry(new THREE.SphereGeometry(r, w, h).scale(1, sy, 1).translate(...c))
}

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: V3): V3 => mul(a, 1 / (Math.hypot(...a) || 1))

/** the unlit things: the hot bar, the lamps' bulbs, the stage's lights */
export class Glow {
  pos: number[] = []
  col: number[] = []
  add(g: THREE.BufferGeometry, hex: string) {
    const n = g.index ? g.toNonIndexed() : g
    const p = n.attributes.position as THREE.BufferAttribute
    const c = new THREE.Color(hex)
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i))
      this.col.push(c.r, c.g, c.b)
    }
    if (n !== g) n.dispose()
    g.dispose()
  }
  get triangles() {
    return this.pos.length / 9
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.computeBoundingSphere()
    return g
  }
}

/** the kit's see-through glass with its panes on a straight grid, a curtain wall's (the staggered rows read as stone);
 *  as Nave Lewis A's ../variants/a/paper.ts gridGlass */
export function gridGlass() {
  const m = mosaicMaterial({ glass: true })
  const base = m.onBeforeCompile
  m.onBeforeCompile = function (sh, r) {
    base.call(this, sh, r)
    sh.fragmentShader = sh.fragmentShader.replace('vec4 mTile;', '#define MOSAIC_GRID\nvec4 mTile;')
  }
  m.customProgramCacheKey = () => 'naveLewis-inside-glass'
  return m
}

/** a paper by name, or a counter's board colour (`counter:#hex`) */
export const paperOf = (key: string): Paint => (key.startsWith('counter:') ? board(key.slice(8)) : (PAPER[key] ?? PAPER.panel!))

/** the spotlights' beams: open cones of warm light, additive, drawn after the rooms (one draw call) */
export class Beams extends Glow {
  /** a cone from a (its lamp, radius r0) to b (its pool of light, radius r1) */
  cone(a: V3, b: V3, r0: number, r1: number, hex = '#ffd98a') {
    const A = new THREE.Vector3(...a)
    const Bv = new THREE.Vector3(...b)
    const g = new THREE.CylinderGeometry(r0, r1, A.distanceTo(Bv), 14, 1, true)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), A.clone().sub(Bv).normalize()))
    g.translate(...(A.add(Bv).multiplyScalar(0.5).toArray() as V3))
    // brightest at the lamp, fading to the floor
    const n = g.index ? g.toNonIndexed() : g
    const p = n.attributes.position as THREE.BufferAttribute
    const c = new THREE.Color(hex)
    const top = Math.max(a[1], b[1])
    const bot = Math.min(a[1], b[1])
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) - bot) / Math.max(0.01, top - bot)
      const k = 0.25 + 0.75 * t
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i))
      this.col.push(c.r * k, c.g * k, c.b * k)
    }
    if (n !== g) n.dispose()
    g.dispose()
  }
  material() {
    return new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  }
}

/** what the build's rooms draw into (./build.ts makes it): the sheets, the prints, the crowd */
export interface Ctx {
  /** the opaque paper, the roof's (no sun shadow), the see-through glass, the floor's inlays */
  paper: Sheet
  roof: Sheet
  glass: Sheet
  inlay: Sheet
  /** the tomb's roof (a ceiling), the gold mask (it turns), the piñata (it turns) */
  tomb: Sheet
  mask: Sheet
  pin: Sheet
  glow: Glow
  beams: Beams
  pr: Prints
  /** a paper cut-out person at (u, y, v) */
  person: (u: number, y: number, v: number, yaw: number, pose?: Person['pose'], wave?: boolean) => void
  /** the next faces' paper (a PAPER key or a Paint), the part they belong to, their role */
  use: (sh: Sheet, key: string | Paint, part?: number, role?: Role, lock?: number) => Sheet
  /** a part's index by id */
  idx: (id: string) => number
}

type R4 = [number, number, number, number]
/** a block on u0…u1 × v0…v1 from y0 to y1, its top drawn in by `inU` (at u0, at u1) and `inV` (at v0, at v1): a
 *  battered pylon, an obelisk, a tier; its underside left out */
export function frustum(sh: Sheet, [u0, v0, u1, v1]: R4, y0: number, y1: number, inU: [number, number] = [0, 0], inV: [number, number] = [0, 0]) {
  const b: V3[] = [Q(u0, y0, v0), Q(u1, y0, v0), Q(u1, y0, v1), Q(u0, y0, v1)]
  const t: V3[] = [Q(u0 + inU[0], y1, v0 + inV[0]), Q(u1 - inU[1], y1, v0 + inV[0]), Q(u1 - inU[1], y1, v1 - inV[1]), Q(u0 + inU[0], y1, v1 - inV[1])]
  const mid = Q((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2)
  for (let k = 0; k < 4; k++) {
    const q = [b[k]!, b[(k + 1) % 4]!, t[(k + 1) % 4]!, t[k]!]
    sh.face(q, sub(mul(add(add(q[0]!, q[1]!), add(q[2]!, q[3]!)), 0.25), mid))
  }
  sh.face(t, [0, 1, 0])
}

/** a print laid on a face: centred on `at`, `out` its facing, `up` along the face (right × up = out), 4 cm proud */
export function printOn(pr: Prints, key: string, at: V3, out: V3, up: V3, size: [number, number], layer = 'main') {
  const o = norm(out)
  const u = norm(up)
  pr.quad(key, add(at, mul(o, 0.04)), cross(u, o), u, size, layer)
}
