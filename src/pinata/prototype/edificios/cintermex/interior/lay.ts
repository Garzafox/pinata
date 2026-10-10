// PROTOTYPE — Cintermex's interior: laying paper in the building's frame (../info.ts), for ./build and ./uses: level
// and upright rectangles, blocks, rods, lathes, balls, a part's massing pieces, light discs, papel picado; the plan's
// directions in the world, and a seeded random stream. Every face goes through a Sheet (../../kit/sheet) in the
// house style's tile-mosaic paper, squared to the halls' axis.
import * as THREE from 'three'
import { piecesOf } from '../../kit/massing'
import type { Paint } from '../../kit/paint'
import type { Part, V2, V3 } from '../../kit/parts'
import type { Sheet } from '../../kit/sheet'
import { HALL_U, N, P, YAW_U } from '../info'
import { PAINT, TISSUE } from './paint'

/** the tiles squared to the building's frame */
export const YAW = HALL_U
export const UP: V3 = [0, 1, 0]
export const DOWN: V3 = [0, -1, 0]
/** how far a decal stands proud of what it's on */
export const PROUD = 0.05

/** the world direction of the plan direction (du, dv) */
export const dir = (du: number, dv: number): V3 => {
  const [x, z] = P(du, dv)
  const l = Math.hypot(x, z) || 1
  return [x / l, 0, z / l]
}
export const EU = dir(1, 0)
export const EV = dir(0, 1)
export const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]]
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
/** the right-hand direction of a print facing `n` (level): up × n */
export const rightOf = (n: V3): V3 => [n[2], 0, -n[0]]

/** a seeded random stream */
export function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 100000) / 100000
  }
}

// ── laying paper ─────────────────────────────────────────────────────────────────────────────────────────────────

/** a level rectangle in the plan (u0, v0)…(u1, v1) at y, facing up (or down) */
export function flat(s: Sheet, p: Paint, u0: number, v0: number, u1: number, v1: number, y: number, down = false) {
  s.use(p, YAW).face([N(u0, y, v0), N(u1, y, v0), N(u1, y, v1), N(u0, y, v1)], down ? DOWN : UP)
}
/** a level polygon of plan points at y */
export function flatPoly(s: Sheet, p: Paint, ring: V2[], y: number, down = false) {
  s.use(p, YAW)
  const tris = THREE.ShapeUtils.triangulateShape(ring.map(([u, v]) => new THREE.Vector2(u, v)), [])
  for (const [i, j, k] of tris) s.face([N(ring[i!]![0], y, ring[i!]![1]), N(ring[j!]![0], y, ring[j!]![1]), N(ring[k!]![0], y, ring[k!]![1])], down ? DOWN : UP)
}
/** an upright rectangle from plan a to b, y0 to y1, facing `out` */
export function upright(s: Sheet, p: Paint, a: V2, b: V2, y0: number, y1: number, out: V3) {
  s.use(p, YAW).face([N(a[0], y0, a[1]), N(b[0], y0, b[1]), N(b[0], y1, b[1]), N(a[0], y1, a[1])], out)
}
/** a block on the plan rectangle, y0 up h (visual) */
export function block(s: Sheet, p: Paint, u0: number, v0: number, u1: number, v1: number, y0: number, h: number) {
  const g = new THREE.BoxGeometry(Math.abs(u1 - u0), h, Math.abs(v1 - v0)).translate(0, h / 2, 0).rotateY(YAW_U)
  s.use(p, YAW).geometry(g.translate(...N((u0 + u1) / 2, y0, (v0 + v1) / 2)))
}
/** a bar between two points (u, y, v) */
export function rod(s: Sheet, p: Paint, a: V3, b: V3, w: number, d = w) {
  s.use(p, YAW).bar(N(...a), N(...b), w, d)
}
/** a lathe (radius, height) at (u, y, v) */
export function lathe(s: Sheet, p: Paint, at: V3, profile: [number, number][], sides: number) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides)
  const c = N(...at)
  s.use(p, YAW).geometry(g.translate(...c), (q) => [q[0] - c[0], 0, q[2] - c[2]])
}
/** a ball (an icosahedron) at (u, y, v) */
export function ball(s: Sheet, p: Paint, at: V3, r: number, detail = 1) {
  const c = N(...at)
  s.use(p, YAW).geometry(new THREE.IcosahedronGeometry(r, detail).translate(...c), (q) => [q[0] - c[0], q[1] - c[1], q[2] - c[2]])
}
/** a part's massing pieces in one paper (or a paper per role) */
export function part(s: Sheet, p: Part, i: number, paint: Paint | ((role: string) => Paint)) {
  for (const piece of piecesOf(p)) s.tag(i, piece.role).use(typeof paint === 'function' ? paint(piece.role) : paint, YAW).geometry(piece.geometry)
}


/** a round disc lying at y facing down (a light panel), at (u, v) */
export function disc(s: Sheet, p: Paint, u: number, y: number, v: number, r: number, up = false) {
  s.use(p, YAW)
  const n = 10
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2
    const a1 = ((k + 1) / n) * Math.PI * 2
    s.face([N(u, y, v), N(u + Math.cos(a0) * r, y, v + Math.sin(a0) * r), N(u + Math.cos(a1) * r, y, v + Math.sin(a1) * r)], up ? UP : DOWN)
  }
}

/** a string of papel picado from a to b (u, y, v), sagging `sag` in the middle, its flags in the tissue colours */
export function picado(s: Sheet, a: V3, b: V3, sag: number, seed: number) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2])
  const n = Math.max(4, Math.round(L / 0.62))
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]
  for (let k = 0; k < 6; k++) rod(s, PAINT.steelGrey, at(k / 6), at((k + 1) / 6), 0.025)
  const along = dir(b[0] - a[0], b[2] - a[2])
  const out = rightOf(along)
  for (let k = 1; k < n; k++) {
    const t = k / n
    const c = N(...at(t))
    const p = TISSUE[(((k + seed * 3) % TISSUE.length) + TISSUE.length) % TISSUE.length]!
    const hw = 0.24
    const top0 = add(c, along, -hw)
    const top1 = add(c, along, hw)
    const bot1 = add(add(c, along, hw * 0.85), UP, -0.62)
    const bot0 = add(add(c, along, -hw * 0.85), UP, -0.62)
    const notch = add(c, UP, -0.48)
    s.use(p, YAW)
    s.face([top0, top1, bot1, notch], out)
    s.face([top0, notch, bot0], out)
  }
}

