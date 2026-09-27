// PROTOTYPE — throwaway look test (see ../gente.ts): Background pirate 1 (a background character; first built as Sancho
// option C · Redondo, the user kept it for the background). The same craft as Don Quijote's head (../quijote/head.ts: carved and painted wood, matte folk paint, painted eyes with a thin black
// outline, round rosy spots, a jaw hinged under the ears), but cut ROUND: where Quijote is long, gaunt and angular,
// Sancho is a roly-poly carving of broad soft planes. A big round face widest at the jowls, apple cheeks that push up
// under small twinkly eyes, a small snub nose, a wide smile with a full lower lip, clean-shaven, a double chin; dark
// carved hair in grooved locks round the sides and back. The chin is a marionette's: cut down from the corners of the
// mouth (the smile's folds run into the cuts) and hinged on the 'jaw' bone, so he chews and laughs.
// A broad felt hat, carved, painted dusty brown with a slate band, its brim turned up at the front, a garlic head
// pinned to it (the topper, its dry stalk standing up). A loose smock in faded ochre homespun over a moderate round
// belly, a wide red sash knotted at his right hip, baggy slate breeches gathered below the knee, bare shins, leather
// abarcas; a bota (wineskin) at his left hip on a strap from his right shoulder; a wedge of manchego in his right fist.
// Short and wide: the stage scales the one adult kit by SIZE; the head is built in its own true proportions and
// un-scaled into the kit (headGeo), so it reads round on the stage. Node-safe: baked on the dev server.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import {
  ARM,
  BELLY,
  type BoneDef,
  CHEST,
  type Figure,
  HIPS,
  Kit,
  NO_INFO,
  SIDES,
  TORSO,
  add,
  armParts,
  both,
  cross,
  cut,
  fieldWith,
  grown,
  handFrame,
  joints,
  legSkin,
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
import { simplifyMesh } from '../../paper/simplify'

// ── his proportions ─────────────────────────────────────────────────────────────────────────────────────────────
/** the stage's scale of the adult kit: [depth, height, width] — short and wide */
export const SIZE: [number, number, number] = [1.1, 0.8, 1.14]
/** the head's size on the stage against an adult's (a big round head on a short body) */
export const HEAD_SCALE = 1.0
/** the head is built true to shape about HP (the head bone's pivot), then un-scaled into the kit */
export const HP: V3 = [0.012, 1.38, 0]
export const HEAD_DROP = 0.045
export const HD: V3 = [HEAD_SCALE / SIZE[0], HEAD_SCALE / SIZE[1], HEAD_SCALE / SIZE[2]]
/** a point of the true head, in the kit */
export const toKit = (p: V3): V3 => [HP[0] + HD[0] * (p[0] - HP[0]), HP[1] - HEAD_DROP + HD[1] * (p[1] - HP[1]), HP[2] + HD[2] * (p[2] - HP[2])]
function headGeo(geo: THREE.BufferGeometry) {
  geo.translate(-HP[0], -HP[1], -HP[2])
  geo.scale(HD[0], HD[1], HD[2])
  geo.translate(HP[0], HP[1] - HEAD_DROP, HP[2])
  return geo
}

// ── numbers the paint (./c.paint.ts) and the clip (./c.pose.ts) read; the head's in true coordinates ──────────────
export const EYE = { y: 1.548, z: 0.055, r: 0.028 }
/** the mouth's line (the jaw's seam): y = y0 + curve·z², a smile; the jaw's slot |z| < slot, from the corners down */
export const MOUTH = { y: 1.42, curve: 4.6, slot: 0.07 }
export const mouthY = (z: number) => MOUTH.y + MOUTH.curve * z * z
/** the jaw's cut under the chin (y above bound(x)) and at the back */
export const CREASE = { y: 1.35, slope: 0.5, x: 0.13, back: 0.035 }
/** the dark cavity behind the lips */
export const CAVITY = { c: [0.112, 1.418, 0] as V3, r: [0.039, 0.022, 0.062] as V3 }
/** the jaw's hinge (true), in front of the ears */
export const JAW_PIVOT: V3 = [0.0, 1.47, 0]
/** the grin: an opening carved between the lips across the seam (half-height at the middle, reach along z) */
export const GRIN = { dy: -0.003, h: 0.0058, z: 0.06 }
/** the rosy spots' centres on the cheeks */
export const CHEEK: V3 = [0.15, 1.485, 0.078]
/** the hat: its base's centre, its tilt (XYZ Euler: back and a little to his left), the brim's radius */
export const HAT = { c: [-0.004, 1.65, 0] as V3, tilt: [-0.05, 0, 0.1] as V3, R: 0.27, crownR: 0.158 }
/** the manchego wedge: its radius (rind to tip), angle, thickness */
export const CHEESE = { R: 0.13, angle: 0.62, thick: 0.05, bite: 0.028 }

