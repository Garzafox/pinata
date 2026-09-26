// PROTOTYPE — throwaway look test (see ../gente.ts): Background medieval guard 1 (a background character; first built as
// Sancho option D · Escudero, Don Quijote's squire, a matched pair with his knight: the same carved and painted wooden folk figure (like Guanajuato's Quixote
// carvings), the same craft on a round honest face. The head is cut in soft angular planes (a round skull, full jowls,
// apple cheeks, a short broad carved nose with a faceted tip, a carved brow), painted eyes with a thin black outline
// that glance and blink, round rosy folk spots, a dark moustache in grooved carved strands drooping to the corners, and
// a short dark beard trimmed round the jaw. The chin and beard hang on a 'jaw' bone (hinged under the ears, as
// Quijote's), so he bites and chews. A small dented kettle hat (capacete) of punched tin, a humbler echo of
// Mambrino's basin, rides a 'cap' bone, his hair tucked under it. Short and round (./d.pose.ts SIZE): the head is
// designed in the proportions it will show at and mapped into the kit's frame (toKit), so the stage's squat scale
// gives it back round. Clothes in Quijote's palette: separate slate sleeves with white linen cuffs, a padded leather
// jerkin quilted like Quijote's doublet over a moderate paunch, a plain white falling collar, a belt with a tin
// buckle, paned slate-and-ochre breeches (fewer, wider panes than his master's), oatmeal hose, short turned-cuff
// boots; a leather alforja slung from the right shoulder to the left hip, a punched-tin canteen at the right hip; a
// half loaf of country bread, already bitten, in his right fist. Built on the humans' body kit (../../../humano/body.ts,
// docs/pinata-humans.md). Node-safe: baked on the dev server.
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
  NO_INFO,
  SIDES,
  TORSO,
  ARM,
  add,
  armParts,
  both,
  cross,
  cut,
  fieldWith,
  grown,
  handFrame,
  joints,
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

// ── the figure's scale, and the head's frame ─────────────────────────────────────────────────────────────────────
/** the stage's scale for him, [depth, height, width]: short and round (read by ./d.pose.ts) */
export const SIZE: V3 = [1.1, 0.84, 1.12]
/**
 * The head is designed in the proportions it shows at (round), about H0 (the head bone's pivot), and mapped into the
 * kit's frame by the inverse of SIZE, so the stage's scale gives it back as designed. The paint maps back (dsg).
 */
export const H0: V3 = [0.012, 1.38, 0]
/** and set down onto the shoulders by this much (kit units): a short thick neck */
export const HEAD_DROP = 0.045
export const toKit = (q: V3): V3 => [H0[0] + (q[0] - H0[0]) / SIZE[0], H0[1] - HEAD_DROP + (q[1] - H0[1]) / SIZE[1], H0[2] + (q[2] - H0[2]) / SIZE[2]]
const HEAD_M = new THREE.Matrix4()
  .makeTranslation(H0[0], H0[1] - HEAD_DROP, H0[2])
  .multiply(new THREE.Matrix4().makeScale(1 / SIZE[0], 1 / SIZE[1], 1 / SIZE[2]))
  .multiply(new THREE.Matrix4().makeTranslation(-H0[0], -H0[1], -H0[2]))
/** a head piece built in the design frame, into the kit's */
const kitted = (geo: THREE.BufferGeometry) => {
  geo.applyMatrix4(HEAD_M)
  if (!geo.attributes.uv) geo.computeVertexNormals()
  return geo
}

// ── numbers the paint (./d.paint.ts) and the clip (./d.pose.ts) read; the head's in the design frame ───────────────
export const EYE = { y: 1.542, z: 0.057, r: 0.032 }
/** the lids' edges, as a fraction of the eye's radius above (upper) and below (lower) its middle */
export const LIDS = { upper: 0.32, lower: -0.52 }
/** the rosy spots on the cheeks */
export const ROSY = { y: 1.486, z: 0.083, r: 0.021 }
/**
 * The carved jaw: everything of the face under the seam, in front of x = JAW_CUT.back, hangs on the jaw bone with the
 * chin and the beard. The seam runs along the mouth in front, rising toward the sides and the back, never above the
 * hinge (JAW_PIVOT) under the ears
 */
export const JAW_CUT = { y: 1.438, back: -0.02, top: 1.492, over: 0.003 }
export const jawSeam = (x: number, z: number) => {
  // (by the angle round the face from the front: it stays under the moustache and the beard's top edge)
  const t = Math.min(1, Math.max(0, (Math.abs(Math.atan2(z, x - 0.02)) - 0.3) / 0.9))
  return Math.min(JAW_CUT.top, JAW_CUT.y + 0.06 * t * t * (3 - 2 * t))
}
export const JAW_PIVOT: V3 = [0.0, 1.495, 0]
/** the mouth's cavity behind the lips, across the seam (painted near-black) */
export const MOUTH = { c: [0.128, 1.438, 0] as V3, r: [0.042, 0.02, 0.046] as V3 }
/** where the bread goes in: the front of the parted lips (design frame) */
export const LIPS: V3 = [0.176, 1.434, 0]
/** the kettle hat: its base centre (the cap bone's pivot), tilt (XYZ Euler), bowl radius and height, brim */
export const CAP = { c: [0.014, 1.614, 0] as V3, tilt: [0, 0, 0.1] as V3, bowlR: 0.134, bowlH: 0.1, sz: 0.97, brimR: 0.176, drop: 0.026 }
/** the dent knocked into the hat: its direction in the hat's frame (from the axis), height, size, depth */
export const DENT = { a: -0.7, y: 0.06, r: 0.045, depth: 0.018 }

