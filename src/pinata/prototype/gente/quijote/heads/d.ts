// PROTOTYPE — throwaway look test (see ./index.ts): Don Quijote's head option D · Caballero, the film knight.
// A real, old, battered knight: a weary, long, bony face (a heavy brow over deep-set, heavy-lidded eyes with soft bags
// under them, a long straight nose grown out of the brow, high cheekbones over an old man's gentle dips), a heavy grey
// moustache swept up at the ends, a long wavy grey beard in solid locks and grey hair spilling from under the helmet.
// The helmet is a Spanish morion: a round steel skull with a low comb from front to back, a narrow brim rising to peaks
// front and back, hinged cheek guards over the ears, a small faded plume at the crown; dented (real dents in the
// shape: the skull, the comb, a bent brim), weathered and patchily rusted, punched like his tin breastplate (./d.paint.ts).
// Everything is modelled at the kit's head height, then lowered by DY like head A (less neck between ruff and jaw).
// Node-safe: baked on the dev server.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import { NO_INFO, SIDES, add, cross, grown, lerp3, meshOf, norm, smax, sub, unionOf, within } from '../../../humano/body'
import type { QuijoteHead } from './types'

/** the head is modelled at the kit's head height and lowered by this much (as head A); ./d.paint.ts undoes it */
export const DY = -0.035
const HC: V3 = [0.035, 1.57, 0]
export const EYE_Y = 1.582
export const EYE_Z = 0.063
export const EYE_R = 0.033
/** the lids' edges, as a fraction of the eye's radius above (upper) and below (lower) its middle: heavy, weary lids */
export const LIDS = { upper: 0.08, lower: -0.56 }

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const perpTo = (hint: V3, axis: V3) => norm(sub(hint, scale(axis, dot(hint, axis))))
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number, k = 0): Part {
  return { name, k, bc, br, dist, info: NO_INFO }
}
/** a three.js primitive laid in place: axis y of the primitive → dir, centred at c */
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}
const lowered = (geo: THREE.BufferGeometry) => geo.translate(0, DY, 0)
/** thinned harder than Kit's own pass, to keep the head near its triangle budget (the patterns are painted per pixel) */
function lean(geo: THREE.BufferGeometry, error = 0.0045) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.8 } })
  geo.dispose()
  return out
}
/** iq's ellipsoid distance bound (as paper/sdf's ellipsoid) */
function ell(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const k0 = Math.hypot(x / rx, y / ry, z / rz)
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz))
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1
}

// ── the morion's frame ───────────────────────────────────────────────────────────────────────────────────────────
/**
 * The helmet's own frame (modelled coordinates): origin at the middle of the rim, y up its axis, x forward; tipped back
 * a little (the front peak up off the brow) and askew toward his left. The skull is an ellipsoid shell cut at the rim.
 */
export const HELM = {
  o: [-0.004, 1.672, 0] as V3,
  tilt: [-0.06, 0, 0.1] as V3,
  /** the skull's outer radii and its centre's height below the rim */
  R: [0.19, 0.162, 0.168] as V3,
  cy: -0.012,
  /** wall thickness */
  T: 0.0105,
}
export function helmMatrix() {
  return new THREE.Matrix4().compose(new THREE.Vector3(...HELM.o), new THREE.Quaternion().setFromEuler(new THREE.Euler(...HELM.tilt)), new THREE.Vector3(1, 1, 1))
}
const HE = new THREE.Matrix3().setFromMatrix4(helmMatrix()).elements
const [OX, OY, OZ] = HELM.o
/** modelled point → helmet frame */
function toHelm(x: number, y: number, z: number): V3 {
  const dx = x - OX
  const dy = y - OY
  const dz = z - OZ
  return [HE[0]! * dx + HE[1]! * dy + HE[2]! * dz, HE[3]! * dx + HE[4]! * dy + HE[5]! * dz, HE[6]! * dx + HE[7]! * dy + HE[8]! * dz]
}
/** helmet frame → modelled point */
export function fromHelm(q: V3): V3 {
  return [OX + HE[0]! * q[0] + HE[3]! * q[1] + HE[6]! * q[2], OY + HE[1]! * q[0] + HE[4]! * q[1] + HE[7]! * q[2], OZ + HE[2]! * q[0] + HE[5]! * q[1] + HE[8]! * q[2]]
}
/** the skull's outer ellipse at the rim (y = 0) */
const RBX = HELM.R[0] * Math.sqrt(1 - (HELM.cy / HELM.R[1]) ** 2)
const RBZ = HELM.R[2] * Math.sqrt(1 - (HELM.cy / HELM.R[1]) ** 2)
const rimR = (c: number, s: number) => 1 / Math.sqrt((c * c) / (RBX * RBX) + (s * s) / (RBZ * RBZ))
/** the cheek guards' surface: round the head a little outside the rim, flaring out as they hang */
const guardR = (c: number, s: number, y: number) => rimR(c, s) + 0.012 + 0.035 * Math.max(0, -y)

