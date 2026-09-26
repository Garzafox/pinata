// PROTOTYPE — throwaway look test (see ../gente.ts): Sancho Panza (picked from three options: B · Gemelo). The twin
// figure from the carver who made the Don Quijote (../quijote/head.ts): the same craft and the same face language, cut short and round where
// Quijote is long and gaunt. A round head in angular chisel planes (full cheeks, jowls, a broad chin), a heavy carved
// brow, a short broad pyramid nose with its tip planed flat, painted outlined eyes that glance and blink, round rosy
// folk spots; carved black hair in grooved locks, a bushy drooping moustache in three strands a side and a SHORT black
// beard in grooved locks round the jaw. The chin and the beard hang on a 'jaw' bone hinged under the ears, as
// Quijote's do, so he chews what he eats (./b.pose.ts). A carved round straw hat with a painted band and a wooden spoon
// tucked in it; a loose cream shirt with rolled sleeves, a brown peasant jerkin laced over it, a faded red sash knotted
// at the right hip, slate breeches gathered below the knee, abarcas (rawhide sandals) with their cords wound up the
// shins, a woven wool alforja on a leather strap at the left hip, and a wedge of Manchego in his right fist.
//
// The head is carved in its own "natural" frame (as a round head should be), then mapped into the kit's coordinates by
// HS about HP, which undoes the stage's squat scale (SIZE): on the stage it stands round, not squashed. The paint maps
// back (./b.paint.ts), so the carving's grain, spots and eyes are painted in that natural frame. Node-safe (baked).
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import {
  BELLY,
  type BoneDef,
  CHEST,
  type Figure,
  HIPS,
  Kit,
  ARM,
  armParts,
  skin,
  NO_INFO,
  SIDES,
  TORSO,
  add,
  both,
  cross,
  cut,
  fieldWith,
  grown,
  handFrame,
  joints,
  legSkin,
  lerp3,
  meshOf,
  neckHole,
  norm,
  rbox,
  ringY,
  shoulders,
  side,
  sleeve,
  sleeveEnd,
  smax,
  sub,
  unionOf,
  within,
} from '../../humano/body'
import type { NoseSpec } from '../quijote/head'

// ── his size, and the head's frame ─────────────────────────────────────────────────────────────────────────────────
/** the stage's scale for him, [depth, height, width]: short and round beside the tall thin knight ([0.9, 1.12, 0.9]) */
export const SIZE: [number, number, number] = [1.1, 0.8, 1.12]
/** the head's pivot (under the jaw, on the neck): the natural frame and the kit's meet here */
export const HP: V3 = [0.03, 1.36, 0]
/** how big the head stands on the stage (× its natural size) */
const G = 0.98
/** natural → kit: the stage's scale undone, so on the stage the head is G × its natural self, round */
export const HS: V3 = [G / SIZE[0], G / SIZE[1], G / SIZE[2]]
/** and set down onto the shoulders (a short neck) */
export const DROP = 0.05
export const toKit = (q: V3): V3 => [HP[0] + (q[0] - HP[0]) * HS[0], HP[1] - DROP + (q[1] - HP[1]) * HS[1], HP[2] + (q[2] - HP[2]) * HS[2]]
function kitGeo(geo: THREE.BufferGeometry) {
  geo.translate(-HP[0], -HP[1], -HP[2])
  geo.scale(...HS)
  geo.translate(HP[0], HP[1] - DROP, HP[2])
  return geo
}

// ── numbers the paint (./b.paint.ts) and the clip (./b.pose.ts) read; the head's in its natural frame ────────────
export const EYE = { y: 1.552, z: 0.062, r: 0.034 }
/** the lids' edges, as a fraction of the eye's radius above (upper) and below (lower) its middle */
export const LIDS = { upper: 0.4, lower: -0.4 }
/** the rosy spots on the cheeks */
export const SPOT = { y: 1.49, z: 0.08, r: 0.028 }
/** the jaw's seam (under the moustache, rising to the hinge by the ears) and the mouth's cavity across it */
export const SEAM = { y: 1.42, back: -0.012, top: 1.472, over: 0.003 }
export const seamY = (x: number, z: number) => {
  const az = Math.abs(z)
  return Math.min(SEAM.top, SEAM.y + 0.5 * Math.max(0, az - 0.058) + 1.2 * Math.max(0, az - 0.1) + 0.25 * Math.max(0, 0.12 - x))
}
export const MOUTH = { c: [0.118, 1.422, 0] as V3, r: [0.034, 0.018, 0.042] as V3 }
/** the beard's locks round the jaw, and the hair's round the head (grooves by angle) */
export const BEARD_LOCKS = 16
export const HAIR_LOCKS = 11
/** the hat: its base centre (the hat bone's pivot), tilt (XYZ Euler: pushed back and cocked), crown and brim */
export const HAT = { c: [0.004, 1.624, 0] as V3, tilt: [0.07, 0, 0.1] as V3, crownR: 0.162, crownH: 0.14, brimR: 0.3 }
/** the jaw's hinge under the ears, and the hat's bone at its base (both children of 'head') */
export const JAW_BONE: BoneDef = { name: 'jaw', parent: 'head', pivot: toKit([0.0, 1.466, 0]) }
export const HAT_BONE: BoneDef = { name: 'hat', parent: 'head', pivot: toKit(HAT.c) }
/** the mouth's middle, between the lips (natural), for the clip to bring food to */
export const MOUTH_AT: V3 = [0.19, 1.42, 0]