export const JAW_BONE: BoneDef = { name: 'jaw', parent: 'head', pivot: toKit(JAW_PIVOT) }
export const CAP_BONE: BoneDef = { name: 'cap', parent: 'head', pivot: toKit(CAP.c) }

// the body's (kit frame)
/** the sleeves end this far down the forearm (0…1), the linen cuffs just past it */
export const UNTIL = 0.86
/** the moderate paunch, grown into every layer over it */
export const PAUNCH = (g = 0) => ellipsoid('paunch', [0.042, 0.885, 0], [0.14 + g, 0.15 + g, 0.158 + g], 0.08)
/** the jerkin: its thickness, and its hem (a plane, lower in front under the belly) */
export const JG = 0.02
export const HEM = { c: [0, 0.735, 0] as V3, n: norm([0.25, 1, 0]) }
/** the belt, a band (|dot(p − c, n)| < w), and the alforja's strap, a band over the right shoulder to the left hip */
export const BELT = { c: [0, 0.795, 0] as V3, n: norm([0.25, 1, 0]), w: 0.022 }
export const SLING = { c: [0, 1.0, -0.042] as V3, n: norm([0, 0.529, -0.849]), w: 0.019 }
/** the breeches' hem (just below the knee), their panes round each leg (even), the hose, the boots' tops */
export const BREECH_HEM = 0.4
export const PANES = 6
export const BOOT_TOP = 0.2
/** the alforja at the left hip, the canteen at the right (its face looks out, ±z) */
export const BAG = { c: [-0.012, 0.645, -0.246] as V3, half: [0.072, 0.064, 0.022] as V3 }
export const CANTEEN = { c: [-0.07, 0.645, 0.252] as V3, r: 0.062, t: 0.021 }

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const perpTo = (hint: V3, axis: V3) => norm(sub(hint, scale(axis, dot(hint, axis))))
const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number, k = 0): Part {
  return { name, k, bc, br, dist, info: NO_INFO }
}
function softWithin(part: Part, reg: Part, r: number): Part {
  return { ...part, dist: (x, y, z) => smax(part.dist(x, y, z), reg.dist(x, y, z), r) }
}
const band = (b: { c: V3; n: V3; w: number }) => region('band', b.c, 0.8, (x, y, z) => Math.abs((x - b.c[0]) * b.n[0] + (y - b.c[1]) * b.n[1] + (z - b.c[2]) * b.n[2]) - b.w)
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
/** give `geo` the skin weights of the nearest vertex of the meshes under it (so it moves as one with them) */
function weightsFrom(geo: THREE.BufferGeometry, under: THREE.BufferGeometry[]) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const si = geo.attributes.skinIndex as THREE.BufferAttribute
  const sw = geo.attributes.skinWeight as THREE.BufferAttribute
  const src = under.map((g) => ({ p: g.attributes.position as THREE.BufferAttribute, i: g.attributes.skinIndex as THREE.BufferAttribute, w: g.attributes.skinWeight as THREE.BufferAttribute }))
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v)
    const y = pos.getY(v)
    const z = pos.getZ(v)
    let best = Infinity
    let from = src[0]!
    let at = 0
    for (const s of src)
      for (let u = 0; u < s.p.count; u++) {
        const d = (s.p.getX(u) - x) ** 2 + (s.p.getY(u) - y) ** 2 + (s.p.getZ(u) - z) ** 2
        if (d < best) {
          best = d
          from = s
          at = u
        }
      }
    for (let k = 0; k < 4; k++) {
      si.setComponent(v, k, from.i.getComponent(at, k))
      sw.setComponent(v, k, from.w.getComponent(at, k))
    }
  }
  si.needsUpdate = true
  sw.needsUpdate = true
}

/**
 * One eyelid (after Quijote's, ../../quijote/head.ts): the cap of a shell round an eyeball at c about `axis`, down to
 * where the axis component of the direction is `edge`, the part behind the ball left off, its edge rolled back in.
 * A uv'd grid, so Kit leaves it as built.
 */
function lidSheet(c: V3, axis: V3, fwd: V3, sideDir: V3, r: number, edge: number): THREE.BufferGeometry {
  const Ro = r + 0.0065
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
      const d = add(scale(axis, Math.cos(th)), add(scale(fwd, Math.cos(ph)), sideDir, Math.sin(ph)), Math.sin(th))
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

// ── the kettle hat's frame ───────────────────────────────────────────────────────────────────────────────────────
export function capMatrix() {
  return new THREE.Matrix4().compose(new THREE.Vector3(...CAP.c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...CAP.tilt)), new THREE.Vector3(1, 1, 1))
}
const CAP_INV = capMatrix().invert()
const cv = new THREE.Vector3()
const capLocal = (x: number, y: number, z: number) => cv.set(x, y, z).applyMatrix4(CAP_INV)
/** negative where the head may stay: below the hat's base, or inside the bowl a little in from its wall */
function keepInCap(x: number, y: number, z: number) {
  const q = capLocal(x, y, z)
  const h = CAP.bowlH - 0.014
  const rin = (CAP.bowlR - 0.012) * Math.sqrt(Math.max(0, 1 - (Math.max(0, q.y) / h) ** 2))
  return Math.min(q.y + 0.006, Math.hypot(q.x, q.z / CAP.sz) - rin)
}