/** the dents, in the helmet frame: a direction from the skull's centre, a radius and a depth */
export const DENTS: { dir: V3; n: V3; r: number; depth: number }[] = (
  [
  { dir: [0.5, 0.6, -0.62], r: 0.048, depth: 0.019 },
  { dir: [-0.1, 0.5, 0.86], r: 0.04, depth: 0.016 },
  { dir: [-0.78, 0.55, 0.25], r: 0.045, depth: 0.017 },
  { dir: [0.82, 0.32, 0.47], r: 0.026, depth: 0.007 },
  { dir: [-0.35, 0.85, -0.4], r: 0.03, depth: 0.008 },
  { dir: [0.3, 0.95, 0.02], r: 0.022, depth: 0.008 },
  ] as { dir: V3; r: number; depth: number }[]
).map((d) => {
  const n = norm(d.dir)
  // the point on the skull's outer surface along n
  const t = 1 / Math.hypot(n[0] / HELM.R[0], n[1] / HELM.R[1], n[2] / HELM.R[2])
  const c = add([0, HELM.cy, 0], n, t)
  return { dir: c, n: norm([c[0] / HELM.R[0] ** 2, (c[1] - HELM.cy) / HELM.R[1] ** 2, c[2] / HELM.R[2] ** 2]), r: d.r, depth: d.depth }
})
/** the brim: narrow round the sides, running out to peaks front and back that rise (the morion's boat shape) */
export const BRIM = { side: 0.026, peakF: 0.05, peakB: 0.062, liftF: 0.042, liftB: 0.058, half: 0.0048 }
const brimW = (c: number) => BRIM.side + (c > 0 ? BRIM.peakF : BRIM.peakB) * Math.abs(c) ** 5
const brimLift = (c: number) => (c > 0 ? BRIM.liftF : BRIM.liftB) * Math.abs(c) ** 4
/** its height at angle (c, s) and distance d out from the skull: the rise, a droop at the sides, a bend at the back left */
function brimY(c: number, s: number, d: number) {
  const w = brimW(c)
  const u = Math.max(0, d) / w
  const th = Math.atan2(s, c)
  const bend = -0.016 * Math.exp(-(((th + 2.3) / 0.35) ** 2)) + 0.007 * Math.exp(-(((th - 0.75) / 0.3) ** 2))
  return -0.002 + brimLift(c) * u * u - 0.006 * s * s * u + bend * u * u
}

