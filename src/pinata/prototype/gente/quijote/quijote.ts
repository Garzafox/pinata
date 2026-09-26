// PROTOTYPE — throwaway look test (see ../gente.ts): Don Quijote de la Mancha, the dreamy knight (Guanajuato, home of
// the Festival Cervantino, is Mexico's Quijote capital). The mask is the character: a long, lean face with the soft
// planes of an animation head, painted matte in warm peach — a tall narrow cranium, a straight brow ridge over big
// almond eyes (painted, they glance and blink: see ./paint.ts), soft cheekbones over gently hollowed cheeks, a long
// straight nose, a heavy grey moustache curling up at the ends and a long wavy grey beard in carved locks, grey hair
// round the back. On it, Mambrino's helmet: the barber's basin worn upside down, in dented punched tin like his armour,
// the half-moon notch in its rim over his brow, a small red plume on a stalk from its crown. A punched-tin (hojalata)
// breastplate over a faded slate doublet, a white ruff, puffed sleeves with lace cuffs, paned breeches over thin hose,
// tall cavalier boots. A long lance with a tin tip and a red pennant in the right hand, a big round punched-tin shield
// (rodela) on the left forearm. The figure is tall and thin: the stage scales the one adult kit (./pose.ts
// MOTION.size), and the clothes here are cut lean. Built on the humans' body kit (../../humano/body.ts,
// docs/pinata-humans.md). Node-safe: baked on the dev server.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import { HEADS, type HeadKey } from './heads'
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
  add,
  both,
  cross,
  cut,
  fieldWith,
  forearmDir,
  grown,
  handFrame,
  joints,
  lerp3,
  meshOf,
  neckHole,
  norm,
  rbox,
  ringY,
  shoulders,
  side,
  sleeveEnd,
  smax,
  sub,
  unionOf,
  within,
} from '../../humano/body'

// ── numbers the paint (./paint.ts) and the clip (./pose.ts) read ─────────────────────────────────────────────────
export const HEAD_C: V3 = [0.035, 1.57, 0]
export const EYE_Y = 1.58
export const EYE_Z = 0.064
export const EYE_R = 0.035
/** the sleeves end this far down the forearm (0…1), the lace cuffs just past it */
export const UNTIL = 0.9
/** the breeches' hem, the hose's top and bottom, the boots' tops */
export const BREECH_HEM = 0.52
export const BOOT_TOP = 0.4
/** the breeches' panes round each leg (even, so they alternate all the way round) */
export const PANES = 10
/**
 * The breastplate's top edge: y = PLATE.top across the chest, dropping by PLATE.drop between |z| = z0 and z1 (the
 * armholes) and level again round the sides (a cut across a side wall at a slant showed its edge as a wide sliver), and
 * its bottom
 */
export const PLATE = { top: 1.19, drop: 0.15, z0: 0.1, z1: 0.165, bottom: 0.815 }
export const plateTop = (z: number) => {
  const t = Math.min(1, Math.max(0, (Math.abs(z) - PLATE.z0) / (PLATE.z1 - PLATE.z0)))
  return PLATE.top - PLATE.drop * t * t * (3 - 2 * t)
}
/** the ruff: centre, ring radius, pleats */
export const RUFF = { c: [0.014, 1.274, 0] as V3, R: 0.082, pleats: 22 }
/**
 * The head is modelled at the kit's head height and then lowered by this much (the mask, eyes, hair and beard; the
 * basin sits lower with them), so less neck shows between the ruff and the jaw. ./paint.ts undoes it to paint in
 * the modelled coordinates.
 */
export const MASK_DY = -0.035
const lowered = (geo: THREE.BufferGeometry) => geo.translate(0, MASK_DY, 0)

/** Mambrino's helmet: the basin's base centre, its tilt (XYZ Euler), bowl and brim radii, the notch in the rim */
export const BASIN = { c: [0.03, 1.715 + MASK_DY, 0] as V3, tilt: [-0.09, 0, 0.2] as V3, bowlR: 0.16, bowlH: 0.13, brimR: 0.27, holeR: 0.07, notchR: 0.1, notchYaw: 0.3 }
export function basinMatrix() {
  return new THREE.Matrix4().compose(new THREE.Vector3(...BASIN.c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...BASIN.tilt)), new THREE.Vector3(1, 1, 1))
}
const basinPt = (x: number, y: number, z: number): V3 => {
  const v = new THREE.Vector3(x, y, z).applyMatrix4(basinMatrix())
  return [v.x, v.y, v.z]
}
/** the basin tilts on its own bone (the dizzy stagger), the plume bobs on another */
/** a point of the head as modelled (before MASK_DY), in the basin's own frame (y up its axis from the brim) */
const BASIN_INV = basinMatrix().invert()
const bv = new THREE.Vector3()
function basinLocal(x: number, y: number, z: number) {
  return bv.set(x, y + MASK_DY, z).applyMatrix4(BASIN_INV)
}
/** negative where a point of the head may stay: below the brim, or inside the bowl a little in from its wall */
function keepInBasin(x: number, y: number, z: number) {
  const q = basinLocal(x, y, z)
  const h = BASIN.bowlH - 0.014
  const rin = (BASIN.bowlR - 0.014) * Math.sqrt(Math.max(0, 1 - (Math.max(0, q.y) / h) ** 2))
  return Math.min(q.y + 0.004, Math.hypot(q.x, q.z) - rin)
}
/** the eyelids' edges, as a fraction of the eye's radius above (upper) and below (lower) its middle */
export const LIDS = { upper: 0.26, lower: -0.6 }
export const BASIN_BONE: BoneDef = { name: 'basin', parent: 'head', pivot: BASIN.c }
/** the jaw's hinge, under the ears: a head option with a carved jaw (B · Tallado) hangs its chin, lower lip and beard
 * on it, and the recite clip opens it on the syllables */