// ── the carved head (design frame) ───────────────────────────────────────────────────────────────────────────────
/** the round head the planes are cut from: a round skull, full jowls (wider than the skull), apple cheeks, a chin */
const SKULL = () => [
  ellipsoid('skull', [0.02, 1.556, 0], [0.14, 0.136, 0.134], 0),
  ellipsoid('occiput', [-0.03, 1.55, 0], [0.12, 0.12, 0.124], 0.05),
  // down the nape to the neck
  ellipsoid('nape', [-0.03, 1.455, 0], [0.085, 0.075, 0.09], 0.04),
]
const JOWLS = () => [
  ellipsoid('jowls', [0.05, 1.462, 0], [0.122, 0.112, 0.146], 0.06),
  ellipsoid('chin', [0.128, 1.378, 0], [0.046, 0.04, 0.062], 0.04),
]
const CHEEKS = () => SIDES.map((s) => ellipsoid('cheek', [0.116, 1.488, s * 0.074], [0.05, 0.044, 0.05], 0.03))

function plane(n: V3, p: V3): [V3, V3] {
  return [norm(n), p]
}
/** the chisel planes (normal, a point): broad and few, a round face cut in soft facets */
const PLANES: [V3, V3][] = [
  plane([0.95, 0.3, 0], [0.152, 1.62, 0]),
  ...SIDES.flatMap((s) => [
    // temples
    plane([0.5, 0.28, s * 0.82], [0.1, 1.615, s * 0.098]),
    // the cheeks' front, the cheeks' side
    plane([0.86, -0.04, s * 0.5], [0.158, 1.49, s * 0.074]),
    plane([0.3, 0.02, s * 0.95], [0.07, 1.48, s * 0.142]),
    // the jowls' lower plane, the jaw's underside
    plane([0.55, -0.4, s * 0.73], [0.12, 1.41, s * 0.088]),
    plane([0.08, -0.55, s * 0.83], [0.04, 1.385, s * 0.104]),
  ]),
  // the chin's front and underside
  plane([0.97, -0.22, 0], [0.172, 1.37, 0]),
  plane([0.35, -0.94, 0], [0.13, 1.338, 0]),
]
const FACET_K = 0.006

function carvedCore(): Part {
  const smooth = unionOf('smooth', [...SKULL(), ...JOWLS(), ...CHEEKS()])
  return {
    ...smooth,
    k: 0,
    dist(x, y, z) {
      let d = smooth.dist(x, y, z)
      for (const [n, p] of PLANES) d = smax(d, (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], FACET_K)
      return d
    },
  }
}

/** the carved brow ridge over the sockets, cut flat underneath */
const BROW = (): Part => {
  const t = tube(
    'browRidge',
    [
      [0.118, 1.576, -0.108],
      [0.15, 1.585, -0.058],
      [0.16, 1.582, 0],
      [0.15, 1.585, 0.058],
      [0.118, 1.576, 0.108],
    ],
    [0.014, 0.019, 0.016, 0.019, 0.014],
    0.028,
  )
  const n = norm([0.25, -0.97, 0])
  return { ...t, dist: (x, y, z) => smax(t.dist(x, y, z), (x - 0.152) * n[0] + (y - 1.572) * n[1], 0.004) }
}

/** the nose: short and broad, its ridge a carved wedge, a round tip cut in facets, small carved wings */
const NOSE_ROOT: [number, number] = [0.15, 1.578]
const NOSE_TIP: [number, number] = [0.214, 1.49]
function noseParts(): Part[] {
  const [ax, ay] = NOSE_ROOT
  const tx0 = NOSE_TIP[0] - ax
  const ty0 = NOSE_TIP[1] - ay
  const L = Math.hypot(tx0, ty0)
  const tx = tx0 / L
  const ty = ty0 / L
  const under = norm([-0.28, -0.96, 0])
  const U0: V3 = [NOSE_TIP[0], NOSE_TIP[1] - 0.01, 0]
  const ridge = region(
    'noseRidge',
    [0.18, 1.535, 0],
    0.12,
    (x, y, z) => {
      const qx = x - ax
      const qy = y - ay
      const u = qx * tx + qy * ty
      const uc = Math.min(L, Math.max(0, u))
      const dx = qx - tx * uc
      const dy = qy - ty * uc
      const dd = Math.hypot(dx, dy)
      const v = dx * -ty + dy * tx >= 0 ? dd : -dd
      const spread = 0.8 + 0.35 * (uc / L)
      const sides = (spread * v + Math.hypot(z, 0.003)) / Math.hypot(spread, 1) - 0.004
      let d = smax(sides, (x - U0[0]) * under[0] + (y - U0[1]) * under[1], 0.006)
      d = smax(d, -u - 0.02, 0.01)
      d = smax(d, -v - 0.07, 0.01)
      return d
    },
    0.022,
  )
  // the round tip, cut in facets: a front plane, two side planes, the underside
  const tip = ellipsoid('noseTip', [0.206, 1.492, 0], [0.03, 0.028, 0.033], 0)
  const tipPlanes: [V3, V3][] = [plane([0.95, -0.12, 0], [0.231, 1.492, 0]), ...SIDES.map((s) => plane([0.5, -0.05, s * 0.86], [0.212, 1.492, s * 0.023])), plane([0.15, -0.99, 0], [0.206, 1.469, 0])]
  const tipCut: Part = {
    ...tip,
    k: 0.014,
    dist(x, y, z) {
      let d = tip.dist(x, y, z)
      for (const [n, p] of tipPlanes) d = smax(d, (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], 0.003)
      return d
    },
  }
  const wings = SIDES.map((s) => ellipsoid('noseWing', [0.188, 1.478, s * 0.029], [0.022, 0.017, 0.018], 0.016))
  return [ridge, tipCut, ...wings]
}

