// PROTOTYPE — throwaway look test (see ../gente.ts): Don Quijote de la Mancha, the dreamy knight (Guanajuato, home of
// the Festival Cervantino, is Mexico's Quijote capital). The head is the character: a carved and painted wooden figure
// with a pyramid nose, a hinged jaw that talks, and Mambrino's basin (./head.ts, picked from five options; the others
// are in the history). A punched-tin (hojalata) breastplate over a faded slate doublet, a white ruff, puffed sleeves
// with lace cuffs, paned breeches over thin hose, tall cavalier boots. A long lance with a tin tip and a red pennant in
// the right hand, a big round punched-tin shield (rodela) on the left forearm. The figure is tall and thin: the stage
// scales the one adult kit (./pose.ts MOTION.size), and the clothes here are cut lean. Built on the humans' body kit
// (../../humano/body.ts, docs/pinata-humans.md). Node-safe: baked on the dev server.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import { B_BASIN, buildHead } from './head'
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
  sleeve,
  sleeveEnd,
  smax,
  sub,
  unionOf,
  within,
} from '../../humano/body'

// ── numbers the paint (./paint.ts) and the clip (./pose.ts) read ─────────────────────────────────────────────────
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
/** Mambrino's basin rides its own bone off the head (the clips wobble it): pivot at its base's centre */
export const BASIN_BONE: BoneDef = { name: 'basin', parent: 'head', pivot: B_BASIN.c }
/** the jaw's hinge, under the ears: the carved chin and beard hang on it (./head.ts), and the recite clip
 * opens it on the syllables */
export const JAW_BONE: BoneDef = { name: 'jaw', parent: 'head', pivot: [0.0, 1.47, 0] }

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
function lean(geo: THREE.BufferGeometry, error = 0.0045, normal = 1.8) {
  const out = simplifyMesh(geo, { error, weights: { normal } })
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
  const N = PLEATS * 7
  const ROWS = 5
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
  // (Kit.bareArms, thinned a little harder: the carved wood is paint; from inside the lace cuff down, riding the arm alone)
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, UNTIL)
    const parts = armParts(s).map((p) => cut(p, add(at, dir, -0.03), [-dir[0], -dir[1], -dir[2]]))
    K.add('skin', lean(meshOf(parts, { h: 0.0055 }), 0.0032), side(s, ...ARM))
  }
  K.neck()

  // the doublet: lean, to the waist, a small stand collar; only its shoulders and a strip above the plate show
  const doublet: Part[] = [CHEST(0.012), cut(BELLY(0.008), [0, 0.83, 0], [0, -1, 0]), ...shoulders(0.012), ringY('collar', [0.014, 1.238, 0], 0.058, 0.013, 0.012, 0.95)]
  K.cloth('doublet', lean(meshOf(doublet, { h: 0.0085, holes: [neckHole(1.27, 0.064)] }), 0.0065, 1.3), TORSO)

  // puffed sleeves on their own (the cap stands proud of the shoulder), lace cuffs at the wrists
  // (each thinned a little harder than Kit.sleeves would: the quilting is paint)
  for (const s of SIDES) K.cloth('sleeve', lean(meshOf([sleeve(s, UNTIL, [0.07, 0.05, 0.043])], { h: 0.007 }), 0.0055), side(s, 'upperarm', 'forearm'))
  for (const s of SIDES) {
    const end = sleeveEnd(s, UNTIL)
    // a lace frill flaring from under the sleeve's hem over the wrist, and the band that gathers it; both ride the
    // forearm alone, rigid (weighted to the hand too, they tore as the wrist bent)
    const fore = s > 0 ? 'forearmR' : 'forearmL'
    K.rigid('lace', laceFrill(add(end.at, end.dir, -0.008), end.dir), fore)
    // the sleeve's open end closed by a linen lining round the wrist, so no dark gap shows between frill and arm
    const lining = new THREE.RingGeometry(0.028, 0.045, 30, 1)
    lining.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...end.dir)))
    lining.setAttribute('uv', lining.attributes.uv!)
    K.rigid('lace', lining.translate(...add(end.at, end.dir, -0.002)), fore)
    const band = new THREE.TorusGeometry(0.043, 0.0075, 6, 24)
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
  K.cloth('cuirass', lean(meshOf(plateParts, { h: 0.0055 }), 0.0062, 1.35), TORSO)

  // the ruff (gorguera): a pleated white ring round the neck
  K.cloth('ruff', pleatMesh(RUFF.c, [0, 1, 0], RUFF.R, 0.05, 0.028, RUFF.pleats, 0.3, 4, 6), ['chest', 'neck'])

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
  K.cloth('breeches', lean(meshOf(breeches, { h: 0.0075, bumps: ribs }), 0.0072, 1.45), ['pelvis', 'spine', ...both('thigh', 'shin')])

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
    K.cloth('hose', lean(meshOf([hose, kneecap], { h: 0.005 }), 0.0055, 1.3), side(s, 'thigh', 'shin'))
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
    K.cloth('boot', lean(meshOf(boot, { h: 0.0055, holes: [mouth], holeK: 0.006 }), 0.0085, 1.3), side(s, 'shin', 'foot', 'toes'))
  }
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
  K.rigid('shield', placed(new THREE.LatheGeometry(prof, 40), c, n), 'forearmL')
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

export function buildQuijote(): Figure<string> {
  const K = new Kit([BASIN_BONE, JAW_BONE])
  clothes(K)
  buildHead(K, { hatBone: BASIN_BONE.name, jawBone: JAW_BONE.name })
  lance(K)
  shield(K)
  return K.done('quijote')
}