export const JAW_BONE: BoneDef = { name: 'jaw', parent: 'head', pivot: [0.0, 1.47, 0] }
export const PLUME_BONE: BoneDef = { name: 'plume', parent: 'basin', pivot: basinPt(0, BASIN.bowlH + 0.002, 0) }

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** a three.js primitive laid in place: axis y of the primitive → dir, centred at c */
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}

/** a custom part from a distance function (a hole, a region) */
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number, k = 0): Part {
  return { name, k, bc, br, dist, info: NO_INFO }
}

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
/** a unit vector perpendicular to `axis`, near `hint` */
const perpTo = (hint: V3, axis: V3) => norm(sub(hint, scale(axis, dot(hint, axis))))

/**
 * A pleated ring about `axis` through c (a ruff, a lace cuff): a flattened torus of ring radius R whose tube is rRad
 * across and rAx along the axis, both waving with `pleats` folds round it, so the edge reads as a figure-eight. A
 * parametric mesh (a uv'd grid, so Kit leaves it as built): far fewer triangles than a meshed field for the same folds.
 */
function pleatMesh(c: V3, axis: V3, R: number, rRad: number, rAx: number, pleats: number, amp: number, per = 6, seg = 10): THREE.BufferGeometry {
  const ax = norm(axis)
  const t1 = perpTo(Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], ax)
  const t2 = cross(ax, t1)
  const grid: V3[][] = []
  const N = pleats * per
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * Math.PI * 2
    const w = Math.cos(pleats * th)
    const rr = rRad * (1 + amp * 0.45 * w)
    const ra = rAx * (1 + amp * w)
    const radial = add(scale(t1, Math.cos(th)), t2, Math.sin(th))
    const row: V3[] = []
    for (let j = 0; j <= seg; j++) {
      const ph = (j / seg) * Math.PI * 2
      row.push(add(add(c, radial, R + rr * Math.cos(ph)), ax, ra * Math.sin(ph)))
    }
    grid.push(row)
  }
  const g = sheet(grid)
  return g
}

/**
 * Thinned a little harder than Kit's own pass (SIMPLIFY, error 0.003) for the busy pieces (pleats, ribs, plates), to
 * keep the figure near its ~30k triangle budget; the patterns are painted per pixel, so they don't need the triangles.
 */
function lean(geo: THREE.BufferGeometry, error = 0.0045) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.8 } })
  geo.dispose()
  return out
}

/** `part` where it's inside `region`, the crease between them rounded by r (a clean rolled edge, not a stair-step) */
function softWithin(part: Part, reg: Part, r: number): Part {
  return { ...part, dist: (x, y, z) => smax(part.dist(x, y, z), reg.dist(x, y, z), r) }
}

/**
 * A lace cuff: a frill flaring from a ring round the arm (at c, axis `axis` down the arm) toward the hand, gathered into
 * soft pleats, its edge scalloped. An open sheet sampled finely round (several rows per pleat, the seam welded) so the
 * folds stay smooth; drawn double-sided (./paint.ts).
 */