const FACE_PARTS = () => [carvedCore(), BROW(), ...noseParts()]

function head(K: Kit) {
  const PLAIN = fieldOf(FACE_PARTS())
  // the face without the nose, to lay the moustache on the lip
  const NO_NOSE = fieldOf([carvedCore(), BROW()])
  const onFace = (y: number, z: number, out = 0) => {
    const { p, n } = hitSurface(PLAIN, [0.6, y, z], [-1, 0, 0])
    return { p: add(p, n, out), n }
  }
  const onFaceAt = (y: number, deg: number, out = 0, f = NO_NOSE) => {
    const a = (deg * Math.PI) / 180
    const { p, n } = hitSurface(f, [0.03 + 0.6 * Math.cos(a), y, 0.6 * Math.sin(a)], [-Math.cos(a), 0, -Math.sin(a)], 0.6)
    return { p: add(p, n, out), n }
  }
  const EYES = SIDES.map((s) => {
    const { p, n } = onFace(EYE.y, s * EYE.z)
    const nn = norm([n[0] + 0.6, n[1] * 0.3, n[2]])
    return { s, p, n: nn, c: add(p, nn, -0.033) }
  })

  // ── the face: the carved block, the brow, the nose, the ears; sockets carved out; split at the jaw's seam ──
  const core: Part[] = FACE_PARTS()
  for (const s of SIDES) core.push(squashed(ellipsoid('ear', [0.004, 1.5, s * 0.152], [0.03, 0.048, 0.026], 0.012), [0.004, 1.5, s * 0.152], [0, 0, 1], 0.72))
  const holes: Part[] = []
  for (const e of EYES) {
    const a2 = perpTo([0, 1, 0], e.n)
    holes.push(ellipsoid('socket', e.p, [0.04, 0.024, 0.038], 0, [e.n, a2, cross(e.n, a2)]))
  }
  for (const s of SIDES) holes.push(ellipsoid('cup', [0.012, 1.5, s * 0.171], [0.015, 0.03, 0.008], 0))
  holes.push(region('outsideCap', CAP.c, 0.5, (x, y, z) => -keepInCap(x, y, z)))
  holes.push(ellipsoid('mouth', MOUTH.c, MOUTH.r, 0))
  const faceF = fieldWith(core, holes, 0.012)
  const jawD = (x: number, y: number, z: number, over = 0) => Math.max(y - jawSeam(x, z) - over, JAW_CUT.back - over - x)
  const all = unionOf('face', core)
  const upper: Part = { ...all, k: 0, dist: (x, y, z) => Math.max(faceF(x, y, z), -jawD(x, y, z)) }
  const lower: Part = { ...all, k: 0, dist: (x, y, z) => Math.max(faceF(x, y, z), jawD(x, y, z, JAW_CUT.over)) }
  K.rigid('dMask', lean(kitted(meshOf([upper], { h: 0.0045 })), 0.006, 1.5))
  K.rigid('dMask', lean(kitted(meshOf([lower], { h: 0.0045 })), 0.006, 1.5), JAW_BONE.name)

  // carved lids round the eyeballs, a heavy upper and a thin lower one
  for (const e of EYES) {
    const up = perpTo([0, 1, 0], e.n)
    const w = cross(e.n, up)
    for (const [sgn, edge] of [
      [1, LIDS.upper],
      [-1, -LIDS.lower],
    ] as [number, number][])
      // (keyed with the mask: painted with its own material, so they share its mesh and draw call)
      K.rigid('dMask', kitted(lidSheet(e.c, scale(up, sgn), e.n, scale(w, sgn), EYE.r, edge)))
  }
  for (const e of EYES) K.rigid('dEye', kitted(placed(new THREE.SphereGeometry(EYE.r, 14, 10), e.c)))

  // ── the dark carving: brows, the moustache in strands, the short beard in grooved locks, the hair under the hat ──
  const brows: Part[] = []
  for (const s of SIDES) {
    // thick brows, a little arched (a kindly look), on the brow ridge
    const bp = ([[1.588, 0.018], [1.6, 0.044], [1.604, 0.072], [1.596, 0.098], [1.582, 0.112]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.005).p)
    brows.push(squashed(tube('brow', bp, [0.01, 0.015, 0.015, 0.012, 0.006], 0.01), bp[2]!, [0, 1, 0], 0.72))
  }
  K.rigid('dBrow', lean(kitted(meshOf(brows, { h: 0.0034 })), 0.0036, 1.5))

  // the moustache: a full, drooping one, three strands a side from under the nose out over the mouth's corners
  const stache: Part[] = []
  for (const s of SIDES) {
    const path = ([
      [1.462, 3, 0.009],
      [1.457, 12, 0.011],
      [1.449, 21, 0.012],
      [1.438, 30, 0.011],
      [1.425, 38, 0.009],
      [1.414, 43, 0.007],
      [1.406, 46, 0.004],
    ] as [number, number, number][]).map(([y, deg, out]) => onFaceAt(y, s * deg, out))
    const radii = [0.009, 0.013, 0.014, 0.013, 0.011, 0.008, 0.004]
    for (const [off, rs] of [
      [0.008, 0.8],
      [0.0, 1.0],
      [-0.008, 0.82],
    ] as [number, number][]) {
      const pts = path.map(({ p, n }, i) => {
        const a = path[Math.max(0, i - 1)]!.p
        const b = path[Math.min(path.length - 1, i + 1)]!.p
        const across = norm(cross(norm(sub(b, a)), n))
        const g = 1 - (i / (path.length - 1)) ** 1.5
        return add(p, across, off * g * s)
      })
      stache.push(tube('strand', pts, radii.map((r) => r * rs), 0.005))
    }
  }
  // (keyed with the brows: the same dark paint, one mesh and one draw call)
  K.rigid('dBrow', lean(kitted(meshOf(stache, { h: 0.0034 })), 0.0036, 1.5))

  // the beard: short and full, trimmed round the jaw from the sideburns to a rounded chin, grooved in locks running
  // down; split at the seam (the sideburns on the head, the rest on the jaw)
  const jawU = unionOf('jawU', [...JOWLS(), ...CHEEKS()])
  const beardTop = (x: number, z: number) => {
    const th = Math.abs(Math.atan2(z, x - 0.02))
    return 1.418 + 0.118 * sstep(0.2, 1.1, th)
  }
  const beardR = region('beardR', [0.06, 1.44, 0], 0.25, (x, y, z) => Math.max(y - beardTop(x, z), (Math.abs(Math.atan2(z, x - 0.02)) - 1.42) * 0.15))
  const shell = grown(jawU, 0.014)
  const beardBase = softWithin(shell, beardR, 0.012)
  const chinTuft = ellipsoid('tuft', [0.122, 1.35, 0], [0.056, 0.046, 0.074], 0.03)
  const beardLocks = (x: number, y: number, z: number) => {
    const th = Math.atan2(z, x - 0.02)
    const u = th * 9 + 0.35 * Math.sin(y * 70)
    return 0.0045 * (1 - Math.sqrt(Math.abs(Math.cos(Math.PI * u))))
  }
  const beardAll: Part = { ...unionOf('beard', [beardBase, softWithin(chinTuft, beardR, 0.01)]), k: 0 }
  const beardF = fieldWith([beardAll], [ellipsoid('mouth', MOUTH.c, MOUTH.r, 0)], 0.006, beardLocks)
  const bUp: Part = { ...beardAll, dist: (x, y, z) => Math.max(beardF(x, y, z), -jawD(x, y, z)) }
  const bLo: Part = { ...beardAll, dist: (x, y, z) => Math.max(beardF(x, y, z), jawD(x, y, z, JAW_CUT.over)) }
  K.rigid('dBeard', lean(kitted(meshOf([bUp], { h: 0.005 })), 0.017, 1.3))
  K.rigid('dBeard', lean(kitted(meshOf([bLo], { h: 0.005 })), 0.017, 1.3), JAW_BONE.name)

  // the hair: dark, in grooved locks round the back and over the ears, tucked up under the hat
  // (grown from the whole head, jowls included, round the back and the sides down to the nape, just behind the
  // beard; the ears come out through it)
  const skull = unionOf('skull', [...SKULL(), ...JOWLS()])
  const hairR = region('hairR', [0, 1.5, 0], 0.3, (x, y, z) => {
    const sideW = sstep(0.06, 0.1, Math.abs(z))
    const front = -0.02 + sideW * (0.045 + 0.7 * Math.max(0, y - 1.53))
    return Math.max(1.372 + 0.02 * sideW - y, x - front - 0.004 * Math.sin(y * 90))
  })
  const hairShell = grown(skull, 0.014)
  const hair: Part = { ...hairShell, dist: (x, y, z) => smax(smax(hairShell.dist(x, y, z), hairR.dist(x, y, z), 0.01), capLocal(x, y, z).y + 0.018, 0.006) }
  const hairLocks = (x: number, y: number, z: number) => {
    const th = Math.atan2(z, -x + 0.02)
    return 0.0045 * (1 - Math.sqrt(Math.abs(Math.cos(Math.PI * (th * 2.4 + 0.12 * Math.sin(y * 60))))))
  }
  K.rigid('dHair', lean(kitted(meshOf([hair], { h: 0.006, bumps: hairLocks })), 0.01, 1.4))

  cap(K)
}