/** his own bones: the jaw (hinged under the ears), the hat, a morsel of cheese inside the mouth (hidden till he bites) */
export const JAW_BONE: BoneDef = { name: 'jaw', parent: 'head', pivot: toKit(JAW_PIVOT) }
export const HAT_BONE: BoneDef = { name: 'hat', parent: 'head', pivot: toKit(HAT.c) }
const MORSEL_AT: V3 = [0.126, 1.406, 0.006]
/** the morsel rests turned up into the head about this pivot; the bone at −MORSEL_HIDE (about z) shows it */
export const MORSEL_BONE: BoneDef = { name: 'morsel', parent: 'jaw', pivot: toKit([0.04, 1.4, 0]) }
export const MORSEL_HIDE = 1.1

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
function lean(geo: THREE.BufferGeometry, error = 0.0045, normal = 1.8) {
  const out = simplifyMesh(geo, { error, weights: { normal } })
  geo.dispose()
  return out
}
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}
const band = (c: V3, n: V3, w: number) => region('band', c, 0.8, (x, y, z) => Math.abs((x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2]) - w)
/** copy onto `geo` the skin weights of the nearest vertex of the meshes under it (a strap moving as one with them) */
function weightFrom(geo: THREE.BufferGeometry, under: THREE.BufferGeometry[]) {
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

/**
 * An eyelid: a cap of a shell round an eyeball at c about `axis`, down to where the axis component of the direction
 * is `edge`, rolled back in to the ball at its edge and left off behind the ball. A uv'd grid (Kit leaves it as built).
 * (After Quijote's lids, ../../quijote/head.ts.)
 */
function lidSheet(c: V3, axis: V3, fwd: V3, sideV: V3, r: number, edge: number): THREE.BufferGeometry {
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
      const d = add(scale(axis, Math.cos(th)), add(scale(fwd, Math.cos(ph)), sideV, Math.sin(ph)), Math.sin(th))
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

// ── the carved head (true coordinates: facing +x, y up) ─────────────────────────────────────────────────────────
const CRANIUM = () => ellipsoid('cranium', [0.0, 1.568, 0], [0.148, 0.13, 0.15], 0)
/** the round face: jowls widest low, big apple cheeks, a round chin, and fullness under it (the double chin, its
 * crease carved) */
const FACE = (): Part[] => [
  ellipsoid('jowls', [0.035, 1.462, 0], [0.13, 0.105, 0.16], 0.07),
  ...SIDES.map((s) => ellipsoid('cheek', [0.118, 1.49, s * 0.08], [0.056, 0.05, 0.056], 0.04)),
  ellipsoid('chin', [0.125, 1.39, 0], [0.046, 0.036, 0.062], 0.03),
  ellipsoid('dblchin', [0.07, 1.352, 0], [0.095, 0.042, 0.1], 0.05),
]
/** the facets: broad soft planes cut across the rounds (direction, a point inside the head it's aimed through, depth) */
const FACETS: [V3, V3, number][] = [
  [[0.93, 0.36, 0], [0.0, 1.63, 0], 0.007],
  ...SIDES.flatMap((s): [V3, V3, number][] => [
    [[0.45, 0.3, s * 0.84], [0.0, 1.61, 0], 0.008],
    [[0.86, 0.02, s * 0.5], [0.04, 1.482, s * 0.04], 0.007],
    [[0.3, -0.05, s * 0.95], [0.04, 1.47, 0], 0.009],
    [[0.45, -0.6, s * 0.66], [0.04, 1.41, 0], 0.007],
    [[0.0, 0.25, s * 0.97], [0.0, 1.58, 0], 0.009],
  ]),
  [[0.95, -0.3, 0], [0.08, 1.375, 0], 0.005],
]
const FACET_K = 0.011

function carved(): Part {
  const smooth = unionOf('smooth', [CRANIUM(), ...FACE()])
  const planes = FACETS.map(([n0, aim, depth]) => {
    const n = norm(n0)
    const { p } = hitSurface(smooth.dist, add(aim, n, 0.5), scale(n, -1))
    return { n, p: add(p, n, -depth) }
  })
  return {
    ...smooth,
    dist(x, y, z) {
      let d = smooth.dist(x, y, z)
      for (const { n, p } of planes) d = smax(d, (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], FACET_K)
      return d
    },
  }
}

/** the snub nose: a short bridge, a round bulb, small wings, cut in soft planes (a flat upturned tip, a flat underside) */
function nose(): Part {
  const u = unionOf('nose', [
    tube('bridge', [[0.15, 1.58, 0], [0.178, 1.526, 0]], [0.013, 0.019], 0.018),
    ellipsoid('bulb', [0.186, 1.51, 0], [0.031, 0.028, 0.033], 0.014),
    ...SIDES.map((s) => ellipsoid('wing', [0.168, 1.5, s * 0.025], [0.019, 0.016, 0.017], 0.012)),
  ])
  const cuts: [V3, V3][] = [
    [norm([0.84, 0.54, 0]), [0.207, 1.52, 0]],
    [norm([0.3, -0.95, 0]), [0.185, 1.487, 0]],
    ...SIDES.map((s): [V3, V3] => [norm([0.55, 0.05, s * 0.83]), [0.186, 1.51, s * 0.025]]),
  ]
  return {
    ...u,
    k: 0.02,
    dist(x, y, z) {
      let d = u.dist(x, y, z)
      for (const [n, p] of cuts) d = smax(d, (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], 0.006)
      return d
    },
  }
}

/** negative inside the jaw's piece (over: how far it reaches past its cuts, under the head's) */
const jawD = (x: number, y: number, z: number, over = 0) =>
  Math.max(y - mouthY(z) - over, Math.abs(z) - MOUTH.slot - over, CREASE.y + CREASE.slope * (x - CREASE.x) - y - over, CREASE.back - x - over)

function head(K: Kit) {
  // (no separate brow ridge: it stood in front of the carved brows as a second layer; the brows lie on the forehead)
  const core: Part[] = [carved(), nose()]
  const PLAIN = fieldOf(core)
  const onFace = (y: number, z: number, out = 0) => {
    const { p, n } = hitSurface(PLAIN, [0.6, y, z], [-1, 0, 0])
    return { p: add(p, n, out), n }
  }
  // the lips: a thin upper lip over the seam, a full lower one under it
  const lip = (dy: number, radii: number[], out: number) => {
    const zs = [-0.062, -0.034, 0, 0.034, 0.062]
    const pts = zs.map((z) => onFace(mouthY(z) + dy, z, out))
    return squashed(tube('lip', pts.map((q) => q.p), radii, 0.008), pts[2]!.p, [0, 1, 0], 0.8)
  }
  core.push(lip(0.009, [0.004, 0.007, 0.008, 0.007, 0.004], -0.002), lip(-0.012, [0.005, 0.01, 0.012, 0.01, 0.005], -0.003))
  // round thick ears, cupped
  const holes: Part[] = []
  for (const s of SIDES) {
    const c: V3 = [-0.006, 1.5, s * 0.146]
    const ax: V3 = norm([0.2, 0, s])
    core.push(squashed(ellipsoid('ear', c, [0.03, 0.045, 0.026], 0.018), c, ax, 0.66))
    holes.push(ellipsoid('cup', add(c, ax, 0.022), [0.016, 0.029, 0.01], 0, [[1, 0, 0], [0, 1, 0], ax]))
  }
  // sockets for the eyes
  const EYES = SIDES.map((s) => {
    const { p, n } = onFace(EYE.y, s * EYE.z)
    const nn = norm([n[0] + 0.6, n[1] * 0.3, n[2] * 0.8])
    return { s, p, n: nn, c: add(p, nn, -0.031) }
  })
  for (const e of EYES) {
    const a2 = perpTo([0, 1, 0], e.n)
    holes.push(ellipsoid('socket', e.p, [0.04, 0.026, 0.038], 0, [e.n, a2, cross(e.n, a2)]))
  }
  // the smile's folds, from the nose's wings round into the corners of the mouth, and a dimple at each corner
  for (const s of SIDES) {
    const pts = ([[1.498, 0.046], [1.48, 0.062], [1.462, 0.07], [1.448, 0.073]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.0042).p)
    holes.push(tube('fold', pts, [0.005, 0.0085, 0.0085, 0.0065], 0))
    holes.push(ellipsoid('dimple', onFace(mouthY(0.07) + 0.001, s * 0.071, 0.001).p, [0.006, 0.007, 0.005], 0))
  }
  holes.push(ellipsoid('cavity', CAVITY.c, CAVITY.r, 0))
  // the grin: a lens-shaped opening between the lips, into the cavity, the upper teeth showing in it
  holes.push(region('grin', [0.15, MOUTH.y, 0], 0.08, (x, y, z) => Math.max(Math.abs(y - mouthY(z) - GRIN.dy) - GRIN.h * Math.max(0, 1 - (z / GRIN.z) ** 2), 0.12 - x, Math.abs(z) - GRIN.z)))
  const faceF = fieldWith(core, holes, 0.008)
  const all = unionOf('face', core)
  const upper: Part = { ...all, k: 0, dist: (x, y, z) => Math.max(faceF(x, y, z), -jawD(x, y, z)) }
  // (the jaw's piece: bounded round the chin, so it meshes fast)
  const lower: Part = { ...all, k: 0, bc: [0.12, 1.39, 0], br: 0.1, dist: (x, y, z) => Math.max(faceF(x, y, z), jawD(x, y, z, 0.003)) }
  K.rigid('face', headGeo(lean(meshOf([upper], { h: 0.0034 }), 0.0042, 1.9)))
  K.rigid('face', headGeo(lean(meshOf([lower], { h: 0.0036 }), 0.0022, 2.2)), JAW_BONE.name)

  // a row of carved upper teeth behind the lip (the grin shows them; the jaw shuts over them)
  const teeth: Part[] = []
  for (let i = -3; i <= 3; i++) {
    const z = i * 0.0138
    teeth.push(rbox('tooth', [0.1435 - 2.2 * z * z, mouthY(z) - 0.002, z], [0.005, 0.0078, 0.0056], 0.003, 0))
  }
  K.rigid('tooth', headGeo(lean(meshOf(teeth, { h: 0.0022 }), 0.001)))

  // the eyes: painted balls under carved lids, the lower lid pushed up by the cheeks (a smiling squint)
  for (const e of EYES) {
    const up = perpTo([0, 1, 0], e.n)
    const w = cross(e.n, up)
    // (keyed 'face': the lids are painted with the face's own material, so they share its mesh and draw call)
    K.rigid('face', headGeo(lidSheet(e.c, up, e.n, w, EYE.r, 0.36)))
    K.rigid('face', headGeo(lidSheet(e.c, scale(up, -1), e.n, scale(w, -1), EYE.r, 0.42)))
    K.rigid('eye', headGeo(placed(new THREE.SphereGeometry(EYE.r, 14, 10), e.c)))
  }

  // the brows: short dark carved arches, high and happy
  const brows: Part[] = []
  for (const s of SIDES) {
    const bp = ([[1.607, 0.026], [1.618, 0.048], [1.617, 0.071], [1.603, 0.093]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.004))
    brows.push(squashed(tube('brow', bp.map((q) => q.p), [0.005, 0.01, 0.009, 0.005], 0.008), bp[1]!.p, bp[1]!.n, 0.62))
  }
  K.rigid('hair', headGeo(lean(meshOf(brows, { h: 0.0032 }), 0.003)))

  // the hair: dark, carved in grooved locks round the back and the sides, the ends scalloped, sideburns to the ears'
  // lobes, all under the hat
  const skull = unionOf('skull', [CRANIUM(), FACE()[0]!])
  const hairR = region('hairR', [0, 1.55, 0], 0.3, (x, y, z) => {
    const th = Math.atan2(Math.abs(z), -x)
    const scallop = 0.012 * Math.abs(Math.sin(th * 7))
    const bottom = 1.385 + 0.085 * THREE.MathUtils.smoothstep(th, 1.1, 1.6) + scallop
    return Math.max(bottom - y, (th - 1.8 - 0.06 * Math.sin(y * 90)) * 0.15, y - 1.69)
  })
  const hairCrest = (x: number, y: number, z: number) => {
    const th = Math.atan2(z, -x + 0.02)
    const u = th * 8 / Math.PI + 0.15 * Math.sin(y * 60)
    return Math.sqrt(Math.abs(Math.cos(Math.PI * u)))
  }
  const hair = softWithin(grown(skull, 0.015), hairR, 0.01)
  K.rigid('hair', headGeo(lean(meshOf([hair], { h: 0.0055, bumps: (x, y, z) => 0.0055 * (1 - hairCrest(x, y, z)) }), 0.012)))

  // a morsel of cheese: rides the jaw, turned up into the head (out of sight) until he bites
  const mc = MORSEL_AT
  const morsel = meshOf([ellipsoid('morsel', mc, [0.018, 0.012, 0.02], 0), ellipsoid('crumb', add(mc, [0.004, 0.006, -0.012]), [0.009, 0.008, 0.01], 0.006)], { h: 0.0025 })
  // (built in place, then turned up by MORSEL_HIDE about its bone's pivot: the bone at −MORSEL_HIDE brings it down into
  // the mouth)
  const pv = new THREE.Vector3(...toKit([0.04, 1.4, 0]))
  headGeo(morsel)
  morsel.translate(-pv.x, -pv.y, -pv.z).applyMatrix4(new THREE.Matrix4().makeRotationZ(MORSEL_HIDE)).translate(pv.x, pv.y, pv.z)
  K.rigid('morsel', morsel, MORSEL_BONE.name)
}

// ── the hat: broad soft felt, carved; a low round crown with a pinch, the brim turned up at the front ───────────────
/** the brim's lift at radius r, angle a (0: front) — turned up at the front, drooping a little at the sides */
export const brimLift = (r: number, a: number) => {
  const w = Math.max(0, Math.min(1, (r - HAT.crownR) / (HAT.R - HAT.crownR)))
  const front = THREE.MathUtils.smoothstep(Math.cos(a), 0.25, 0.95)
  return w ** 1.5 * (0.075 * front - 0.014 * (1 - front))
}
export function hatMatrix() {
  return new THREE.Matrix4().compose(new THREE.Vector3(...HAT.c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...HAT.tilt)), new THREE.Vector3(1, 1, 1))
}
function hatGeo() {
  const R = HAT.R
  const pts: [number, number][] = [
    [0.0, 0.095],
    [0.09, 0.085],
    [0.136, 0.04],
    [0.15, 0.0],
    [0.2, -0.006],
    [R - 0.03, -0.004],
    [R - 0.008, 0.0],
    [R, 0.009],
    [R - 0.002, 0.019],
    [R - 0.014, 0.023],
    [0.22, 0.018],
    [0.18, 0.016],
    [HAT.crownR + 0.004, 0.02],
    [HAT.crownR, 0.04],
    [HAT.crownR - 0.002, 0.08],
    [HAT.crownR - 0.012, 0.115],
    [0.12, 0.138],
    [0.07, 0.15],
    [0.0, 0.152],
  ]
  const geo = new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    32,
  )
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z)
    const a = Math.atan2(z, x)
    let dy = brimLift(r, a)
    // the crown pinched: a crease down the top, front to back
    if (y > 0.12) dy -= 0.018 * Math.exp(-((z / 0.035) ** 2)) * THREE.MathUtils.smoothstep(y, 0.12, 0.15)
    pos.setY(i, y + dy)
  }
  geo.computeVertexNormals()
  geo.applyMatrix4(hatMatrix())
  return geo
}