// ── the body's numbers (kit frame) ───────────────────────────────────────────────────────────────────────────────
/** the sleeves are rolled to here (0…1 down the forearm) */
export const UNTIL = 0.3
/** the breeches' gathered hem */
export const HEM = 0.36
/** the sash: a band |dot(p − c, n)| < w round the waist, dipping under the belly in front */
export const WAIST = { c: [0, 0.8, 0] as V3, n: norm([0.22, 1, 0]), w: 0.042 }
/** the jerkin's front, laced across a V: open where |z| < open0 + open1·(openY − y), forward of x = 0.02 */
export const JERKIN = { open0: 0.018, open1: 0.26, openY: 1.24 }
/** the alforja's strap: over the right shoulder to the left hip */
export const STRAP = { c: [0, 1.0, 0] as V3, n: norm([0, 0.6, -0.8]), w: 0.019 }
/** the alforja, at the left hip toward the back */
export const BAG = { c: [-0.03, 0.63, -0.24] as V3, half: [0.085, 0.075, 0.03] as V3 }
/** a round belly, moderate, forward of the kit's own */
export const PAUNCH = (g = 0) => ellipsoid('paunch', [0.048, 0.9, 0], [0.145 + g, 0.155 + g, 0.165 + g], 0.08)
const torso = (g: number): Part[] => [CHEST(g + 0.008), BELLY(g + 0.018), PAUNCH(g), ...shoulders(g)]

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const perpTo = (hint: V3, axis: V3) => norm(sub(hint, scale(axis, dot(hint, axis))))
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number, k = 0): Part {
  return { name, k, bc, br, dist, info: NO_INFO }
}
function softWithin(part: Part, reg: Part, r: number): Part {
  return { ...part, dist: (x, y, z) => smax(part.dist(x, y, z), reg.dist(x, y, z), r) }
}
const band = (b: { c: V3; n: V3; w: number }) => region('band', b.c, 0.8, (x, y, z) => Math.abs((x - b.c[0]) * b.n[0] + (y - b.c[1]) * b.n[1] + (z - b.c[2]) * b.n[2]) - b.w)
/** thinned harder than Kit's own pass, for pieces whose detail is painted */
function lean(geo: THREE.BufferGeometry, error: number, normal = 1.8) {
  const out = simplifyMesh(geo, { error, weights: { normal } })
  geo.dispose()
  return out
}
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}
/** give `geo` the skin weights of the nearest vertex among `under` (a strap moving as one with the cloth it lies on) */
function copyWeights(geo: THREE.BufferGeometry, under: THREE.BufferGeometry[]) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const si = geo.attributes.skinIndex as THREE.BufferAttribute
  const sw = geo.attributes.skinWeight as THREE.BufferAttribute
  const src = under.map((g) => ({ p: g.attributes.position as THREE.BufferAttribute, i: g.attributes.skinIndex as THREE.BufferAttribute, w: g.attributes.skinWeight as THREE.BufferAttribute }))
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v)
    const y = pos.getY(v)
    const z = pos.getZ(v)
    let best = Infinity
    let bs = src[0]!
    let bu = 0
    for (const s of src)
      for (let u = 0; u < s.p.count; u++) {
        const d = (s.p.getX(u) - x) ** 2 + (s.p.getY(u) - y) ** 2 + (s.p.getZ(u) - z) ** 2
        if (d < best) {
          best = d
          bs = s
          bu = u
        }
      }
    for (let k = 0; k < 4; k++) {
      si.setComponent(v, k, bs.i.getComponent(bu, k))
      sw.setComponent(v, k, bs.w.getComponent(bu, k))
    }
  }
}

// ── the carved head (natural frame) ──────────────────────────────────────────────────────────────────────────────
/** the round head the planes are cut from: a round cranium, a broad full face, jowls, a strong round chin, apple cheeks */
const SKULL = () => [ellipsoid('skull', [0.015, 1.565, 0], [0.148, 0.152, 0.15], 0), ellipsoid('occiput', [-0.035, 1.56, 0], [0.138, 0.135, 0.142], 0.05)]
const JAWS = () => [
  ellipsoid('face', [0.07, 1.465, 0], [0.108, 0.112, 0.128], 0.06),
  ...SIDES.map((s) => ellipsoid('jowl', [0.04, 1.42, s * 0.09], [0.068, 0.058, 0.06], 0.04)),
  ellipsoid('chin', [0.128, 1.352, 0], [0.05, 0.046, 0.066], 0.04),
]
const CHEEKS = () => SIDES.map((s) => ellipsoid('cheek', [0.124, 1.49, s * 0.088], [0.056, 0.048, 0.056], 0.03))