/** the kettle hat: a round punched-tin bowl, a narrow brim sloping down, a dent in the side */
function cap(K: Kit) {
  const { bowlR: R, bowlH: H, brimR, drop } = CAP
  // one profile, from the brim's inner underside out along the underside, round the rolled edge, back along the top,
  // up the bowl's wall and over the dome (bottom to top, so the faces look out)
  const prof: [number, number][] = [
    [R - 0.004, -0.002],
    [brimR - 0.012, -drop + 0.002],
    [brimR + 0.002, -drop + 0.001],
    [brimR + 0.007, -drop + 0.008],
    [brimR + 0.001, -drop + 0.014],
    [brimR - 0.014, -drop + 0.014],
    [R + 0.012, 0.012],
    [R + 0.006, 0.02],
    [R + 0.002, 0.036],
    [R - 0.008, 0.066],
    [R - 0.03, 0.094],
    [R - 0.066, 0.114],
    [0.03, H - 0.001],
    [0.0, H],
  ]
  const geo = new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    32,
  )
  // the dent: pushed in on the wall, and a little battering round the brim
  const pos = geo.attributes.position as THREE.BufferAttribute
  const dd: V3 = [Math.cos(DENT.a), 0, Math.sin(DENT.a)]
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z)
    const toward: V3 = [x - dd[0] * R, y - DENT.y, z - dd[2] * R]
    const w = Math.exp(-(dot(toward, toward) / (DENT.r * DENT.r)))
    const brim = sstep(R + 0.01, brimR, r)
    const a = Math.atan2(z, x)
    const k = r > 1e-4 ? 1 - (DENT.depth * w) / r : 1
    pos.setXYZ(i, x * k, y + brim * (0.006 * Math.sin(2 * a + 0.5) + 0.004 * Math.sin(5 * a)), z * k * CAP.sz)
  }
  geo.computeVertexNormals()
  K.rigid('dCap', kitted(geo.applyMatrix4(capMatrix())), CAP_BONE.name)
}