/** the garlic head pinned to the turned-up front brim (a little to his left), its dry stalk standing up */
export const GARLIC = (() => {
  const a = -0.42
  const r = 0.2
  const local = new THREE.Vector3(r * Math.cos(a), 0.022 + brimLift(r, a), r * Math.sin(a))
  const M = hatMatrix()
  const at = local.clone().applyMatrix4(M)
  // the brim's outward face there: forward and up, tilted by the turn-up
  const out = new THREE.Vector3(Math.cos(a), 0.9, Math.sin(a)).normalize().transformDirection(M)
  const c = at.clone().addScaledVector(out, 0.024)
  return { c: c.toArray() as V3, out: out.toArray() as V3, up: norm(add([0, 1, 0], out.toArray() as V3, 0.25)) }
})()
function garlic(): Part[] {
  const { c, up } = GARLIC
  const t1 = perpTo([1, 0, 0], up)
  const t2 = cross(up, t1)
  const parts: Part[] = []
  // eight cloves round the axis, bulging, meeting in a point at the top
  for (let i = 0; i < 8; i++) {
    const th = (i / 8) * Math.PI * 2
    const rad = add(scale(t1, Math.cos(th)), t2, Math.sin(th))
    const cc = add(add(c, rad, 0.016), up, -0.002)
    parts.push(ellipsoid('clove', cc, [0.017, 0.03, 0.016], 0.006, [rad, up, cross(up, rad)]))
  }
  // the neck and the dry stalk, curving a little
  parts.push(tube('stalk', [add(c, up, 0.02), add(c, up, 0.05), add(add(c, up, 0.1), t1, -0.01), add(add(c, up, 0.14), t1, -0.026)], [0.011, 0.0065, 0.005, 0.0035], 0.012))
  // the roots, a short tuft underneath
  for (const k of [-1, 0, 1]) parts.push(tube('root', [add(c, up, -0.028), add(add(c, up, -0.042), t2, k * 0.01)], [0.004, 0.002], 0.006))
  return parts
}

