// PROTOTYPE — the caballo's free hair (loop v4 round 8, the user: "I think we need to try to use 3D hair"): a mane or
// forelock that is NOT part of the body's distance field but its own mesh, so it can hang free off the neck with gaps
// and shadow between its pieces: crepe-paper strips, each a thin flat ribbon with a real thickness (a rectangle in
// section, hard edges, so its faces catch the light as paper does), merged into one skinned geometry (one draw call).
// Every vertex carries its colour (linear), `along` (its arc length along its sweep: the paper's crinkle, see the
// stage's hairMaterial) and up to four bone weights (the sweep's own, per centreline point). Plain numbers, Node-safe:
// the dev server bakes it with the body (../paper/bake.ts).
import * as THREE from 'three'
import type { V3 } from '../paper/sdf'

/** up to four [bone, weight] pairs (weights summing to 1) */
export type Skin4 = [number, number][]

export interface HairBuf {
  pos: number[]
  nrm: number[]
  col: number[]
  along: number[]
  si: number[]
  sw: number[]
  idx: number[]
}
export const hairBuf = (): HairBuf => ({ pos: [], nrm: [], col: [], along: [], si: [], sw: [], idx: [] })

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** Per centreline point: the tangent, the face normal made square to it, and the width direction. */
function frames(pts: V3[], face: V3[]) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]!
    const b = pts[Math.min(pts.length - 1, i + 1)]!
    const T = norm(sub(b, a))
    const f = face[i]!
    const N = norm(sub(f, [T[0] * dot(f, T), T[1] * dot(f, T), T[2] * dot(f, T)]))
    return { p, T, N, B: cross(T, N) }
  })
}

function vert(b: HairBuf, p: V3, n: V3, c: V3, along: number, skin: Skin4) {
  b.pos.push(p[0], p[1], p[2])
  b.nrm.push(n[0], n[1], n[2])
  b.col.push(c[0], c[1], c[2])
  b.along.push(along)
  for (let j = 0; j < 4; j++) {
    const s = skin[j]
    b.si.push(s ? s[0] : 0)
    b.sw.push(s ? s[1] : 0)
  }
  return b.pos.length / 3 - 1
}

/** A sweep's centreline: its points, face normals (a strip's flat face looks along them), half-widths, colour and
 * skin per point. */
export interface Sweep {
  pts: V3[]
  face: V3[]
  w: number[]
  color: (i: number) => V3
  skin: (i: number) => Skin4
}

/** A ring is dropped where the strip runs on straight from the last one kept: it turns under `turn` (cos of the angle
 * between the tangents), its face turns under `face`, and its width changes under `width` (a share). The curls and
 * twists keep all theirs; long straight runs keep few. */
const DECIMATE = { turn: Math.cos(0.25), face: Math.cos(0.3), width: 0.3 }

/** The rings worth keeping: the first, the last, and wherever the strip bends, twists or narrows enough since the last
 * one kept. */
function keptRings(F: ReturnType<typeof frames>, w: number[]) {
  const keep = [0]
  for (let i = 1; i < F.length - 1; i++) {
    const k = F[keep[keep.length - 1]!]!
    const f = F[i + 1]!
    if (dot(k.T, f.T) < DECIMATE.turn || dot(k.N, f.N) < DECIMATE.face || Math.abs(w[i + 1]! - w[keep[keep.length - 1]!]!) > DECIMATE.width * w[keep[keep.length - 1]!]!) keep.push(i)
  }
  keep.push(F.length - 1)
  return keep
}

/** How far a ribbon's middle stands out of its edges' line (× its half-width): the strip is creased down its length,
 * a shallow V in section, so seen edge-on (head-on, the mane) it keeps some body instead of thinning to a hairline */
const CREASE = 0.45

/** A paper strip as one creased ribbon: three vertices a ring (its two edges and its crease), drawn double-sided (the
 * material's `side`; three flips the normal for the back face). Half of addStrip's triangles. */
export function addRibbon(b: HairBuf, s: Sweep) {
  const all = frames(s.pts, s.face)
  const alongAll = [0]
  for (let i = 1; i < all.length; i++) alongAll.push(alongAll[i - 1]! + Math.hypot(...sub(all[i]!.p, all[i - 1]!.p)))
  const keep = keptRings(all, s.w)
  let prev = -1
  for (const i of keep) {
    const f = all[i]!
    const w = s.w[i]!
    const at = b.pos.length / 3
    const c = s.color(i)
    const sk = s.skin(i)
    // (edges back along N by the crease, each facing out a little toward its own side; the crease facing N)
    for (const x of [1, -1]) {
      const n = norm([f.N[0] + f.B[0] * x * CREASE, f.N[1] + f.B[1] * x * CREASE, f.N[2] + f.B[2] * x * CREASE])
      vert(b, [f.p[0] + f.B[0] * w * x - f.N[0] * w * CREASE, f.p[1] + f.B[1] * w * x - f.N[1] * w * CREASE, f.p[2] + f.B[2] * w * x - f.N[2] * w * CREASE], n, c, alongAll[i]!, sk)
    }
    vert(b, f.p, f.N, c, alongAll[i]!, sk)
    // (0: +B edge, 1: −B edge, 2: crease)
    if (prev >= 0) b.idx.push(prev, at + 2, prev + 2, prev, at, at + 2, prev + 2, at + 1, prev + 1, prev + 2, at + 2, at + 1)
    prev = at
  }
}