// ── the body and clothes (kit frame) ─────────────────────────────────────────────────────────────────────────────
/** the torso under the jerkin and everything lying on it, shoulders included */
const torso = (g: number): Part[] => [CHEST(g + 0.006), BELLY(g + 0.014), PAUNCH(g), ...shoulders(g)]
const aboveHem = (x: number, y: number, z: number) => (x - HEM.c[0]) * HEM.n[0] + (y - HEM.c[1]) * HEM.n[1] + (z - HEM.c[2]) * HEM.n[2]

function clothes(K: Kit) {
  // skin only where it shows: the hands below the cuffs, the neck (hose and boots cover the legs)
  // (Kit.bareArms, thinned a little harder: from inside the cuff down, riding the arm alone)
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, UNTIL)
    const parts = armParts(s).map((p) => cut(p, add(at, dir, -0.03), [-dir[0], -dir[1], -dir[2]]))
    K.add('skin', lean(meshOf(parts, { h: 0.0055 }), 0.0032), side(s, ...ARM))
  }
  K.neck()

  // slate sleeves on their own, a little full, riding the arms under the jerkin's shoulders
  for (const s of SIDES) K.cloth('sleeve', lean(meshOf([sleeve(s, UNTIL, [0.056, 0.052, 0.045])], { h: 0.007 }), 0.0055, 1.4), side(s, 'upperarm', 'forearm'))
  // turned-back white linen cuffs, rigid on the forearm
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, UNTIL)
    const fore = s > 0 ? 'forearmR' : 'forearmL'
    // a lathe: in along the inside from the sleeve end, round the rolled lip, back along the outside (faces out)
    const prof = [
      [0.038, -0.03],
      [0.04, 0.008],
      [0.046, 0.014],
      [0.054, 0.01],
      [0.056, 0.0],
      [0.052, -0.026],
      [0.046, -0.032],
    ].map(([r, y]) => new THREE.Vector2(r!, y!))
    K.rigid('cuff', placed(new THREE.LatheGeometry(prof, 28), at, dir), fore)
  }

  // the padded leather jerkin: grown from the torso's union (shoulders included) to a hem at the hips, lower in front,
  // hollow under the hem; quilted in puffed diamonds like Quijote's doublet
  const jerkinU = unionOf('jerkinU', [...torso(JG), ...shoulders(JG + 0.008), HIPS(JG + 0.036)])
  const jerkinR = region('jerkinR', [0, 0.95, 0], 0.6, (x, y, z) => -aboveHem(x, y, z))
  const inside = cut(HIPS(0.042), [0, 0.8, 0], [0, 1, 0])
  const jerkinGeo = K.cloth('jerkin', lean(meshOf([softWithin(jerkinU, jerkinR, 0.006)], { h: 0.0075, holes: [neckHole(1.27, 0.068), inside] }), 0.0065, 1.2), TORSO)

  // a plain white falling collar laid on the jerkin round the neck, and a low band standing round it
  const collarR = region('collarR', [0.02, 1.25, 0], 0.2, (x, y, z) => {
    const a = Math.atan2(z, x - 0.02)
    const R = 0.098 - 0.012 * Math.cos(a) ** 2
    return Math.max(Math.hypot((x - 0.022) * 1.05, z) - R, 1.2 - y)
  })
  const collar = [within(grown(jerkinU, 0.007), collarR), ringY('band', [0.018, 1.25, 0], 0.062, 0.011, 0.012, 0.95)]
  K.cloth('collar', lean(meshOf(collar, { h: 0.005, holes: [neckHole(1.27, 0.066)] }), 0.0045, 1.3), ['chest', 'neck'])

  // the belt: standing clear of the jerkin, under the paunch in front, a tin buckle
  const beltPart = within(grown(jerkinU, 0.013), band(BELT))
  const beltGeo = K.cloth('belt', lean(meshOf([beltPart], { h: 0.0075 }), 0.006, 1.2), TORSO)
  const bf = fieldOf([beltPart])
  const bY = BELT.c[1] - BELT.n[0] * 0.2
  const bk = hitSurface(bf, [0.6, bY, 0], [-1, 0, 0])
  const buckleC = add(bk.p, bk.n, 0.003)
  const buckle = rbox('buckle', buckleC, [0.006, 0.026, 0.026], 0.004, 0)
  const hole = rbox('hole', buckleC, [0.02, 0.015, 0.015], 0.002, 0)
  const tongue = rbox('prong', add(buckleC, [0.002, 0, 0], 1), [0.004, 0.004, 0.018], 0.002, 0)
  K.cloth('tin', meshOf([buckle], { h: 0.0025, holes: [hole], holeK: 0.002 }), TORSO)
  K.cloth('tin', meshOf([tongue], { h: 0.0025 }), TORSO)

  // the alforja's strap: over the right shoulder, across the chest and the belly to the left hip, lying on the
  // jerkin, the collar and the belt; weighted vertex by vertex like the jerkin and belt under it, so it never bends
  // apart from them over the belly
  const under = unionOf('under', [...torso(JG), HIPS(JG + 0.036), beltPart])
  const strap = within(grown(under, 0.011), band(SLING))
  const strapGeo = K.cloth('strap', lean(meshOf([strap], { h: 0.0085 }), 0.0075, 1.2), TORSO)
  weightsFrom(strapGeo, [jerkinGeo, beltGeo])

  // the alforja: a stitched leather bag with a flap and a buckled tab, hanging at the left hip; the strap's ends
  // running down into its top corners
  const bag = rbox('bag', BAG.c, BAG.half, 0.02, 0)
  const flap = within(grown(bag, 0.005), region('flap', BAG.c, 0.2, (x, y, z) => Math.max(BAG.c[1] - 0.018 - y + 0.025 * Math.abs(x - BAG.c[0]) / BAG.half[0], z - BAG.c[2] + 0.004)))
  const ends = [-1, 1].map((k) => squashed(tube('end', [[BAG.c[0] + k * 0.05, BAG.c[1] + BAG.half[1] - 0.01, BAG.c[2]], [BAG.c[0] + k * 0.03, BAG.c[1] + BAG.half[1] + 0.07, BAG.c[2] + 0.028]], [0.012, 0.012], 0.01), BAG.c, [0, 0, 1], 0.45))
  K.rigid('bag', lean(meshOf([bag, flap, ...ends], { h: 0.006 }), 0.0055, 1.4), 'pelvis')

  // the canteen: a flat round flask of punched tin at the right hip, a neck and a cork, on a cord from the belt
  const { c: cc, r: cr, t: ct } = CANTEEN
  const flask = [
    [0.0, -ct],
    [cr * 0.55, -ct],
    [cr * 0.9, -ct * 0.72],
    [cr, -ct * 0.2],
    [cr + 0.004, 0.0],
    [cr, ct * 0.2],
    [cr * 0.9, ct * 0.72],
    [cr * 0.55, ct],
    [0.0, ct],
  ].map(([r, y]) => new THREE.Vector2(r!, y!))
  K.rigid('canteen', placed(new THREE.LatheGeometry(flask, 28), cc, [0, 0, 1]), 'pelvis')
  const neckAt = add(cc, [0, 1, 0], cr - 0.004)
  const neckProf = [
    [0.0, 0.0],
    [0.014, 0.0],
    [0.012, 0.018],
    [0.016, 0.024],
    [0.012, 0.028],
    [0.0, 0.028],
  ].map(([r, y]) => new THREE.Vector2(r!, y!))
  K.rigid('canteen', placed(new THREE.LatheGeometry(neckProf, 16), neckAt), 'pelvis')
  const corkProf = [
    [0.0, 0.0],
    [0.01, 0.0],
    [0.012, 0.02],
    [0.0, 0.021],
  ].map(([r, y]) => new THREE.Vector2(r!, y!))
  K.rigid('cork', placed(new THREE.LatheGeometry(corkProf, 12), add(neckAt, [0, 1, 0], 0.024)), 'pelvis')
  // the cord: from the belt at the hip down to the neck, round it and back up
  const beltAt = hitSurface(bf, [cc[0], BELT.c[1] - BELT.n[0] * cc[0] + 0.004, 0.6], [0, 0, -1])
  const cordTop = add(beltAt.p, beltAt.n, 0.006)
  const cord = [-1, 1].map((k) =>
    tube('cord', [add(cordTop, [k * 0.012, 0, 0]), add(add(neckAt, [0, 1, 0], 0.03), [k * 0.02, 0, 0.004]), add(add(neckAt, [0, 1, 0], 0.012), [k * 0.017, 0, 0])], [0.005, 0.005, 0.005], 0.004),
  )
  K.rigid('cordage', lean(meshOf(cord, { h: 0.0028 }), 0.0028), 'pelvis')

  // paned breeches in one piece, the legs parting below the crotch, a band below each knee; ribs between the panes
  const breeches: Part[] = [cut(HIPS(0.034), [0, 0.84, 0], [0, 1, 0])]
  for (const s of SIDES) {
    const j = joints(s)
    breeches.push(cut(tube('leg', [j.hip, [-0.004, 0.6, s * 0.106], [0.003, BREECH_HEM + 0.012, s * 0.1]], [0.1, 0.104, 0.074], 0.02), [0, BREECH_HEM, 0], [0, -1, 0]))
    breeches.push(ringY('band', [0.003, BREECH_HEM + 0.014, s * 0.1], 0.062, 0.016, 0.01))
  }
  const ribs = (x: number, y: number, z: number) => {
    const s = z >= 0 ? 1 : -1
    const a = Math.atan2(z - s * 0.1, x)
    const on = (1 - sstep(0.7, 0.76, y)) * sstep(BREECH_HEM + 0.03, BREECH_HEM + 0.07, y)
    return 0.005 * on * Math.pow(0.5 + 0.5 * Math.cos(a * PANES), 6)
  }
  K.cloth('breeches', lean(meshOf(breeches, { h: 0.0075, bumps: ribs }), 0.0075, 1.4), ['pelvis', 'spine', ...both('thigh', 'shin')])

  // oatmeal hose from inside the breeches' band down into the boots
  for (const s of SIDES) {
    const j = joints(s)
    const hose = cut(cut(tube('hose', [[-0.004, 0.47, s * 0.096], j.knee, [-0.008, 0.27, s * 0.1], [0, 0.14, s * 0.1]], [0.054, 0.047, 0.052, 0.043], 0), [0, BREECH_HEM + 0.035, 0], [0, 1, 0]), [0, 0.15, 0], [0, -1, 0])
    K.cloth('hose', lean(meshOf([hose], { h: 0.005 }), 0.0055, 1.3), side(s, 'thigh', 'shin'))
  }

  // short boots: a heel, a round-toed vamp, a welt, the shaft to above the ankle and a turned-down cuff
  for (const s of SIDES) {
    const z = s * 0.1
    const boot: Part[] = [
      ellipsoid('heel', [-0.028, 0.052, z], [0.056, 0.052, 0.056], 0),
      ellipsoid('vamp', [0.05, 0.046, z + s * 0.002], [0.1, 0.046, 0.06], 0.04),
      ellipsoid('toe', [0.118, 0.038, z + s * 0.004], [0.06, 0.038, 0.056], 0.03),
      rbox('block', [-0.04, 0.018, z], [0.042, 0.018, 0.044], 0.006, 0.01),
      ellipsoid('welt', [0.042, 0.012, z + s * 0.003], [0.152, 0.012, 0.066], 0.01),
      tube('shaft', [[0.0, 0.07, z], [-0.006, 0.17, z]], [0.058, 0.058], 0.03),
      tube('cuff', [[-0.006, 0.165, z], [-0.004, BOOT_TOP, z]], [0.064, 0.07], 0.012),
    ]
    const mouth = tube('mouth', [[-0.004, 0.15, z], [-0.004, BOOT_TOP + 0.05, z]], [0.049, 0.058], 0)
    K.cloth('boot', lean(meshOf(boot, { h: 0.0055, holes: [mouth], holeK: 0.005 }), 0.0095, 1.3), side(s, 'shin', 'foot', 'toes'))
  }
}