/** a dent's push at q (helmet frame): in along each dent's normal, a smooth bowl */
function dentAt(q: V3): V3 {
  let [x, y, z] = q
  for (const d of DENTS) {
    const c = d.dir
    const w = d.depth * Math.exp(-((q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2) / (d.r * d.r))
    x -= d.n[0] * w
    y -= d.n[1] * w
    z -= d.n[2] * w
  }
  return [x, y, z]
}

/**
 * A closed mesh from a grid of points [row][col], the columns closing round (u) and the rows either open (their ends
 * pinched to points or tucked away) or closing too; turned to face out; with a uv, so Kit keeps it as built.
 */
function grid(g: V3[][], wrapV = false): THREE.BufferGeometry {
  const R = g.length
  const C = g[0]!.length
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) {
      pos.push(...g[i]![j]!)
      uv.push(j / C, i / Math.max(1, R - 1))
    }
  for (let i = 0; i < (wrapV ? R : R - 1); i++)
    for (let j = 0; j < C; j++) {
      const a = i * C + j
      const b = i * C + ((j + 1) % C)
      const c = ((i + 1) % R) * C + j
      const d = ((i + 1) % R) * C + ((j + 1) % C)
      idx.push(a, c, b, b, c, d)
    }
  // outward: the signed volume about the centroid must be positive
  const n = pos.length / 3
  let cx = 0
  let cy = 0
  let cz = 0
  for (let i = 0; i < n; i++) {
    cx += pos[i * 3]! / n
    cy += pos[i * 3 + 1]! / n
    cz += pos[i * 3 + 2]! / n
  }
  let vol = 0
  const P = (k: number): V3 => [pos[k * 3]! - cx, pos[k * 3 + 1]! - cy, pos[k * 3 + 2]! - cz]
  for (let t = 0; t < idx.length; t += 3) vol += dot(P(idx[t]!), cross(P(idx[t + 1]!), P(idx[t + 2]!)))
  if (vol < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2]!, idx[t + 1]!]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}
const inModel = (g: V3[][]) => g.map((row) => row.map((q) => fromHelm(q)))

/** the skull: an ellipsoid shell cut at the rim, dented; one loop from the inside's apex round the rim to the outside's */
function skullMesh() {
  const [a, b, c] = HELM.R
  const T = HELM.T
  const cy = HELM.cy
  const NU = 40
  const rows: V3[][] = []
  const ring = (ra: number, rb: number, rc: number, beta: number) =>
    Array.from({ length: NU }, (_, j) => {
      const th = (j / NU) * Math.PI * 2
      return dentAt([ra * Math.cos(beta) * Math.cos(th), cy + rb * Math.sin(beta), rc * Math.cos(beta) * Math.sin(th)])
    })
  const bi = Math.asin(-cy / (b - T))
  const bo = Math.asin(-cy / b)
  for (let k = 0; k <= 3; k++) rows.push(ring(a - T, b - T, c - T, Math.PI / 2 - ((Math.PI / 2 - bi) * k) / 3))
  // (the lip: a rounded rim between them)
  rows.push(ring(a - T / 2, b, c - T / 2, Math.asin((-cy - 0.004) / b)))
  for (let k = 0; k <= 9; k++) rows.push(ring(a, b, c, bo + (Math.PI / 2 - bo) * Math.sin(((k / 9) * Math.PI) / 2)))
  return grid(inModel(rows))
}

/** the comb: a low blade from the front of the rim over the crown to the back, rounded on top, dented with the skull */
function combMesh() {
  const [a, b] = HELM.R
  const cy = HELM.cy
  const N = 28
  const X0 = 0.178
  const rows: V3[][] = []
  for (let i = 0; i <= N; i++) {
    const x = -X0 + (2 * X0 * i) / N
    const ys = cy + b * Math.sqrt(1 - (x / a) ** 2)
    const nd = norm([x / (a * a), (ys - cy) / (b * b), 0])
    const h = 0.004 + 0.032 * Math.max(0, 1 - (x / 0.19) ** 2)
    const w = 0.0016 + 0.0038 * clamp01((X0 - Math.abs(x)) / 0.03)
    const S: V3 = [x, ys, 0]
    const at = (up: number, side: number) => dentAt(add(add(S, nd, up), [0, 0, 1], side))
    const loop: V3[] = [at(-0.008, -w), at(h - w, -w)]
    for (let k = 1; k < 6; k++) loop.push(at(h - w + w * Math.sin((k / 6) * Math.PI), -w * Math.cos((k / 6) * Math.PI)))
    loop.push(at(h - w, w), at(-0.008, w))
    rows.push(loop)
  }
  // (rows run along the comb, each a closed cross-section; the ends pinched thin)
  return grid(inModel(rows))
}