/** the chisel planes, each placed `depth` into the smooth head along its normal, aimed through a point inside */
const FACETS: [V3, V3, number][] = [
  [[0.96, 0.28, 0], [0.02, 1.6, 0], 0.006],
  ...SIDES.flatMap((s): [V3, V3, number][] => [
    // the temple, the cheek's front and side planes, the jowl under the cheek, the jaw's side, the chin's corner
    [[0.45, 0.3, s * 0.84], [0.02, 1.6, 0], 0.011],
    [[0.84, 0.1, s * 0.54], [0.08, 1.49, s * 0.03], 0.009],
    [[0.28, 0.04, s * 0.96], [0.04, 1.49, 0], 0.011],
    [[0.55, -0.44, s * 0.71], [0.05, 1.42, 0], 0.011],
    [[0.05, -0.3, s * 0.95], [0.02, 1.42, 0], 0.008],
    [[0.72, -0.32, s * 0.62], [0.1, 1.36, 0], 0.007],
  ]),
  // the chin's front and underside
  [[0.97, -0.22, 0], [0.1, 1.355, 0], 0.005],
  [[0.36, -0.93, 0], [0.1, 1.36, 0], 0.006],
]
const FACET_K = 0.0045

let carvedMemo: Part | null = null
function carvedCore(): Part {
  if (carvedMemo) return carvedMemo
  const smooth = unionOf('smooth', [...SKULL(), ...JAWS(), ...CHEEKS()])
  const planes = FACETS.map(([d, aim, depth]) => {
    const n = norm(d)
    const { p } = hitSurface(smooth.dist, add(aim, n, 0.5), scale(n, -1))
    return [n, add(p, n, -depth)] as [V3, V3]
  })
  carvedMemo = {
    ...smooth,
    k: 0,
    dist(x, y, z) {
      let d = smooth.dist(x, y, z)
      for (const [n, p] of planes) d = smax(d, (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], FACET_K)
      return d
    },
  }
  return carvedMemo
}

/** the heavy carved brow over the sockets, cut flat underneath */
const BROW = (): Part => {
  const t = tube(
    'browRidge',
    [
      [0.108, 1.592, -0.112],
      [0.146, 1.6, -0.06],
      [0.156, 1.597, 0],
      [0.146, 1.6, 0.06],
      [0.108, 1.592, 0.112],
    ],
    [0.016, 0.021, 0.018, 0.021, 0.016],
    0.03,
  )
  const n = norm([0.25, -0.97, 0])
  return { ...t, dist: (x, y, z) => smax(t.dist(x, y, z), (x - 0.15) * n[0] + (y - 1.586) * n[1], 0.004) }
}

/** his nose: a short broad pyramid, the tip planed flat across (a snub), the underside cut clean */
const NOSE: NoseSpec = {
  ridge: [
    [0.158, 1.59],
    [0.226, 1.492],
  ],
  spread: [0.7, 0.9],
  round: 0.0025,
  tip: { at: [0.226, 1.492], r: 0 },
  under: [-0.2, -0.98],
  underK: 0.003,
  drop: 0,
  wing: [0.2, 1.478],
  front: { n: [1, -0.3], at: [0.221, 1.495], k: 0.004 },
  stacheDy: 0,
}

/** a carved nose from a NoseSpec: planed sides falling from the ridge's profile, cut under, the tip planed (after
 * Quijote's, ../../quijote/head.ts) */
function nose(spec: NoseSpec): Part {
  const P = spec.ridge
  const segs = P.slice(1).map((b, i) => {
    const a = P[i]!
    const d = [b[0] - a[0], b[1] - a[1]]
    const L = Math.hypot(d[0]!, d[1]!)
    return { a, t: [d[0]! / L, d[1]! / L], L }
  })
  const cum: number[] = [0]
  for (const g of segs) cum.push(cum[cum.length - 1]! + g.L)
  const under = norm([spec.under[0], spec.under[1], 0])
  const front = spec.front && { ...spec.front, n: norm([spec.front.n[0], spec.front.n[1], 0]) }
  const last = P[P.length - 1]!
  const U0: V3 = [last[0], last[1] - spec.drop, 0]
  const lo: V3 = [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), 0]
  const hi: V3 = [Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1])), 0]
  return region(
    'noseRidge',
    lerp3(lo, hi, 0.5),
    Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) / 2 + 0.08,
    (x, y, z) => {
      let best = Infinity
      let v = 0
      let sArc = 0
      let spread = spec.spread[0]!
      segs.forEach((g, i) => {
        const qx = x - g.a[0]
        const qy = y - g.a[1]
        const uRaw = qx * g.t[0]! + qy * g.t[1]!
        const u = Math.min(g.L, Math.max(0, uRaw))
        const dx = qx - g.t[0]! * u
        const dy = qy - g.t[1]! * u
        const dd = Math.hypot(dx, dy)
        if (dd < best) {
          best = dd
          const sd = dx * -g.t[1]! + dy * g.t[0]!
          v = sd >= 0 ? dd : -dd
          sArc = cum[i]! + (i === 0 ? uRaw : u)
          spread = spec.spread[i]! + (spec.spread[i + 1]! - spec.spread[i]!) * (u / g.L)
        }
      })
      const rw = Math.hypot(z, spec.round)
      let d = smax((spread * v + rw) / Math.hypot(spread, 1) - 0.004, (x - U0[0]) * under[0] + (y - U0[1]) * under[1], spec.underK ?? 0.012)
      if (front) d = smax(d, (x - front.at[0]) * front.n[0] + (y - front.at[1]) * front.n[1], front.k)
      d = smax(d, -sArc - 0.02, 0.01)
      d = smax(d, -v - 0.07, 0.01)
      return d
    },
    0.022,
  )
}