// ── the bread: half a round country loaf in his right fist, the torn crumb facing out, bitten at the front ────────
const HR = handFrame(1)
/** where the fist closes round it */
export const BREAD_GRIP: V3 = add(add(HR.c, HR.e1, 0.045), HR.e3, 0.052)
/** the way it runs (forward out of the fist, a little down the hand), its crust's top, and its side (out, the crumb) */
export const BREAD_AXIS: V3 = norm(add(add(HR.e2, HR.e1, 0.25), HR.e3, -0.15))
export const BREAD_UP: V3 = perpTo(scale(HR.e1, -1), BREAD_AXIS)
export const BREAD_SIDE: V3 = norm(cross(BREAD_AXIS, BREAD_UP))
export const BREAD_HALF = 0.084
export const BREAD_C: V3 = add(add(BREAD_GRIP, BREAD_AXIS, 0.034), BREAD_UP, 0.012)
/** the bite at the front end, and where it meets his mouth */
export const BITES: V3[] = [add(add(add(BREAD_C, BREAD_AXIS, BREAD_HALF + 0.006), BREAD_UP, 0.02), BREAD_SIDE, 0.018), add(add(add(BREAD_C, BREAD_AXIS, BREAD_HALF + 0.01), BREAD_UP, 0.006), BREAD_SIDE, -0.022)]
export const BITE_R = 0.028
export const BREAD_TIP: V3 = add(BREAD_C, BREAD_AXIS, BREAD_HALF - 0.01)