function laceFrill(c: V3, axis: V3): THREE.BufferGeometry {
  const ax = norm(axis)
  const t1 = perpTo([0, 1, 0], ax)
  const t2 = cross(ax, t1)
  const PLEATS = 12
  const N = PLEATS * 12
  const ROWS = 6
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let r = 0; r <= ROWS; r++) {
    const v = r / ROWS
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2
      const radial = add(scale(t1, Math.cos(th)), t2, Math.sin(th))
      // soft pleats, deepening toward the edge; the edge in gentle scallops, one per pleat
      const w = Math.cos(PLEATS * th)
      const R = 0.041 + 0.012 * v + 0.0035 * v * w
      const along = 0.022 * v + 0.0008 * v * v * w
      const p = add(add(c, radial, R), ax, along)
      pos.push(...p)
      uv.push(th / (Math.PI * 2), v)
    }
  }
  for (let r = 0; r < ROWS; r++)
    for (let i = 0; i < N; i++) {
      const a = r * N + i
      const b = r * N + ((i + 1) % N)
      idx.push(a, b, a + N, b, b + N, a + N)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** a flat mesh with a uv (so Kit leaves it as built) from a grid of points [row][col] */
function sheet(grid: V3[][]): THREE.BufferGeometry {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const R = grid.length
  const C = grid[0]!.length
  for (let i = 0; i < R; i++)
    for (let j = 0; j < C; j++) {
      pos.push(...grid[i]![j]!)
      uv.push(j / (C - 1), i / (R - 1))
    }
  for (let i = 0; i + 1 < R; i++)
    for (let j = 0; j + 1 < C; j++) {
      const a = i * C + j
      idx.push(a, a + C, a + 1, a + 1, a + C, a + C + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ── the body and clothes ─────────────────────────────────────────────────────────────────────────────────────────
function clothes(K: Kit) {
  // skin only where it shows: the hands below the lace cuffs, and the neck under the ruff; hose and boots cover the legs
  K.bareArms(UNTIL)
  K.neck()

  // the doublet: lean, to the waist, a small stand collar; only its shoulders and a strip above the plate show
  const doublet: Part[] = [CHEST(0.012), cut(BELLY(0.008), [0, 0.83, 0], [0, -1, 0]), ...shoulders(0.012), ringY('collar', [0.014, 1.238, 0], 0.058, 0.013, 0.012, 0.95)]
  K.cloth('doublet', lean(meshOf(doublet, { h: 0.0085, holes: [neckHole(1.27, 0.064)] }), 0.0065), TORSO)

  // puffed sleeves on their own (the cap stands proud of the shoulder), lace cuffs at the wrists
  K.sleeves('sleeve', UNTIL, [0.07, 0.05, 0.043])
  for (const s of SIDES) {
    const end = sleeveEnd(s, UNTIL)
    // a lace frill flaring from under the sleeve's hem over the wrist, and the band that gathers it; both ride the
    // forearm alone, rigid (weighted to the hand too, they tore as the wrist bent)
    const fore = s > 0 ? 'forearmR' : 'forearmL'
    K.rigid('lace', laceFrill(add(end.at, end.dir, -0.008), end.dir), fore)
    // the sleeve's open end closed by a linen lining round the wrist, so no dark gap shows between frill and arm
    const lining = new THREE.RingGeometry(0.028, 0.045, 40, 1)
    lining.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...end.dir)))
    lining.setAttribute('uv', lining.attributes.uv!)
    K.rigid('lace', lining.translate(...add(end.at, end.dir, -0.002)), fore)
    const band = new THREE.TorusGeometry(0.043, 0.0075, 10, 40)
    band.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...end.dir)))
    K.rigid('cuff', band.translate(...add(end.at, end.dir, -0.006)), fore)
  }

  // the breastplate: punched tin, grown from the doublet's own union (shoulders included) so the doublet never comes
  // through it; front and back plates to the waist, the doublet's shoulders showing through the armholes; rolled
  // edges top and bottom and a ridge down the front (the peascod)
  const docU = unionOf('doc', [CHEST(0.012), BELLY(0.012), ...shoulders(0.012)])
  // (the plate grows from the breeches' waist too, so its hem stands clear of them: grown from the doublet alone, the
  // breeches' waistband came through along the hem as a ragged dark band)
  const plateBase = unionOf('plateBase', [CHEST(0.012), BELLY(0.012), ...shoulders(0.012), HIPS(0.04)])
  // the height above the top edge, measured across the edge (where the armholes drop steeply, a height difference in
  // y alone made the rolled edge a sliver thinner than the mesh, which stair-stepped and glinted)
  const aboveTop = (y: number, z: number) => {
    const slope = (plateTop(z + 0.001) - plateTop(z - 0.001)) / 0.002
    return (y - plateTop(z)) / Math.sqrt(1 + slope * slope)
  }
  const plateR = region('plate', [0, 1.0, 0], 0.4, (x, y, z) => Math.max(PLATE.bottom - y, aboveTop(y, z)))
  const plate = softWithin(grown(plateBase, 0.016), plateR, 0.005)
  const plateF = fieldWith([plate])
  const topEdge = softWithin(grown(docU, 0.024), region('topEdge', [0, 1.1, 0], 0.4, (x, y, z) => Math.max(Math.abs(aboveTop(y, z) + 0.004) - 0.009, PLATE.bottom - y)), 0.006)
  // (a rounded roll: the band's edges eased with a smooth max, which the mesh follows without stair-steps)
  const botEdge = softWithin(grown(plateBase, 0.026), region('botEdge', [0, 0.83, 0], 0.4, (x, y) => Math.abs(y - PLATE.bottom - 0.011) - 0.011), 0.008)
  const ridge: V3[] = [0.845, 0.92, 1.0, 1.08, 1.15].map((y) => {
    const { p, n } = hitSurface(plateF, [0.6, y, 0], [-1, 0, 0])
    return add(p, n, -0.004)
  })
  const plateParts: Part[] = [plate, topEdge, botEdge, tube('ridge', ridge, [0.012, 0.014, 0.014, 0.012, 0.008], 0.02)]
  K.cloth('cuirass', lean(meshOf(plateParts, { h: 0.0055 }), 0.0035), TORSO)

  // the ruff (gorguera): a pleated white ring round the neck
  K.cloth('ruff', pleatMesh(RUFF.c, [0, 1, 0], RUFF.R, 0.05, 0.028, RUFF.pleats, 0.3, 4, 10), ['chest', 'neck'])

  // paned, puffed breeches (greguescos) in one piece, the legs parting below the crotch; pumpkin ribs between panes
  // (tucked under the plate: nothing above its hem that could come through it)
  const breeches: Part[] = [cut(HIPS(0.034), [0, PLATE.bottom + 0.035, 0], [0, 1, 0])]
  for (const s of SIDES) {
    const j = joints(s)
    breeches.push(cut(tube('leg', [j.hip, [-0.002, 0.62, s * 0.108], [0.002, BREECH_HEM + 0.01, s * 0.1]], [0.1, 0.1, 0.078], 0.02), [0, BREECH_HEM, 0], [0, -1, 0]))
    breeches.push(ringY('band', [0.003, BREECH_HEM + 0.013, s * 0.1], 0.069, 0.017, 0.01))
  }
  const ribs = (x: number, y: number, z: number) => {
    const s = z >= 0 ? 1 : -1
    const a = Math.atan2(z - s * 0.1, x)
    const on = Math.min(1, Math.max(0, (0.8 - y) / 0.06)) * Math.min(1, Math.max(0, (y - BREECH_HEM - 0.03) / 0.04))
    return 0.004 * on * Math.pow(0.5 + 0.5 * Math.cos(a * PANES), 6)
  }
  K.cloth('breeches', lean(meshOf(breeches, { h: 0.0075, bumps: ribs }), 0.0048), ['pelvis', 'spine', ...both('thigh', 'shin')])

  // thin hose from just inside the breeches' hem (never meshed under them: it came through mid-stride) down into the
  // boots, a bony knee
  for (const s of SIDES) {
    const j = joints(s)
    const hose = cut(
      cut(tube('hose', [[-0.005, 0.66, s * 0.092], j.knee, [-0.008, 0.27, s * 0.1], [0, 0.2, s * 0.1]], [0.056, 0.043, 0.047, 0.043], 0), [0, BREECH_HEM + 0.035, 0], [0, 1, 0]),
      [0, 0.24, 0],
      [0, -1, 0],
    )
    const kneecap = ellipsoid('kneecap', [0.034, 0.428, s * 0.096], [0.022, 0.03, 0.032], 0.02)
    K.cloth('hose', lean(meshOf([hose, kneecap], { h: 0.005 }), 0.0055), side(s, 'thigh', 'shin'))
  }

  // tall cavalier boots: a heel block, a long vamp to a blunt point, a welt; the shaft to below the knee and a bucket
  // top, open at the mouth, the hose going in
  for (const s of SIDES) {
    const z = s * 0.1
    const boot: Part[] = [
      ellipsoid('heel', [-0.028, 0.052, z], [0.056, 0.052, 0.056], 0),
      ellipsoid('vamp', [0.05, 0.045, z + s * 0.002], [0.1, 0.044, 0.058], 0.04),
      ellipsoid('toe', [0.128, 0.036, z + s * 0.004], [0.066, 0.036, 0.05], 0.03),
      rbox('block', [-0.04, 0.018, z], [0.042, 0.018, 0.044], 0.006, 0.01),
      ellipsoid('welt', [0.045, 0.012, z + s * 0.003], [0.158, 0.012, 0.064], 0.01),
      tube('shaft', [[0.0, 0.07, z], [-0.01, 0.24, z], [0.0, 0.33, z]], [0.057, 0.06, 0.057], 0.03),
      tube('bucket', [[0.0, 0.31, z], [0.004, BOOT_TOP, z]], [0.061, 0.082], 0.02),
    ]
    const mouth = tube('mouth', [[0.0, 0.345, z], [0.004, BOOT_TOP + 0.05, z]], [0.049, 0.07], 0)
    K.cloth('boot', lean(meshOf(boot, { h: 0.0055, holes: [mouth], holeK: 0.006 }), 0.0058), side(s, 'shin', 'foot', 'toes'))
  }
}