// ── the body and clothes (kit coordinates) ──────────────────────────────────────────────────────────────────────
/** a moderate round belly, forward of the kit's own, grown into every layer over it */
export const PAUNCH = (g = 0) => ellipsoid('paunch', [0.042, 0.905, 0], [0.148 + g, 0.158 + g, 0.172 + g], 0.08)
const GS = 0.016
const torso = (g: number): Part[] => [CHEST(g + 0.008), BELLY(g + 0.02), PAUNCH(g), HIPS(g + 0.03), ...shoulders(g)]
/** the smock's hem, the sleeves' end (0…1 of the forearm), the breeches' hem */
export const SMOCK_HEM = 0.68
export const UNTIL = 0.48
export const BREECH_HEM = 0.37
/** the sash: a band round the belly, |dot(p − c, n)| < w, lower in front under the paunch */
export const SASH = { c: [0, 0.83, 0] as V3, n: norm([0.22, 1, 0]), w: 0.05 }
/** the bota's strap: a band from the right shoulder, across the chest and belly, to the left hip */
export const SLING = { c: [0, 1.05, 0] as V3, n: norm([0, 0.51, -0.86]), w: 0.014 }
/** the bota (wineskin): its belly's centre, at the left hip, a little back */
export const BOTA = { c: [-0.035, 0.63, -0.236] as V3 }