/**
 * One eyelid: the cap of a shell round an eyeball at c about `axis`, down to where the axis component is `edge`, the
 * part behind the ball left off, its edge rolled back in to the ball (after Quijote's). A uv'd grid, so Kit keeps it.
 */
function lidSheet(c: V3, axis: V3, fwd: V3, sd: V3, r: number, edge: number): THREE.BufferGeometry {
  const Ro = r + 0.0075
  const Ri = r + 0.001
  const th0 = Math.acos(edge)
  const ROWS = 5
  const RIM = 3
  const COLS = 12
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= ROWS + RIM; i++) {
    const rim = Math.max(0, i - ROWS) / RIM
    const th = i <= ROWS ? (th0 * i) / ROWS : th0 + 0.05 * Math.sin(Math.PI * rim)
    const rad = Ro - (Ro - Ri) * (0.5 - 0.5 * Math.cos(Math.PI * rim))
    const st = Math.max(1e-4, Math.sin(th))
    const phiMax = Math.acos(Math.min(1, Math.max(-1, -0.25 / st)))
    for (let j = 0; j <= COLS; j++) {
      const ph = phiMax * ((2 * j) / COLS - 1)
      const d = add(scale(axis, Math.cos(th)), add(scale(fwd, Math.cos(ph)), sd, Math.sin(ph)), Math.sin(th))
      pos.push(...add(c, d, rad))
      uv.push(j / COLS, i / (ROWS + RIM))
    }
  }
  for (let i = 0; i < ROWS + RIM; i++)
    for (let j = 0; j < COLS; j++) {
      const a = i * (COLS + 1) + j
      idx.push(a, a + COLS + 1, a + 1, a + 1, a + COLS + 1, a + COLS + 2)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, COLS + 1 + COLS / 2)
  const p0 = new THREE.Vector3().fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, COLS + 1 + COLS / 2).sub(new THREE.Vector3(...c))
  if (n0.dot(p0) < 0) {
    for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2]!, idx[k + 1]!]
    g.setIndex(idx)
    g.computeVertexNormals()
  }
  return g
}

export function hatMatrix() {
  return new THREE.Matrix4().compose(new THREE.Vector3(...HAT.c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...HAT.tilt)), new THREE.Vector3(1, 1, 1))
}
const HAT_INV = hatMatrix().invert()
const hv = new THREE.Vector3()
const hatLocal = (x: number, y: number, z: number) => hv.set(x, y, z).applyMatrix4(HAT_INV)