// ── the mask ─────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * The carved form without its features, after a stylised animation head (smooth planes, no lumps): a tall narrow
 * cranium, the forehead sloping back a little, a deep rounded back of the skull; a squarish tapered jaw and a defined
 * chin; soft cheekbones; a pronounced straight brow ridge
 */
const TILT = 0.12
const SKULL = () => [
  ellipsoid('head', HEAD_C, [0.15, 0.205, 0.155], 0, [[Math.cos(TILT), Math.sin(TILT), 0], [-Math.sin(TILT), Math.cos(TILT), 0], [0, 0, 1]]),
  // a deep rounded back of the skull, so the head fills the basin front to back
  ellipsoid('occiput', [-0.04, 1.6, 0], [0.145, 0.162, 0.15], 0.05),
]
const JAW = () => [
  ellipsoid('jaw', [0.075, 1.43, 0], [0.09, 0.1, 0.106], 0.06),
  ...SIDES.map((s) => ellipsoid('jawAngle', [0.03, 1.405, s * 0.088], [0.045, 0.035, 0.03], 0.04)),
  ellipsoid('chin', [0.135, 1.36, 0], [0.04, 0.042, 0.05], 0.04),
]
function maskCore(): Part[] {
  return [
    ...SKULL(),
    ...JAW(),
    ...SIDES.map((s) => ellipsoid('cheekbone', [0.12, 1.53, s * 0.1], [0.045, 0.026, 0.05], 0.04)),
    tube('browridge', [[0.14, 1.625, -0.1], [0.17, 1.629, -0.04], [0.175, 1.629, 0], [0.17, 1.629, 0.04], [0.14, 1.625, 0.1]], [0.02, 0.024, 0.022, 0.024, 0.02], 0.03),
  ]
}
const PLAIN = fieldOf(maskCore())
/** a point on the plain face straight in from the front at (y, z), pushed out along its normal by `out` */
const onFace = (y: number, z: number, out = 0) => {
  const { p, n } = hitSurface(PLAIN, [0.6, y, z], [-1, 0, 0])
  return { p: add(p, n, out), n }
}