/** a rolled bead round the skull's foot */
function beadMesh() {
  const N = 36
  const rows: V3[][] = []
  for (let k = 0; k < 5; k++) {
    const ph = (k / 5) * Math.PI * 2
    rows.push(
      Array.from({ length: N }, (_, j) => {
        const th = (j / N) * Math.PI * 2
        const r = rimR(Math.cos(th), Math.sin(th)) + 0.0005 + 0.0068 * Math.cos(ph)
        return [r * Math.cos(th), 0.007 + 0.0068 * Math.sin(ph), r * Math.sin(th)] as V3
      }),
    )
  }
  return grid(inModel(rows), true)
}

/** the brim: per angle a closed cross-section (the top face out to a rolled edge, back along the underside) */
function brimMesh() {
  const N = 48
  const t = BRIM.half
  const re = 0.0062
  const cols: V3[][] = []
  for (let j = 0; j < N; j++) {
    const th = (j / N) * Math.PI * 2
    const cs = Math.cos(th)
    const sn = Math.sin(th)
    const rb = rimR(cs, sn)
    const w = brimW(cs)
    const P = (d: number, off: number, along = 0): V3 => {
      const y = brimY(cs, sn, d)
      const sl = (brimY(cs, sn, d + 0.001) - brimY(cs, sn, d - 0.001)) / 0.002
      const l = Math.hypot(1, sl)
      // (off along the section's normal, `along` along its tangent)
      const dd = d - (sl / l) * off + along / l
      const yy = y + off / l + (sl / l) * along
      return [(rb + dd) * cs, yy, (rb + dd) * sn]
    }
    const sec: V3[] = []
    const dE = w - re
    for (let k = 0; k <= 3; k++) sec.push(P(-0.004 + ((dE + 0.004) * k) / 3, t))
    for (let k = 1; k < 6; k++) {
      const ps = (k / 6) * Math.PI
      sec.push(P(dE, re * Math.cos(ps), re * Math.sin(ps)))
    }
    for (let k = 3; k >= 0; k--) sec.push(P(-0.004 + ((dE + 0.004) * k) / 3, -t))
    cols.push(sec)
  }
  // rows = the section's points, columns = round the brim
  const rows = cols[0]!.map((_, i) => cols.map((c) => c[i]!))
  return grid(inModel(rows), true)
}

/** a cheek guard: a steel plate hinged under the brim over the ear, flaring out a little as it hangs, a rounded edge */
function guardMesh(s: number) {
  const N = 28
  const off = (y: number) => 0.012 + 0.035 * Math.max(0, -y)
  const outline = (ph: number): [number, number] => {
    const sn = Math.sin(ph)
    const x = 0.006 + 0.064 * Math.cos(ph) + 0.024 * Math.max(0, -sn) ** 2
    const y = -0.068 + sn * (sn > 0 ? 0.075 : 0.118)
    return [x, Math.min(y, 0.001)]
  }
  const on = (x: number, y: number, out: number, edge = 0, ex = 0, ey = 0): V3 => {
    const A = RBX + off(y)
    const B = RBZ + off(y)
    const z = s * B * Math.sqrt(Math.max(0, 1 - (x / A) ** 2))
    const n = norm([(x / (A * A)) * B, 0.035 * (y < 0 ? 1 : 0), z / B])
    return add(add([x, y, z], n, out), [ex, ey, 0], edge)
  }
  const C0: [number, number] = [0.01, -0.072]
  const rows: V3[][] = []
  const rs = [0, 0.55, 1]
  const at = (r: number, out: number, edge = 0) =>
    Array.from({ length: N }, (_, j) => {
      const [x, y] = outline((j / N) * Math.PI * 2)
      const px = C0[0] + (x - C0[0]) * r
      const py = C0[1] + (y - C0[1]) * r
      const l = Math.hypot(x - C0[0], y - C0[1])
      return on(px, py, out, edge, (x - C0[0]) / l, (y - C0[1]) / l)
    })
  for (const r of rs) rows.push(at(r, 0.0045))
  rows.push(at(1, 0, 0.0035))
  for (const r of [...rs].reverse()) rows.push(at(r, -0.0045))
  return grid(inModel(rows))
}