function clothes(K: Kit) {
  // bare forearms from inside the cuff down, riding the arm alone (Kit.bareArms, thinned a little harder)
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, UNTIL)
    const parts = armParts(s).map((p) => cut(p, add(at, dir, -0.03), [-dir[0], -dir[1], -dir[2]]))
    K.add('skin', lean(meshOf(parts, { h: 0.0055 }), 0.0032, 1.8), side(s, ...ARM))
  }
  // bare shins and feet (Kit.bareLegs, meshed a little coarser and thinned: a background figure, the toes still apart)
  for (const s of SIDES) {
    const parts = legSkin(s).map((p) => cut(p, [0, BREECH_HEM + 0.03, 0], [0, 1, 0]))
    K.add('skin', lean(meshOf(parts, { h: 0.004 }), 0.0035, 1.6), side(s, 'shin', 'foot', 'toes'))
  }
  K.neck()

  // the smock: loose homespun over the belly, to just below the hips, open (hollow) under the hem; a round collar
  const smockU = unionOf('smockU', torso(GS))
  const inside = cut(HIPS(GS + 0.014), [0, 0.8, 0], [0, 1, 0])
  const smock = cut(smockU, [0, SMOCK_HEM, 0], [0, -1, 0])
  const smockGeo = K.cloth('smock', lean(meshOf([smock, ringY('collar', [0.018, 1.25, 0], 0.064, 0.02, 0.014, 0.95)], { h: 0.009, holes: [neckHole(1.27, 0.068), inside] }), 0.0065, 1.2), TORSO)
  // sleeves on their own, loose, to the middle of the forearm, a turned-back cuff
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, UNTIL)
    const roll = tube('cuff', [add(at, dir, -0.03), add(at, dir, 0.004)], [0.063, 0.062], 0.01)
    K.cloth('sleeve', lean(meshOf([sleeve(s, UNTIL, [0.066, 0.068, 0.058]), roll], { h: 0.0065 }), 0.0045, 1.5), side(s, 'upperarm', 'forearm'))
  }

  // baggy breeches in one piece: the hips and full legs gathered below the knee, parted below the crotch
  const breeches: Part[] = [cut(HIPS(0.034), [0, 0.86, 0], [0, 1, 0])]
  for (const s of SIDES) {
    const j = joints(s)
    const legC: V3 = [0, 0.56, s * 0.094]
    breeches.push(squashed(cut(tube('leg', [j.hip, j.knee, [0.004, BREECH_HEM - 0.01, s * 0.1]], [0.1, 0.092, 0.074], 0.02), [0, BREECH_HEM, 0], [0, -1, 0]), legC, [0, 0, 1], 0.86))
    breeches.push(ringY('cuff', [0.004, BREECH_HEM + 0.013, s * 0.1], 0.063, 0.014, 0.012))
  }
  K.cloth('breeches', lean(meshOf(breeches, { h: 0.009 }), 0.0055, 1.2), ['pelvis', 'spine', ...both('thigh', 'shin')])

  // the sash: wide red wool, standing clear of the smock, knotted at the front of his right hip, two tails hanging
  const under = unionOf('under', torso(GS))
  const sashBand = within(grown(under, 0.017), band(SASH.c, SASH.n, SASH.w))
  const kd = norm([0.72, 0, 0.7])
  const sashF = fieldWith([sashBand])
  const kY = SASH.c[1] - SASH.n[0] * kd[0] * 0.2
  const k0 = hitSurface(sashF, [kd[0] * 0.6, kY, kd[2] * 0.6], [-kd[0], 0, -kd[2]])
  const knotC = add(k0.p, k0.n, 0.012)
  const across = norm([-kd[2], 0, kd[0]])
  const sash: Part[] = [sashBand, ellipsoid('knot', knotC, [0.03, 0.036, 0.028], 0.014, [across, [0, 1, 0], kd])]
  const down = (p: V3, dy: number, out: number, sw: number): V3 => add(add(add(p, [0, -dy, 0]), kd, out), across, sw)
  const tails: V3[][] = [
    [add(knotC, across, 0.01), down(knotC, 0.09, 0.018, 0.024), down(knotC, 0.18, 0.026, 0.034)],
    [add(knotC, across, -0.01), down(knotC, 0.08, 0.016, -0.018), down(knotC, 0.15, 0.022, -0.026)],
  ]
  for (const [i, t] of tails.entries()) sash.push(squashed(tube(`tail${i}`, t, [0.024, 0.03, 0.034], 0.012), t[1]!, kd, 0.34))
  const sashGeo = K.cloth('sash', lean(meshOf(sash, { h: 0.0095 }), 0.007, 1.2), [...TORSO])

  // the bota's strap: lying on whatever is on top (the smock, the sash), weighted like it vertex by vertex so it moves
  // as one with them (weighted from the body on its own, a strap bends differently over a belly)
  const top = unionOf('top', [...torso(GS), sashBand])
  const strap = within(grown(top, 0.007), band(SLING.c, SLING.n, SLING.w))
  const strapGeo = K.cloth('sling', lean(meshOf([strap], { h: 0.011 }), 0.0075, 1.2), [...TORSO])
  weightFrom(strapGeo, [smockGeo, sashGeo])

  // the bota: a leather wineskin, pear-shaped and flat, hanging at the left hip; a tin spout, a red cord at its neck
  const bc = BOTA.c
  const bota: Part[] = [
    ellipsoid('skin', bc, [0.07, 0.068, 0.036], 0),
    tube('shoulder', [add(bc, [0.002, 0.02, 0]), add(bc, [0.01, 0.1, 0.004])], [0.052, 0.014], 0.035),
    tube('neck', [add(bc, [0.01, 0.1, 0.004]), add(bc, [0.012, 0.122, 0.005])], [0.013, 0.011], 0.006),
  ]
  K.rigid('bota', lean(meshOf(bota, { h: 0.005 }), 0.002), 'pelvis')
  K.rigid('spout', placed(new THREE.CylinderGeometry(0.008, 0.012, 0.03, 12), add(bc, [0.012, 0.138, 0.005])), 'pelvis')
  const cord = new THREE.TorusGeometry(0.014, 0.0045, 6, 16)
  cord.rotateX(Math.PI / 2)
  K.rigid('cord', cord.translate(...add(bc, [0.011, 0.112, 0.004])), 'pelvis')

  // abarcas: a leather sole following the foot, wide straps lying on the foot
  for (const s of SIDES) {
    const z = s * 0.1
    const foot = unionOf('foot', legSkin(s))
    const on = (name: string, c: V3, half: V3) => within(grown(foot, 0.0045), rbox(name, c, half, 0.002, 0))
    K.cloth('sole', lean(meshOf([within(grown(foot, 0.012), rbox('slab', [0.04, 0.004, z], [0.3, 0.012, 0.2], 0.004, 0))], { h: 0.005 }), 0.005, 1.4), side(s, 'foot', 'toes'))
    K.cloth('abarca', lean(meshOf([on('toes', [0.105, 0.04, z], [0.012, 0.04, 0.08]), on('instep', [0.045, 0.06, z], [0.014, 0.06, 0.08]), on('heel', [-0.035, 0.05, z], [0.03, 0.009, 0.08])], { h: 0.0075 }), 0.005, 1.4), side(s, 'foot', 'toes'))
  }
}