/** each eye: where its socket opens and the way it faces (s = +1 the figure's right); the ball set in under the brow */
export const EYES = SIDES.map((s) => {
  const { p, n } = onFace(EYE_Y, s * EYE_Z)
  return { s, p, n, c: add(p, n, -0.04) }
})

function mask(K: Kit) {
  const core = maskCore()
  // the nose: long, straight and narrow, its bridge running out of the brow ridge (a dip where they meet), a neat tip
  // (straight in profile: the bridge a straight line from the brow to the tip, the underside running back and up from it)
  const NOSE_TIP: V3 = [0.238, 1.49, 0]
  const ROOT: V3 = [0.177, 1.614, 0]
  const along = norm(sub(NOSE_TIP, ROOT))
  const fwd = norm(cross([0, 0, 1], along))
  // a broad wedge under the bridge, blended wide into the brow and the cheeks, so the nose grows out of the face
  core.push(ellipsoid('noseBase', add(lerp3(ROOT, NOSE_TIP, 0.45), fwd, -0.014), [0.062, 0.02, 0.024], 0.03, [along, fwd, [0, 0, 1]]))
  core.push(tube('bridge', [ROOT, lerp3(ROOT, NOSE_TIP, 0.5), NOSE_TIP], [0.012, 0.013, 0.0085], 0.024))
  core.push(tube('septum', [NOSE_TIP, [0.216, 1.497, 0]], [0.0085, 0.008], 0.005))
  for (const s of SIDES) core.push(ellipsoid('wing', [0.21, 1.494, s * 0.016], [0.012, 0.009, 0.01], 0.006))
  // fairly large cupped ears, set behind the middle of the head
  for (const s of SIDES) core.push(ellipsoid('ear', [0.0, 1.54, s * 0.15], [0.032, 0.058, 0.022], 0.015))

  const holes: Part[] = []
  // sockets under the brow ridge for the big almond eyes
  for (const e of EYES) {
    const a2 = perpTo([0, 1, 0], e.n)
    holes.push(ellipsoid('socket', e.p, [0.05, 0.031, 0.044], 0, [e.n, a2, cross(e.n, a2)]))
  }
  // cheeks gently hollowed under the cheekbones
  for (const s of SIDES) holes.push(ellipsoid('hollow', [0.14, 1.462, s * 0.094], [0.018, 0.036, 0.022], 0))
  // the ears' cups
  for (const s of SIDES) holes.push(ellipsoid('cup', [0.008, 1.54, s * 0.166], [0.018, 0.038, 0.011], 0))
  // nothing of the head above the brim outside the basin's bowl (the deep back of the skull came through it)
  holes.push(region('outsideBasin', BASIN.c, 0.5, (x, y, z) => -keepInBasin(x, y, z)))
  K.rigid('mask', lowered(meshOf(core, { h: 0.0048, holes, holeK: 0.016 })))

  // lids of the same wood wrapping the eyeballs: a heavy upper lid, a thin lower one (the paint blinks under them)
  const lids: Part[] = []
  for (const e of EYES) {
    const u = perpTo([0, 1, 0], e.n)
    const R = EYE_R
    const rel = (x: number, y: number, z: number): V3 => [x - e.c[0], y - e.c[1], z - e.c[2]]
    const shell = region('lidShell', e.c, R + 0.02, (x, y, z) => {
      const d = Math.hypot(...rel(x, y, z))
      return Math.max(d - (R + 0.0065), R + 0.001 - d)
    })
    const front = (q: V3) => -0.25 * R - dot(q, e.n)
    lids.push(within(shell, region('upper', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(LIDS.upper * R - dot(q, u), front(q)) })))
    lids.push(within(shell, region('lower', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(dot(q, u) - LIDS.lower * R, front(q)) })))
  }
  K.rigid('lid', lowered(meshOf(lids, { h: 0.0022 })))

  // big eyeballs set deep in the sockets (the paint glances and blinks them)
  for (const e of EYES) K.rigid('eye', lowered(placed(new THREE.SphereGeometry(EYE_R, 18, 12), e.c)))

  // grey hair: carved, combed down the back and over the ears' tops, under the basin
  const skull = unionOf('skull', SKULL())
  // (the forehead bare; the sides reaching forward over the ears' tops; the nape ending in scalloped locks; soft edges)
  const hairR = region('hairR', [0, 1.58, 0], 0.3, (x, y, z) => {
    const side = Math.min(1, Math.max(0, (Math.abs(z) - 0.07) / 0.04))
    const front = -0.012 + Math.max(0, y - 1.56) * 1.1 * side
    const th = Math.atan2(z, -x)
    const bottom = 1.4 + 0.03 * (1 - Math.abs(Math.cos(th * 3.5))) + 0.07 * Math.max(0, Math.abs(th) - 1.2)
    return Math.max(bottom - y, x - front)
  })
  const shell = grown(skull, 0.014)
  // (and all of it under the basin's brim, with room for the basin to wobble)
  const hair: Part = { ...shell, dist: (x, y, z) => smax(smax(shell.dist(x, y, z), hairR.dist(x, y, z), 0.012), basinLocal(x, y, z).y + 0.02, 0.006) }
  K.rigid('hair', lowered(lean(meshOf([hair], { h: 0.005 }), 0.0045)))

  // the grey pieces carved on the face: heavy brows, the moustache curling up, the long wavy beard in locks
  const grey: Part[] = []
  for (const s of SIDES) {
    // heavy grey brows, low on the brow ridge and nearly straight, angled a little down toward the nose
    const bp = ([[1.641, 0.02], [1.646, 0.048], [1.645, 0.076], [1.634, 0.102], [1.62, 0.116]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.007).p)
    grey.push(tube('brow', bp, [0.01, 0.014, 0.014, 0.011, 0.005], 0.01))
    // the moustache: heavy along the upper lip, then sweeping out and curling up at the ends
    const m = ([[1.458, 0.006], [1.448, 0.03], [1.434, 0.054]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.012).p)
    const e = m[2]!
    m.push(add(e, [-0.012, -0.002, s * 0.032]), add(e, [-0.03, 0.018, s * 0.068]), add(e, [-0.042, 0.044, s * 0.078]), add(e, [-0.05, 0.056, s * 0.064]))
    grey.push(tube('moustache', m, [0.015, 0.023, 0.023, 0.019, 0.015, 0.012, 0.01], 0.012))
  }
  // the beard: a carved mass over the jaw and chin under the lip, and wavy locks hanging from it to the chest
  const jawU = unionOf('jawU', JAW())
  // (rising along the jaw to the sideburns, and fading out toward the ear rather than ending in a cut)
  const beardTop = (z: number) => 1.444 + 0.4 * Math.max(0, Math.abs(z) - 0.03)
  const baseR = region('beardR', [0.1, 1.4, 0], 0.2, (x, y, z) => Math.max(y - beardTop(z), -0.01 - x))
  const baseShell = grown(jawU, 0.014)
  grey.push({ ...baseShell, k: 0.012, dist: (x, y, z) => smax(baseShell.dist(x, y, z) + 0.012 * Math.max(0, Math.min(1, (0.05 - x) / 0.06)), baseR.dist(x, y, z), 0.016) })
  // (seven locks, each a chain of swelling lobes waving side to side, blended only a little so each reads on its own)
  for (let i = 0; i < 7; i++) {
    const u = (i - 3) / 3
    const z0 = 0.086 * u
    const y0 = 1.4 + 0.04 * u * u
    const x0 = onFace(y0, z0, 0.006).p[0]
    const L = 0.26 - 0.1 * u * u + 0.02 * Math.sin(i * 2.3)
    const pts: V3[] = []
    const radii: number[] = []
    for (let k = 0; k <= 8; k++) {
      const t = k / 8
      const wave = Math.sin(t * Math.PI * 2.2 + i * 1.9)
      pts.push([x0 + 0.045 * t + 0.008 * wave, y0 - L * t, z0 * (1 - 0.4 * t) + 0.018 * wave * t])
      radii.push((0.027 + 0.004 * Math.cos(t * Math.PI * 4.4 + i)) * (1 - 0.5 * t ** 2))
    }
    grey.push(squashed(tube('lock', pts, radii, 0.006), pts[4]!, [1, 0, 0], 0.75))
  }
  K.rigid('grey', lowered(lean(meshOf(grey, { h: 0.0034 }), 0.0036)))
}