/** negative where the head may stay: inside the helmet's skull (in from its wall by `m`), or below the rim */
function keepIn(x: number, y: number, z: number, m: number, below = 0.003) {
  const [qx, qy, qz] = toHelm(x, y, z)
  const [a, b, c] = HELM.R
  const T = HELM.T + m
  return Math.min(ell(qx, qy - HELM.cy, qz, a - T, b - T, c - T), qy + below)
}
/** the hair: as keepIn, and below the rim inside the cheek guards with room for the helmet to wobble */
function keepHair(x: number, y: number, z: number) {
  const [qx, qy, qz] = toHelm(x, y, z)
  const rho = Math.hypot(qx, qz)
  // (round the back, clear of the guards, it may spill out a little as it falls)
  const back = clamp01((-qx / rho - 0.4) / 0.3)
  const under = Math.max(qy + 0.008, rho - guardR(qx / rho, qz / rho, qy) + 0.019 - back * (0.01 + 0.09 * Math.max(0, -qy)))
  const T = HELM.T + 0.016
  return Math.min(ell(qx, qy - HELM.cy, qz, HELM.R[0] - T, HELM.R[1] - T, HELM.R[2] - T), under)
}

// ── the face ─────────────────────────────────────────────────────────────────────────────────────────────────────
const TILT = 0.12
const SKULL = () => [
  ellipsoid('head', HC, [0.145, 0.21, 0.146], 0, [[Math.cos(TILT), Math.sin(TILT), 0], [-Math.sin(TILT), Math.cos(TILT), 0], [0, 0, 1]]),
  ellipsoid('occiput', [-0.04, 1.6, 0], [0.142, 0.158, 0.144], 0.05),
]
/** a long, narrow jaw and a long chin: the bony face */
const JAW = () => [
  ellipsoid('jaw', [0.074, 1.425, 0], [0.088, 0.108, 0.097], 0.06),
  ...SIDES.map((s) => ellipsoid('jawAngle', [0.026, 1.41, s * 0.082], [0.042, 0.034, 0.028], 0.04)),
  ellipsoid('chin', [0.133, 1.35, 0], [0.04, 0.046, 0.046], 0.04),
]
function faceCore(): Part[] {
  return [
    ...SKULL(),
    ...JAW(),
    // high, bony cheekbones
    ...SIDES.map((s) => ellipsoid('cheekbone', [0.118, 1.537, s * 0.099], [0.042, 0.024, 0.046], 0.035)),
    // a heavy brow ridge, a little lower toward the temples (a weary brow)
    tube('browridge', [[0.138, 1.618, -0.105], [0.169, 1.629, -0.045], [0.176, 1.631, 0], [0.169, 1.629, 0.045], [0.138, 1.618, 0.105]], [0.021, 0.026, 0.024, 0.026, 0.021], 0.03),
  ]
}
const PLAIN = fieldOf(faceCore())
const onFace = (y: number, z: number, out = 0) => {
  const { p, n } = hitSurface(PLAIN, [0.6, y, z], [-1, 0, 0])
  return { p: add(p, n, out), n }
}
/** each eye: its socket's opening and facing, the ball set deep under the brow */
export const EYES = SIDES.map((s) => {
  const { p, n } = onFace(EYE_Y, s * EYE_Z)
  return { s, p, n, c: add(p, n, -0.043) }
})