function head(K: Kit) {
  const core: Part[] = [carvedCore(), BROW(), nose(NOSE)]
  const PLAIN = fieldOf(core)
  const NO_NOSE = fieldOf([carvedCore(), BROW()])
  const onFace = (y: number, z: number, out = 0) => {
    const { p, n } = hitSurface(PLAIN, [0.6, y, z], [-1, 0, 0])
    return { p: add(p, n, out), n }
  }
  /** the face's surface round the head at height y, `deg` degrees from the front (+ to his right) */
  const onFaceAt = (y: number, deg: number, out = 0) => {
    const a = (deg * Math.PI) / 180
    const { p, n } = hitSurface(NO_NOSE, [0.03 + 0.6 * Math.cos(a), y, 0.6 * Math.sin(a)], [-Math.cos(a), 0, -Math.sin(a)], 0.6)
    return { p: add(p, n, out), n }
  }
  const EYES = SIDES.map((s) => {
    const { p, n } = onFace(EYE.y, s * EYE.z)
    const nn = norm([n[0] + 0.5, n[1] * 0.3, n[2]])
    return { s, p, n: nn, c: add(p, nn, -0.038) }
  })

  // ── the face: the carved block, brow, nose, ears; sockets carved; split at the jaw's seam ──
  for (const s of SIDES) core.push(squashed(ellipsoid('ear', [-0.004, 1.518, s * 0.152], [0.03, 0.05, 0.026], 0.015), [-0.004, 1.518, s * 0.152], [0, 0, 1], 0.8))
  const holes: Part[] = []
  for (const e of EYES) {
    const a2 = perpTo([0, 1, 0], e.n)
    holes.push(ellipsoid('socket', e.p, [0.046, 0.028, 0.042], 0, [e.n, a2, cross(e.n, a2)]))
  }
  for (const s of SIDES) holes.push(ellipsoid('cup', [0.008, 1.518, s * 0.17], [0.015, 0.031, 0.01], 0))
  holes.push(ellipsoid('mouth', MOUTH.c, MOUTH.r, 0))
  const faceF = fieldWith(core, holes, 0.014)
  const jawD = (x: number, y: number, z: number, over = 0) => Math.max(y - seamY(x, z) - over, SEAM.back - over - x)
  const all = unionOf('face', core)
  const upper: Part = { ...all, k: 0, dist: (x, y, z) => Math.max(faceF(x, y, z), -jawD(x, y, z)) }
  const lower: Part = { ...all, k: 0, dist: (x, y, z) => Math.max(faceF(x, y, z), jawD(x, y, z, SEAM.over)) }
  K.rigid('face', kitGeo(lean(meshOf([upper], { h: 0.0045 }), 0.0062)))
  K.rigid('face', kitGeo(lean(meshOf([lower], { h: 0.0045 }), 0.0062)), JAW_BONE.name)

  // carved lids round the eyeballs, heavy above, thin below
  for (const e of EYES) {
    const up = perpTo([0, 1, 0], e.n)
    const w = cross(e.n, up)
    for (const [sgn, edge] of [
      [1, LIDS.upper],
      [-1, -LIDS.lower],
    ] as [number, number][])
      K.rigid('lid', kitGeo(lidSheet(e.c, scale(up, sgn), e.n, scale(w, sgn), EYE.r, edge)))
  }
  for (const e of EYES) K.rigid('eye', kitGeo(placed(new THREE.SphereGeometry(EYE.r, 16, 11), e.c)))

  // ── the black carving: brows, the moustache's three strands a side ──
  const brows: Part[] = []
  for (const s of SIDES) {
    // thick brows arching up a little (a cheerful man's), on the brow ridge
    const bp = ([[1.604, 0.022], [1.615, 0.048], [1.619, 0.076], [1.612, 0.1], [1.598, 0.114]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.006).p)
    brows.push(squashed(tube('brow', bp, [0.011, 0.016, 0.017, 0.013, 0.007], 0.01), bp[2]!, [0, 1, 0], 0.72))
  }
  K.rigid('brow', kitGeo(lean(meshOf(brows, { h: 0.0034 }), 0.003)))
  const stache: Part[] = []
  for (const s of SIDES) {
    // bushy, from under the nose out and down over the mouth's corners (y, degrees round from the front, how far out)
    const path = ([
      [1.47, 2, 0.01],
      [1.467, 11, 0.013],
      [1.46, 20, 0.014],
      [1.45, 29, 0.013],
      [1.438, 36, 0.011],
      [1.426, 41, 0.008],
      [1.416, 43, 0.005],
    ] as [number, number, number][]).map(([y, deg, out]) => onFaceAt(y, s * deg, out))
    const radii = [0.012, 0.016, 0.017, 0.016, 0.013, 0.009, 0.005]
    for (const [off, rs] of [
      [0.0115, 0.74],
      [0.0, 0.92],
      [-0.0115, 0.8],
    ] as [number, number][]) {
      const pts = path.map(({ p, n }, i) => {
        const a = path[Math.max(0, i - 1)]!.p
        const b = path[Math.min(path.length - 1, i + 1)]!.p
        const across = norm(cross(norm(sub(b, a)), n))
        const g = 1 - (i / (path.length - 1)) ** 1.5
        return add(p, across, off * g * s)
      })
      stache.push(tube('strand', pts, radii.map((r) => r * rs), 0.002))
    }
  }
  K.rigid('stache', kitGeo(lean(meshOf(stache, { h: 0.0036 }), 0.003)))

  // ── the short black beard, on the jaw: a shell from the sideburns round the jaw, fuller at the chin, in grooved
  // locks running down ──
  const beardTop = (z: number) => 1.404 + 0.7 * Math.max(0, Math.abs(z) - 0.045) + 1.0 * Math.max(0, Math.abs(z) - 0.1)
  const beardR = region('beardR', [0.06, 1.42, 0], 0.26, (x, y, z) => Math.max(y - beardTop(z), -0.004 - x))
  const shell = grown(carvedCore(), 0.012)
  const beardBase: Part = { ...shell, k: 0, dist: (x, y, z) => smax(shell.dist(x, y, z) + 0.01 * Math.max(0, Math.min(1, (0.01 - x) / 0.04)), beardR.dist(x, y, z), 0.012) }
  // a short round tuft under the chin
  const tuft = softWithin(ellipsoid('tuft', [0.126, 1.34, 0], [0.052, 0.05, 0.07], 0.03), beardR, 0.012)
  const lockGroove = (x: number, y: number, z: number) => {
    const u = (Math.atan2(z, x - 0.02) * BEARD_LOCKS) / Math.PI + 0.22 * Math.sin(y * 90)
    return 0.004 * (1 - Math.sqrt(Math.abs(Math.cos(Math.PI * u))))
  }
  K.rigid('beard', kitGeo(lean(meshOf([beardBase, tuft], { h: 0.0045, holes: [ellipsoid('mouth', MOUTH.c, [MOUTH.r[0] + 0.012, MOUTH.r[1] + 0.006, MOUTH.r[2] + 0.012], 0)], bumps: lockGroove }), 0.016)), JAW_BONE.name)

  // ── the hair: black, grooved locks round the back and the sides, the sideburns down in front of the ears; all under
  // the hat's brim ──
  const skull = unionOf('skull', SKULL())
  const hairR = region('hairR', [0, 1.55, 0], 0.3, (x, y, z) => {
    const sideK = Math.min(1, Math.max(0, (Math.abs(z) - 0.08) / 0.04))
    const front = -0.018 + 0.058 * sideK * THREE.MathUtils.smoothstep(y, 1.462, 1.5)
    const th = Math.atan2(z, -x)
    const ss = THREE.MathUtils.smoothstep(Math.abs(th), 1.15, 1.45)
    const bottom = 1.378 + 0.022 * (1 - Math.abs(Math.cos(th * 4))) + 0.1 * ss
    return Math.max(bottom - y, x - front)
  })
  const hshell = grown(skull, 0.012)
  const hair: Part = { ...hshell, dist: (x, y, z) => smax(smax(hshell.dist(x, y, z), hairR.dist(x, y, z), 0.012), hatLocal(x, y, z).y - 0.02, 0.006) }
  const hairGroove = (x: number, y: number, z: number) => {
    const u = (Math.atan2(z, -x + 0.02) * HAIR_LOCKS) / Math.PI + 0.12 * Math.sin(y * 55)
    return 0.004 * (1 - Math.sqrt(Math.abs(Math.cos(Math.PI * u))))
  }
  K.rigid('hair', kitGeo(lean(meshOf([hair], { h: 0.0065, bumps: hairGroove }), 0.016)))

  hat(K)
}