// ── Mambrino's helmet ────────────────────────────────────────────────────────────────────────────────────────────
function basin(K: Kit) {
  const { bowlR, bowlH, brimR, holeR, notchR } = BASIN
  const M = basinMatrix()
  // the bowl: a lathe, bottom to top (faces outward): a beaded foot ring, the wall, the dome
  const prof: [number, number][] = [
    [bowlR - 0.004, -0.004],
    [bowlR + 0.008, 0.0],
    [bowlR + 0.009, 0.008],
    [bowlR + 0.002, 0.013],
    [bowlR, 0.03],
    [bowlR - 0.008, 0.065],
    [bowlR - 0.026, 0.095],
    [bowlR - 0.056, 0.117],
    [bowlR - 0.1, bowlH - 0.003],
    [0.0, bowlH],
  ]
  const bowl = new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  )
  K.rigid('helmet', bowl.applyMatrix4(M), 'basin')

  // the brim: a flat ring with the half-moon notch bitten out of its front (for a customer's neck), rolled edges
  const shape = new THREE.Shape()
  const a0 = Math.acos(1 - (notchR * notchR) / (2 * brimR * brimR))
  const N = 48
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((2 * Math.PI - 2 * a0) * i) / N
    if (i === 0) shape.moveTo(brimR * Math.cos(a), brimR * Math.sin(a))
    else shape.lineTo(brimR * Math.cos(a), brimR * Math.sin(a))
  }
  const phi1 = Math.atan2(-brimR * Math.sin(a0), brimR * Math.cos(a0) - brimR)
  const phi2 = Math.atan2(brimR * Math.sin(a0), brimR * Math.cos(a0) - brimR) - 2 * Math.PI
  for (let i = 1; i < 18; i++) {
    const ph = phi1 + ((phi2 - phi1) * i) / 18
    shape.lineTo(brimR + notchR * Math.cos(ph), notchR * Math.sin(ph))
  }
  shape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 0, holeR, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const brim = new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.0035, bevelSize: 0.0045, bevelSegments: 1, curveSegments: 40 })
  // shape (x, y) → (x, ·, −y), the plate lying under the bowl's foot
  brim.rotateX(-Math.PI / 2)
  brim.translate(0, -0.006, 0)
  // the notch turned a little to his left, so it reads from the three-quarter view as well as in profile
  brim.rotateY(BASIN.notchYaw)
  K.rigid('helmet', brim.applyMatrix4(M), 'basin')

  // the plume: a brass stalk and knob from the crown, three red feathers curling back
  const stalk = placed(new THREE.CylinderGeometry(0.0065, 0.009, 0.045, 12), [0, bowlH + 0.02, 0])
  K.rigid('helmet', stalk.applyMatrix4(M), 'plume')
  K.rigid('helmet', new THREE.SphereGeometry(0.014, 12, 8).translate(0, bowlH + 0.046, 0).applyMatrix4(M), 'plume')
  const feathers: Part[] = []
  for (const [dz, len, lift] of [
    [0, 1, 1],
    [-0.018, 0.82, 0.86],
    [0.018, 0.86, 0.9],
  ] as [number, number, number][]) {
    const L = (x: number, y: number) => basinPt(x * len, bowlH + 0.05 + y * lift, dz * (1 + 0.8 * Math.abs(x) * 6))
    const pts = [L(0, 0), L(-0.012, 0.06), L(-0.05, 0.108), L(-0.11, 0.118), L(-0.155, 0.09), L(-0.17, 0.055)]
    const f = tube('feather', pts, [0.01, 0.02, 0.026, 0.022, 0.014, 0.004], 0.012)
    feathers.push(squashed(f, pts[2]!, [0, 0, 1], 0.45))
  }
  K.rigid('plume', lean(meshOf(feathers, { h: 0.0042 }), 0.0042), 'plume')
}