function face(K: Kit) {
  const core = faceCore()
  // the nose: long and straight, its bridge running out of the brow ridge, a bony hint halfway, a neat drooping tip
  const TIP: V3 = [0.249, 1.476, 0]
  const ROOT: V3 = [0.178, 1.612, 0]
  const along = norm(sub(TIP, ROOT))
  const fwd = norm(cross([0, 0, 1], along))
  core.push(ellipsoid('noseBase', add(lerp3(ROOT, TIP, 0.45), fwd, -0.015), [0.066, 0.021, 0.025], 0.032, [along, fwd, [0, 0, 1]]))
  core.push(tube('bridge', [ROOT, lerp3(ROOT, TIP, 0.45), TIP], [0.0125, 0.0135, 0.009], 0.024))
  core.push(ellipsoid('hump', add(lerp3(ROOT, TIP, 0.42), fwd, 0.006), [0.018, 0.007, 0.009], 0.012, [along, fwd, [0, 0, 1]]))
  core.push(tube('septum', [TIP, [0.224, 1.482, 0]], [0.009, 0.0078], 0.006))
  for (const s of SIDES) core.push(ellipsoid('wing', [0.217, 1.482, s * 0.017], [0.012, 0.0095, 0.0105], 0.007))
  // soft bags under the eyes
  for (const e of EYES) {
    const b = onFace(EYE_Y - 0.036, e.s * (EYE_Z + 0.004), -0.004).p
    const n = onFace(EYE_Y - 0.036, e.s * (EYE_Z + 0.004)).n
    const u = perpTo([0, 0, e.s], n)
    core.push(ellipsoid('bag', b, [0.009, 0.011, 0.027], 0.018, [n, cross(u, n), u]))
  }
  // a thin lower lip between the moustache and the beard
  core.push(ellipsoid('lip', [0.186, 1.426, 0], [0.014, 0.0085, 0.022], 0.01))

  const holes: Part[] = []
  // deep sockets under the brow
  for (const e of EYES) {
    const a2 = perpTo([0, 1, 0], e.n)
    holes.push(ellipsoid('socket', e.p, [0.05, 0.031, 0.043], 0, [e.n, a2, cross(e.n, a2)]))
  }
  // an old man's gentle dips under the cheekbones and at the temples
  for (const s of SIDES) holes.push(ellipsoid('dip', [0.142, 1.47, s * 0.092], [0.014, 0.03, 0.018], 0))
  for (const s of SIDES) holes.push(ellipsoid('temple', [0.1, 1.625, s * 0.142], [0.03, 0.03, 0.012], 0))
  // nothing of the head above the rim outside the helmet's skull
  holes.push(region('outsideHelm', HELM.o, 0.5, (x, y, z) => -keepIn(x, y, z, 0.012)))
  K.rigid('dMask', lowered(lean(meshOf(core, { h: 0.0046, holes, holeK: 0.018 }), 0.0055)))

  // lids of the same skin wrapping the eyeballs: a heavy upper lid drooping over the top of the eye, a thin lower one
  const lids: Part[] = []
  for (const e of EYES) {
    const u = perpTo([0, 1, 0], e.n)
    const R = EYE_R
    const rel = (x: number, y: number, z: number): V3 => [x - e.c[0], y - e.c[1], z - e.c[2]]
    const shell = region('lidShell', e.c, R + 0.02, (x, y, z) => {
      const d = Math.hypot(...rel(x, y, z))
      return Math.max(d - (R + 0.0075), R + 0.001 - d)
    })
    const front = (q: V3) => -0.2 * R - dot(q, e.n)
    // (the upper lid's edge tilts down toward the outer corner: a weary eye)
    const side = perpTo([0, 0, e.s], e.n)
    lids.push(within(shell, region('upper', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(LIDS.upper * R - dot(q, u) - 0.12 * dot(q, side), front(q)) })))
    lids.push(within(shell, region('lower', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(dot(q, u) - LIDS.lower * R, front(q)) })))
  }
  K.rigid('dLid', lowered(lean(meshOf(lids, { h: 0.0021 }), 0.005)))
  for (const e of EYES) K.rigid('dEye', lowered(placed(new THREE.SphereGeometry(EYE_R, 18, 12), e.c)))

  // ── grey hair spilling from under the helmet at the back and sides, in wavy locks ──
  const skull = unionOf('skull', SKULL())
  const SK = fieldOf(SKULL())
  const hairR = region('hairR', [0, 1.55, 0], 0.3, (x, y, z) => {
    const side = clamp01((Math.abs(z) - 0.07) / 0.04)
    const front = -0.015 + (0.05 + 0.5 * Math.max(0, y - 1.5)) * side
    const th = Math.atan2(z, -x)
    const bottom = 1.385 + 0.025 * (1 - Math.abs(Math.cos(th * 4.5))) + 0.07 * Math.max(0, Math.abs(th) - 1.15)
    return Math.max(bottom - y, x - front)
  })
  const shell = grown(skull, 0.017)
  const hair: Part[] = [{ ...shell, dist: (x, y, z) => smax(shell.dist(x, y, z), hairR.dist(x, y, z), 0.012) }]
  // (the locks: from under the rim round the back half, waving down and a little out)
  for (let i = 0; i < 9; i++) {
    const th = -1.72 + (3.44 * i) / 8 + 0.08 * Math.sin(i * 3.1)
    const dir: V3 = [-Math.cos(th), 0, Math.sin(th)]
    const pts: V3[] = []
    const radii: number[] = []
    const top = 1.66
    const bot = 1.378 + 0.06 * Math.max(0, Math.abs(th) - 1.0) + 0.012 * Math.sin(i * 2.7)
    for (let k = 0; k <= 6; k++) {
      const t = k / 6
      const y = top + (bot - top) * t
      const { p, n } = hitSurface(SK, add([HC[0] - 0.02, y, 0], dir, 0.5), scale(dir, -1))
      const tang = norm(cross([0, 1, 0], n))
      const wave = Math.sin(t * Math.PI * 1.8 + i * 1.3)
      pts.push(add(add(p, n, 0.012 + 0.012 * t), tang, 0.007 * wave))
      radii.push((0.019 - 0.008 * t * t) * (1 + 0.12 * Math.cos(t * 9 + i)))
    }
    hair.push(tube('lock', pts, radii, 0.012))
  }
  const hairKeep = region('hairKeep', HELM.o, 0.5, (x, y, z) => keepHair(x, y, z))
  K.rigid('dHair', lowered(lean(meshOf(hair.map((p) => within(p, hairKeep)), { h: 0.0046 }), 0.012)))

  // ── the grey carved on the face: drooping brows, the heavy moustache swept up, the long wavy beard ──
  const grey: Part[] = []
  for (const s of SIDES) {
    // bushy brows low on the ridge, drooping at the outer ends
    const bp = ([[1.645, 0.017], [1.652, 0.044], [1.649, 0.073], [1.636, 0.098], [1.615, 0.117]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.007).p)
    grey.push(tube('brow', bp, [0.009, 0.0135, 0.014, 0.012, 0.007], 0.01))
    // the moustache: heavy along the lip, drooping past the mouth's corners, then sweeping out and up
    const m = ([[1.457, 0.006], [1.447, 0.03], [1.432, 0.055]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.013).p)
    const e = m[2]!
    m.push(add(e, [-0.012, -0.008, s * 0.03]), add(e, [-0.028, 0.004, s * 0.064]), add(e, [-0.04, 0.026, s * 0.086]), add(e, [-0.048, 0.044, s * 0.082]), add(e, [-0.05, 0.05, s * 0.07]))
    grey.push(tube('moustache', m, [0.016, 0.025, 0.026, 0.022, 0.018, 0.014, 0.011, 0.007], 0.012))
  }
  // the beard: a carved mass over the jaw and chin, rising to the sideburns under the guards, locks hanging from it
  const jawU = unionOf('jawU', [...SKULL(), ...JAW()])
  const beardTop = (x: number, z: number) => 1.418 + 1.1 * Math.max(0, Math.abs(z) - 0.035) + 0.9 * Math.max(0, 0.07 - x)
  const baseR = region('beardR', [0.1, 1.4, 0], 0.22, (x, y, z) => Math.max(y - beardTop(x, z), -0.045 - x))
  const baseShell = grown(jawU, 0.015)
  grey.push({ ...baseShell, k: 0.012, dist: (x, y, z) => smax(smax(baseShell.dist(x, y, z) + 0.006 * clamp01((0.04 - x) / 0.06), baseR.dist(x, y, z), 0.016), keepHair(x, y, z), 0.004) })
  // (nine locks, each a chain of swelling lobes waving side to side and in and out, the middle ones longest, pointed)
  for (let i = 0; i < 9; i++) {
    const u = (i - 4) / 4
    const z0 = 0.09 * u
    const y0 = 1.398 + 0.045 * u * u
    const x0 = onFace(y0, z0, 0.006).p[0]
    const L = 0.3 - 0.13 * u * u + 0.02 * Math.sin(i * 2.3)
    const pts: V3[] = []
    const radii: number[] = []
    for (let k = 0; k <= 10; k++) {
      const t = k / 10
      const wave = Math.sin(t * Math.PI * 2.6 + i * 1.7)
      pts.push([x0 + 0.05 * t + 0.01 * Math.cos(t * Math.PI * 2.6 + i * 1.7), y0 - L * t, z0 * (1 - 0.55 * t) + 0.022 * wave * t])
      radii.push((0.025 + 0.004 * Math.cos(t * Math.PI * 5 + i)) * (1 - 0.72 * t ** 2))
    }
    grey.push(squashed(tube('lock', pts, radii, 0.006), pts[5]!, [1, 0, 0], 0.76))
  }
  K.rigid('dGrey', lowered(lean(meshOf(grey, { h: 0.0034 }), 0.0085)))
}