// ── the hat: round, carved and painted like straw; a wooden spoon tucked in its band ───────────────────────────────
function hat(K: Kit) {
  const { crownR: R, crownH: H, brimR: B } = HAT
  // one closed profile, bottom to top (faces outward): under the brim out to the rolled edge, back over the brim, up
  // the crown's band and over its round top
  const prof: [number, number][] = [
    [R - 0.014, 0.0],
    [R + 0.006, -0.006],
    [0.22, -0.008],
    [B - 0.022, -0.002],
    [B - 0.004, 0.012],
    [B + 0.003, 0.024],
    [B - 0.008, 0.03],
    [B - 0.03, 0.014],
    [0.22, 0.008],
    [R + 0.012, 0.012],
    [R + 0.004, 0.02],
    [R, 0.058],
    [R - 0.008, 0.094],
    [R - 0.03, 0.122],
    [R - 0.07, H - 0.004],
    [0.0, H],
  ]
  const g = new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  )
  K.rigid('hat', kitGeo(g.applyMatrix4(hatMatrix())), HAT_BONE.name)

  // the spoon: tucked in the band at his front left, standing up and out, its bowl facing forward
  const a = (-38 * Math.PI) / 180
  const out: V3 = [Math.cos(a), 0, Math.sin(a)]
  const base = add([0, 0.034, 0], out, R + 0.008)
  const dir = norm(add(add([0, 1, 0], out, 0.3), [-1, 0, 0], 0.14))
  const face = perpTo(out, dir)
  const acrossS = cross(dir, face)
  const bowlC = add(base, dir, 0.17)
  const spoon: Part[] = [
    tube('handle', [add(base, dir, -0.035), add(base, dir, 0.06), add(base, dir, 0.13)], [0.01, 0.009, 0.011], 0.012),
    ellipsoid('bowl', bowlC, [0.042, 0.03, 0.013], 0.014, [dir, acrossS, face]),
  ]
  const hollow = ellipsoid('hollow', add(add(bowlC, face, 0.014), dir, 0.003), [0.034, 0.023, 0.012], 0, [dir, acrossS, face])
  const sp = meshOf(spoon, { h: 0.0026, holes: [hollow], holeK: 0.003 })
  K.rigid('spoon', kitGeo(lean(sp, 0.0015).applyMatrix4(hatMatrix())), HAT_BONE.name)
}

// ── the body and clothes (kit frame) ─────────────────────────────────────────────────────────────────────────────
const aboveWaist = (x: number, y: number, z: number) => (x - WAIST.c[0]) * WAIST.n[0] + (y - WAIST.c[1]) * WAIST.n[1] + (z - WAIST.c[2]) * WAIST.n[2]

/** bare skin where it shows (as Kit.bareArms / bareLegs: from just inside the cuff and the hem down), weighted on the
 * fine mesh, then thinned harder than Kit would (the toes keep their creases) */
function bareSkin(K: Kit) {
  const COVERED = 0.03
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, UNTIL)
    const arm = armParts(s).map((p) => cut(p, add(at, dir, -COVERED), scale(dir, -1)))
    K.pieces.push({ key: 'skin', geo: lean(skin(meshOf(arm, { h: 0.0055 }), ['chest', ...side(s, ...ARM)], false, 0.015), 0.005, 2.5) })
    const leg = legSkin(s).map((p) => cut(p, [0, HEM + COVERED, 0], [0, 1, 0]))
    K.pieces.push({ key: 'skin', geo: lean(skin(meshOf(leg, { h: 0.0033 }), side(s, 'shin', 'foot', 'toes'), false, 0.015), 0.003, 2.5) })
  }
  K.neck()
}