// ── the lance ────────────────────────────────────────────────────────────────────────────────────────────────────
/** the lance's length, how much of it is behind the fist, and how it runs through the fist at rest */
export const LANCE = { len: 2.4, back: 0.76, pitch: 0.72, out: 0.22 }
/**
 * The lance at rest (it rides handR): the fist's grip point, the shaft's direction (butt → tip) and the pennant's
 * side. It runs through the closed fist tilted up from the fist's axis, a little out from the body.
 */
export function lanceRest() {
  const { e1, e2, e3, c } = handFrame(1)
  const fist = add(add(c, e1, 0.034), e3, 0.022)
  const dir = norm(add(add(scale(e2, Math.cos(LANCE.pitch)), e1, -Math.sin(LANCE.pitch)), e3, -LANCE.out))
  // the pennant flies back and out from the shaft
  const fly = perpTo([-1, 0, 0.8], dir)
  return { fist, dir, fly, butt: add(fist, dir, -LANCE.back), tip: add(fist, dir, LANCE.len - LANCE.back) }
}

function lance(K: Kit) {
  const { fist, dir, fly, butt } = lanceRest()
  const at = (u: number) => add(butt, dir, u)
  const shaftL = LANCE.len - 0.2
  K.rigid('lance', placed(new THREE.CylinderGeometry(0.0125, 0.0175, shaftL, 14, 1, false), at(shaftL / 2), dir), 'handR')
  // a leather grip wrapped round the shaft at the fist
  K.rigid('grip', placed(new THREE.CylinderGeometry(0.0195, 0.0195, 0.15, 14, 1, false), add(fist, dir, -0.005), dir), 'handR')
  // the tin ferrule at the butt, the collar and the leaf-shaped tin head at the tip
  K.rigid('tin', placed(new THREE.CylinderGeometry(0.0185, 0.017, 0.05, 14), at(0.02), dir), 'handR')
  K.rigid('tin', placed(new THREE.CylinderGeometry(0.0145, 0.0135, 0.05, 14), at(shaftL - 0.01), dir), 'handR')
  const head = [
    [0.0, 0.0],
    [0.013, 0.0],
    [0.012, 0.03],
    [0.024, 0.075],
    [0.026, 0.1],
    [0.018, 0.15],
    [0.006, 0.19],
    [0.0, 0.205],
  ].map(([r, y]) => new THREE.Vector2(r!, y!))
  const blade = new THREE.LatheGeometry(head, 16)
  blade.scale(1, 1, 0.45)
  K.rigid('tin', placed(blade, at(shaftL + 0.012), dir), 'handR')

  // the pennant: a red swallowtail a little below the head, rippling as it flies back and out
  const n = norm(cross(dir, fly))
  const H = 0.2
  const Lf = 0.32
  const top = at(shaftL - 0.06)
  const grid: V3[][] = []
  for (let i = 0; i <= 8; i++) {
    const v = i / 8
    const row: V3[] = []
    for (let j = 0; j <= 14; j++) {
      const u = j / 14
      // the swallowtail: the middle of the fly end cut back
      const len = Lf * (1 - 0.34 * (1 - Math.abs(2 * v - 1)) * u ** 3)
      const h = H * (1 - 0.35 * u)
      const along = -(v * h + (H - h) / 2) - 0.02 * u * u
      const ripple = 0.022 * Math.sin(u * 7.5 - 0.6) * u + 0.006 * Math.sin(v * 3 + u * 4)
      row.push(add(add(add(top, dir, along), fly, u * len), n, ripple))
    }
    grid.push(row)
  }
  K.rigid('pennant', sheet(grid), 'handR')
}