function bread(K: Kit) {
  const A = BREAD_AXIS
  const U = BREAD_UP
  const S = BREAD_SIDE
  // a small round country loaf: a domed crust, flattish underneath, a scored cross on top, bitten at the front
  const loaf = ellipsoid('loaf', BREAD_C, [BREAD_HALF, 0.06, 0.076], 0, [A, U, S])
  const flat = region('flat', BREAD_C, 0.2, (x, y, z) => -dot(sub([x, y, z], BREAD_C), U) - 0.034)
  const bites = BITES.map((b) => ellipsoid('bite', b, [BITE_R, BITE_R, BITE_R], 0))
  const scores = [-1, 1].map((k) => {
    const d = norm(add(A, S, k))
    return tube('score', [add(add(BREAD_C, U, 0.05), d, -0.055), add(BREAD_C, U, 0.062), add(add(BREAD_C, U, 0.05), d, 0.055)], [0.003, 0.0065, 0.003], 0)
  })
  K.rigid('bread', lean(meshOf([softWithin(loaf, flat, 0.018)], { h: 0.0036, holes: [...bites, ...scores], holeK: 0.004 }), 0.0035, 1.4), 'handR')
}

export function buildGuardia1(): Figure<string> {
  const K = new Kit([JAW_BONE, CAP_BONE])
  clothes(K)
  head(K)
  bread(K)
  return K.done('guardia1')
}