function clothes(K: Kit) {
  bareSkin(K)

  // the shirt: loose homespun over the belly, a soft round collar, tucked in under the sash
  const shirtU = unionOf('shirtU', [...torso(0.016), ringY('collar', [0.018, 1.245, 0], 0.064, 0.014, 0.012, 0.95)])
  const shirtGeo = K.cloth('shirt', lean(meshOf([within(shirtU, region('tuck', [0, 0.8, 0], 0.7, (x, y, z) => -aboveWaist(x, y, z) - 0.025))], { h: 0.0095, holes: [neckHole(1.27, 0.066)] }), 0.0058, 1.4), TORSO)
  // the sleeves on their own, full, rolled up below the elbow in a fat roll
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, UNTIL)
    const roll = tube('roll', [add(at, dir, -0.034), add(at, dir, 0.006)], [0.07, 0.068], 0.012)
    K.cloth('sleeve', lean(meshOf([sleeve(s, UNTIL, [0.062, 0.068, 0.064]), roll], { h: 0.0065 }), 0.0035), side(s, 'upperarm', 'forearm'))
  }

  // the jerkin: brown, grown from the shirt's own union (shoulders included), sleeveless, laced across a V in front,
  // its hem under the sash
  const jerkinU = unionOf('jerkinU', torso(0.029))
  const { open0, open1, openY } = JERKIN
  const armhole = (x: number, y: number, z: number) => {
    const q = [(x + 0.012) / 0.1, (y - 1.13) / 0.125, (Math.abs(z) - 0.222) / 0.072]
    return -(Math.hypot(q[0]!, q[1]!, q[2]!) - 1) * 0.072
  }
  const jerkinR = region('jerkin', [0, 1.0, 0], 0.7, (x, y, z) => Math.max(-aboveWaist(x, y, z) + 0.004, Math.min(open0 + open1 * Math.max(0, openY - y) - Math.abs(z), x - 0.02), armhole(x, y, z)))
  const jerkinGeo = K.cloth('jerkin', lean(meshOf([softWithin(jerkinU, jerkinR, 0.008)], { h: 0.0095, holes: [neckHole(1.27, 0.082)] }), 0.006), TORSO)

  // slate breeches in one piece: the hips and the belly's underside, full legs gathered below the knee; the legs
  // parted below the crotch (a small blend, narrowed across)
  const breeches: Part[] = [HIPS(0.034), within(PAUNCH(0.024), region('under', [0, 0.8, 0], 0.7, (x, y, z) => aboveWaist(x, y, z) - 0.03))]
  for (const s of SIDES) {
    const j = joints(s)
    const legC: V3 = [0, 0.56, s * 0.094]
    breeches.push(squashed(cut(tube('leg', [j.hip, j.knee, [0.004, HEM - 0.01, s * 0.1]], [0.1, 0.092, 0.076], 0.02), [0, HEM, 0], [0, -1, 0]), legC, [0, 0, 1], 0.86))
    breeches.push(ringY('cuff', [0.004, HEM + 0.014, s * 0.1], 0.064, 0.014, 0.014))
  }
  const breechGeo = K.cloth('breeches', lean(meshOf(breeches, { h: 0.0095 }), 0.0055), ['pelvis', 'spine', ...both('thigh', 'shin')])

  // the sash: wide, faded red, standing clear of the jerkin and the breeches, dipping under the belly in front;
  // knotted at the right hip with two short tails
  const under = unionOf('under', [...torso(0.029), HIPS(0.034), PAUNCH(0.026)])
  const sashBand = within(grown(under, 0.018), band(WAIST))
  const sashF = fieldWith([sashBand])
  const kd = norm([0.72, 0, 0.7])
  const kY = WAIST.c[1] - WAIST.n[0] * kd[0] * 0.2
  const k0 = hitSurface(sashF, [kd[0] * 0.6, kY, kd[2] * 0.6], [-kd[0], 0, -kd[2]])
  const knotC = add(k0.p, k0.n, 0.012)
  const across = norm([-kd[2], 0, kd[0]])
  const sash: Part[] = [sashBand, ellipsoid('knot', knotC, [0.03, 0.036, 0.028], 0.014, [across, [0, 1, 0], kd])]
  const hang = (dy: number, out: number, sw: number): V3 => add(add(add(knotC, [0, -dy, 0]), kd, out), across, sw)
  for (const t of [
    [add(knotC, across, 0.01), hang(0.08, 0.016, 0.022), hang(0.15, 0.024, 0.03)],
    [add(knotC, across, -0.01), hang(0.07, 0.014, -0.016), hang(0.12, 0.02, -0.022)],
  ] as V3[][])
    sash.push(squashed(tube('tail', t, [0.024, 0.03, 0.034], 0.012), t[1]!, kd, 0.36))
  const sashGeo = K.cloth('sash', lean(meshOf(sash, { h: 0.0095 }), 0.0062), [...TORSO])

  // the alforja's strap: leather, over the right shoulder, across chest and belly to the left hip, lying on whatever is
  // on top there; weighted like the cloth right under it, vertex by vertex, so it never bends apart from it
  const top = unionOf('top', [...torso(0.029), sashBand, HIPS(0.034)])
  const strapGeo = K.cloth('strap', lean(meshOf([within(grown(top, 0.008), band(STRAP))], { h: 0.0095 }), 0.007), [...TORSO])
  copyWeights(strapGeo, [jerkinGeo, shirtGeo, sashGeo, breechGeo])

  // the alforja: a woven wool bag, a flap with a fringe of tassels at the bottom, hanging at the left hip toward the back
  const bag = rbox('bag', BAG.c, BAG.half, 0.022, 0)
  const flap = within(grown(bag, 0.005), region('flap', BAG.c, 0.2, (x, y, z) => Math.max(BAG.c[1] - 0.016 - y + 0.028 * Math.abs(x - BAG.c[0]) / BAG.half[0], z - BAG.c[2] + 0.004)))
  // the strap's ends running down into its top corners
  const ends = [-1, 1].map((k) => squashed(tube('end', [[BAG.c[0] + k * 0.058, BAG.c[1] + BAG.half[1] - 0.012, BAG.c[2]], [BAG.c[0] + k * 0.03, BAG.c[1] + BAG.half[1] + 0.07, BAG.c[2] + 0.016]], [0.011, 0.011], 0.01), BAG.c, [0, 0, 1], 0.4))
  K.rigid('bag', lean(meshOf([bag, flap, ...ends], { h: 0.0055 }), 0.0032), 'pelvis')
  // (woollen pompoms, madroños, on short cords along its bottom edge)
  const tassels: Part[] = [-0.055, -0.018, 0.018, 0.055].flatMap((dx, i) => {
    const t0: V3 = [BAG.c[0] + dx, BAG.c[1] - BAG.half[1] + 0.008, BAG.c[2] - 0.004]
    const ball = add(t0, [0, -0.026 - 0.006 * (i % 2), 0])
    return [tube('cord', [t0, ball], [0.003, 0.003], 0.004), ellipsoid('pompom', ball, [0.013, 0.012, 0.013], 0.006)]
  })
  K.rigid('tassel', lean(meshOf(tassels, { h: 0.003 }), 0.0012), 'pelvis')

  // abarcas: a rawhide sole following the foot, a band over the toes, cords crossing over the instep and round the ankle
  for (const s of SIDES) {
    const z = s * 0.1
    const foot = unionOf('foot', legSkin(s))
    const on = (p: Part) => within(grown(foot, 0.004), p)
    const sole = within(grown(foot, 0.013), rbox('slab', [0.04, 0.003, z], [0.3, 0.011, 0.2], 0.004, 0))
    K.cloth('sole', lean(meshOf([sole], { h: 0.006 }), 0.004), side(s, 'foot', 'toes'))
    const lim = (p: Part, lo: V3, hi: V3) => within(p, rbox('lim', lerp3(lo, hi, 0.5), scale(sub(hi, lo), 0.5), 0.003, 0))
    const cords: Part[] = [
      on(lim(band({ c: [0.086, 0, z], n: [1, 0, 0], w: 0.009 }), [0.06, 0.012, z - 0.1], [0.12, 0.09, z + 0.1])),
      ...[1, -1].map((k) => on(lim(band({ c: [0.035, 0, z], n: norm([1, 0, k]), w: 0.006 }), [-0.02, 0.02, z - 0.1], [0.09, 0.12, z + 0.1]))),
      on(lim(band({ c: [0, 0.118, 0], n: [0, 1, 0], w: 0.007 }), [-0.12, 0.09, z - 0.1], [0.12, 0.15, z + 0.1])),
    ]
    K.cloth('sandal', lean(meshOf(cords, { h: 0.006 }), 0.0055, 1.0), side(s, 'shin', 'foot', 'toes'))
  }
}