// ── the shield (rodela) on the left forearm ──────────────────────────────────────────────────────────────────────
export const SHIELD_R = 0.224
/** the shield at rest (it rides forearmL): its centre, the way its face looks, and its own axes (u down the arm) */
export function shieldRest() {
  const j = joints(-1)
  const u = forearmDir(-1)
  const n = perpTo([0.5, 0, -0.86], u)
  const c = add(lerp3(j.elbow, j.wrist, 0.45), n, 0.064)
  return { c, n, u, v: cross(n, u) }
}

function shield(K: Kit) {
  const { c, n } = shieldRest()
  // a shallow dome with a rolled rim, bottom (its back, against the arm) to top (its face)
  const prof = [
    [0.0, -0.003],
    [SHIELD_R - 0.01, -0.003],
    [SHIELD_R, 0.002],
    [SHIELD_R + 0.002, 0.01],
    [SHIELD_R - 0.006, 0.017],
    [SHIELD_R - 0.024, 0.02],
    [0.15, 0.035],
    [0.08, 0.045],
    [0.0, 0.048],
  ].map(([r, y]) => new THREE.Vector2(r!, y!))
  K.rigid('shield', placed(new THREE.LatheGeometry(prof, 48), c, n), 'forearmL')
  // the boss in the middle
  const boss = [
    [0.0, 0.043],
    [0.04, 0.043],
    [0.038, 0.056],
    [0.026, 0.07],
    [0.0, 0.076],
  ].map(([r, y]) => new THREE.Vector2(r!, y!))
  K.rigid('shield', placed(new THREE.LatheGeometry(boss, 24), c, n), 'forearmL')
  // the arm strap behind it, round the forearm
  const f = forearmDir(-1)
  const j = joints(-1)
  const strap = new THREE.TorusGeometry(0.05, 0.0065, 6, 20)
  strap.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...f)))
  K.rigid('grip', strap.translate(...lerp3(j.elbow, j.wrist, 0.42)), 'forearmL')
}

/** `head`: which head option (./heads/index.ts); A is this file's own mask and basin */
export function buildQuijote(head: HeadKey = 'A'): Figure<string> {
  const K = new Kit([BASIN_BONE, PLUME_BONE, JAW_BONE])
  clothes(K)
  if (head === 'A') {
    mask(K)
    basin(K)
  } else {
    HEADS[head].build(K, { hatBone: 'basin', hatPivot: BASIN_BONE.pivot, plumeBone: 'plume', plumePivot: PLUME_BONE.pivot, jawBone: 'jaw', jawPivot: JAW_BONE.pivot, headC: HEAD_C })
  }
  lance(K)
  shield(K)
  return K.done('quijote')
}