// ── the manchego wedge in his right fist ─────────────────────────────────────────────────────────────────────────
/** the wedge's own frame: T from the rind to the tip, U out of its flat face, V across; the rind's middle at O */
export const WEDGE = (() => {
  const { e1, e2, e3, c } = handFrame(1)
  const grip = add(add(c, e1, 0.05), e3, 0.036)
  const T = norm(add(e2, e1, -0.35))
  const U = perpTo(e1, T)
  const V = cross(T, U)
  const O = add(grip, T, -0.035)
  return { O, T, U, V, tip: add(O, T, CHEESE.R - CHEESE.bite * 0.8) }
})()
function cheese(): THREE.BufferGeometry {
  const { R, angle, thick, bite } = CHEESE
  // a sector of a round cheese in the (T, V) plane, its tip at the origin; the bite taken out of the tip
  const shape = new THREE.Shape()
  const h = angle / 2
  const b = bite / Math.cos(h)
  shape.moveTo(b * Math.cos(-h), b * Math.sin(-h))
  shape.lineTo(R * Math.cos(-h), R * Math.sin(-h))
  shape.absarc(0, 0, R, -h, h, false)
  shape.lineTo(b * Math.cos(h), b * Math.sin(h))
  // the bite: a scalloped arc back across the tip
  const N = 10
  for (let i = 1; i <= N; i++) {
    const t = i / N
    const aa = h - 2 * h * t
    const rr = b * (1 + 0.1 * Math.sin(t * Math.PI * 3) ** 2)
    shape.lineTo(rr * Math.cos(aa), rr * Math.sin(aa))
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 14 })
  geo.translate(0, 0, -thick / 2)
  // shape x: from the tip toward the rind (−T), shape y: across (V), extrusion z: through the face (U)
  const { O, T, U, V } = WEDGE
  const tipAt = add(O, T, R)
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...scale(T, -1)), new THREE.Vector3(...V), new THREE.Vector3(...U))
  m.setPosition(...tipAt)
  geo.applyMatrix4(m)
  return geo
}

export function buildPirata1(): Figure<string> {
  const K = new Kit([JAW_BONE, HAT_BONE, MORSEL_BONE])
  clothes(K)
  head(K)
  K.rigid('hat', headGeo(hatGeo()), HAT_BONE.name)
  K.rigid('garlic', headGeo(lean(meshOf(garlic(), { h: 0.0028 }), 0.0024)), HAT_BONE.name)
  K.rigid('cheese', cheese(), 'handR')
  return K.done('pirata1')
}