// ── the morion ───────────────────────────────────────────────────────────────────────────────────────────────────
function morion(K: Kit, ctx: Ctx) {
  for (const geo of [skullMesh(), combMesh(), beadMesh(), brimMesh(), ...SIDES.map(guardMesh)]) K.rigid('dHelmet', lowered(geo), ctx.hatBone)
  // a small faded plume from a socket at the crown, streaming back (the socket rides the helmet, the feathers the plume)
  const pv: V3 = [ctx.plumePivot[0], ctx.plumePivot[1] - DY, ctx.plumePivot[2]]
  const pq = toHelm(...pv)
  const up = norm(sub(fromHelm([pq[0], pq[1] + 1, pq[2]]), fromHelm(pq)))
  K.rigid('dHelmet', lowered(placed(new THREE.CylinderGeometry(0.0085, 0.011, 0.05, 12), add(pv, up, -0.018), up)), ctx.hatBone)
  const feathers: Part[] = []
  // (an ostrich plume: one broad curling feather arching back and drooping, a smaller one beside it)
  for (const [dz, len, lift, r] of [
    [0.004, 1, 1, 1],
    [-0.012, 0.72, 0.78, 0.8],
  ] as [number, number, number, number][]) {
    const L = (bx: number, by: number) => fromHelm([pq[0] + bx * len, pq[1] + 0.004 + by * lift, pq[2] + dz])
    const pts = [L(0, 0), L(-0.006, 0.04), L(-0.03, 0.078), L(-0.075, 0.092), L(-0.118, 0.074), L(-0.142, 0.04), L(-0.146, 0.012)]
    feathers.push(squashed(tube('feather', pts, [0.006, 0.012, 0.019, 0.022, 0.019, 0.013, 0.004].map((x) => x * r), 0.01), pts[3]!, [0, 0, 1], 0.42))
  }
  K.rigid('dPlume', lowered(lean(meshOf(feathers, { h: 0.0045 }), 0.005)), ctx.plumeBone)
}

type Kit = Parameters<QuijoteHead['build']>[0]
type Ctx = Parameters<QuijoteHead['build']>[1]

export const HEAD: QuijoteHead = {
  name: 'Caballero · dented film morion',
  build(K, ctx) {
    face(K)
    morion(K, ctx)
  },
}