/** A paper strip of half-thickness `th`: eight vertices a ring (each face its own normals), a cap at its tip. */
export function addStrip(b: HairBuf, s: Sweep, th: number) {
  const all = frames(s.pts, s.face)
  // (arc length is measured on the full centreline, so the paper's crinkle doesn't slide)
  const alongAll = [0]
  for (let i = 1; i < all.length; i++) alongAll.push(alongAll[i - 1]! + Math.hypot(...sub(all[i]!.p, all[i - 1]!.p)))
  const keep = keptRings(all, s.w)
  const F = keep.map((i) => all[i]!)
  // (per corner: which way it sits across (±B) and through (±N) the strip, and the face it belongs to)
  const corners: [number, number, 'N' | 'B', number][] = [
    [1, 1, 'N', 1],
    [-1, 1, 'N', 1],
    [-1, -1, 'N', -1],
    [1, -1, 'N', -1],
    [1, 1, 'B', 1],
    [1, -1, 'B', 1],
    [-1, 1, 'B', -1],
    [-1, -1, 'B', -1],
  ]
  const rings: number[] = []
  let along = 0
  F.forEach((f, r) => {
    const i = keep[r]!
    along = alongAll[i]!
    const w = s.w[i]!
    const c = s.color(i)
    const sk = s.skin(i)
    rings.push(b.pos.length / 3)
    for (const [x, y, face, sg] of corners) {
      const p: V3 = [f.p[0] + f.B[0] * w * x + f.N[0] * th * y, f.p[1] + f.B[1] * w * x + f.N[1] * th * y, f.p[2] + f.B[2] * w * x + f.N[2] * th * y]
      const n = face === 'N' ? f.N : f.B
      vert(b, p, [n[0] * sg, n[1] * sg, n[2] * sg], c, along, sk)
    }
  })
  // the four faces between rings: top (0,1), bottom (2,3), +B edge (4,5), −B edge (6,7)
  const quads: [number, number][] = [
    [1, 0],
    [3, 2],
    [4, 5],
    [7, 6],
  ]
  for (let i = 0; i + 1 < rings.length; i++) {
    const r0 = rings[i]!
    const r1 = rings[i + 1]!
    for (const [a, c] of quads) b.idx.push(r0 + a, r0 + c, r1 + a, r1 + a, r0 + c, r1 + c)
  }
  // the tip's cap
  const last = F[F.length - 1]!
  const e = rings[rings.length - 1]!
  const cap = [0, 1, 2, 3].map((k) => vert(b, [b.pos[(e + k) * 3]!, b.pos[(e + k) * 3 + 1]!, b.pos[(e + k) * 3 + 2]!], last.T, s.color(all.length - 1), along, s.skin(all.length - 1)))
  b.idx.push(cap[0]!, cap[2]!, cap[1]!, cap[0]!, cap[3]!, cap[2]!)
}

/** The buffers as one indexed geometry (position, normal, color, along, skinIndex, skinWeight). */
export function hairGeometry(b: HairBuf): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b.pos), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b.nrm), 3))
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.col), 3))
  g.setAttribute('along', new THREE.BufferAttribute(new Float32Array(b.along), 1))
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(b.si), 4))
  g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(b.sw), 4))
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.idx), 1))
  return g
}

/** An sRGB 0…1 colour as linear (vertex colours are linear). */
export const linear = (c: readonly [number, number, number], k = 1): V3 => {
  const f = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
  return [f(c[0]) * k, f(c[1]) * k, f(c[2]) * k]
}

/** The top four of a full weight array, renormalised. */
export function top4(w: ArrayLike<number>): Skin4 {
  const order = Array.from({ length: w.length }, (_, i) => i).sort((a, b) => w[b]! - w[a]!)
  const out: Skin4 = order.slice(0, 4).map((i) => [i, w[i]!])
  const s = out.reduce((a, [, v]) => a + v, 0) || 1
  return out.map(([i, v]) => [i, v / s])
}

/** `base` (a point's body weights) with `k` of it handed to the bones `to` ([bone, share], shares summing to 1). */
export function handOver(base: Skin4, k: number, to: [number, number][]): Skin4 {
  const all = new Map<number, number>()
  for (const [i, v] of base) all.set(i, (all.get(i) ?? 0) + v * (1 - k))
  for (const [i, v] of to) all.set(i, (all.get(i) ?? 0) + v * k)
  const out = [...all.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
  const s = out.reduce((a, [, v]) => a + v, 0) || 1
  return out.map(([i, v]) => [i, v / s])
}

/** Distance from a point to the nearest of many sample points (a hashed grid of `cell`-sized buckets); samples carry
 * their own radius, subtracted. */
export function nearSamples(samples: { p: V3; r: number }[], cell: number) {
  const grid = new Map<string, { p: V3; r: number }[]>()
  const key = (i: number, j: number, k: number) => `${i},${j},${k}`
  for (const s of samples) {
    const k = key(Math.floor(s.p[0] / cell), Math.floor(s.p[1] / cell), Math.floor(s.p[2] / cell))
    const list = grid.get(k)
    if (list) list.push(s)
    else grid.set(k, [s])
  }
  return (p: V3) => {
    const ci = Math.floor(p[0] / cell)
    const cj = Math.floor(p[1] / cell)
    const ck = Math.floor(p[2] / cell)
    let best = Infinity
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++) {
          const list = grid.get(key(ci + i, cj + j, ck + k))
          if (!list) continue
          for (const s of list) best = Math.min(best, Math.hypot(p[0] - s.p[0], p[1] - s.p[1], p[2] - s.p[2]) - s.r)
        }
    return best
  }
}