// ── a wedge of Manchego in the right fist ────────────────────────────────────────────────────────────────────────
const HR = handFrame(1)
/**
 * The wedge: a sector of the round cheese, its rind end in the fist (between palm and fingers, the flat faces squeezed),
 * its point out past the thumb. apex: the point; a: the way it points; u: across its thickness; s: across its width
 */
export const CHEESE = (() => {
  const grip = add(add(HR.c, HR.e1, 0.042), HR.e3, 0.05)
  const a = norm(add(HR.e2, HR.e1, -0.18))
  const u = perpTo(HR.e3, a)
  const s = norm(cross(a, u))
  const R = 0.15
  return { grip, a, u, s, R, h: 0.03, th: 0.26, apex: add(grip, a, R - 0.035) }
})()
export const BITES: V3[] = [add(add(CHEESE.apex, CHEESE.a, 0.004), CHEESE.s, 0.014), add(add(CHEESE.apex, CHEESE.a, -0.006), CHEESE.s, -0.016)]
export const BITE_R = 0.026

function cheese(K: Kit) {
  const { a, u, s, R, h, th, apex } = CHEESE
  const wedge = region('wedge', add(apex, a, -R / 2), R, (x, y, z) => {
    const q: V3 = [x - apex[0], y - apex[1], z - apex[2]]
    const al = dot(q, a)
    const v = dot(q, s)
    const w = dot(q, u)
    const d = smax(Math.hypot(al, v) - R, Math.abs(w) - h, 0.004)
    return smax(d, Math.abs(v) * Math.cos(th) + al * Math.sin(th), 0.003)
  })
  const bites = BITES.map((b) => ellipsoid('bite', b, [BITE_R, BITE_R, BITE_R], 0))
  K.rigid('cheese', lean(meshOf([wedge], { h: 0.0032, holes: bites, holeK: 0.003 }), 0.0012), 'handR')
}

export function buildSancho(): Figure<string> {
  const K = new Kit([JAW_BONE, HAT_BONE])
  clothes(K)
  head(K)
  cheese(K)
  return K.done('sancho')
}
