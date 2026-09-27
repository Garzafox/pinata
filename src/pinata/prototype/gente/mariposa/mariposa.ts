// PROTOTYPE — throwaway look test (see ../gente.ts): Mariposa, a little girl dressed as a monarch butterfly for the
// Michoacán monarch festival. Her head is a carved and painted monarch alebrije helmet-mask (./head.ts), its antennae
// on two bones of their own (they bob).
// Paper-and-wire costume wings on her back, forewings over hindwings, on a bone each off the chest so they flap.
// A black top printed with white dots, puff sleeves, an orange two-tier tutu printed like a wing (veins from the waist,
// a dotted black hem), white socks, black Mary Janes, two short pigtails with orange bows. Built in the adult kit's
// coordinates (../../humano/body.ts) with a child's big head, chunky hands and straight waist; the stage scales her
// down (Motion.size in ./pose.ts). Node-safe: baked on the dev server.
import * as THREE from 'three'
import { buildHead } from './head'
import { simplifyMesh } from '../../paper/simplify'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import {
  type BoneDef,
  type Figure,
  ARM,
  BELLY,
  CHEST,
  Kit,
  NO_INFO,
  SIDES,
  TORSO,
  add,
  cross,
  cut,
  fieldWith,
  footParts,
  grown,
  handParts,
  lerp3,
  joints,
  meshOf,
  mergeGeos,
  neckHole,
  norm,
  rbox,
  shoulders,
  side,
  skin,
  sleeve,
  sleeveEnd,
  sub,
  unionOf,
  within,
} from '../../humano/body'

type P2 = [number, number]
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]

/** thin tubes kept as they are (Kit thins only meshes without uvs); five-sided, they're thin */
function fine(paths: V3[][], r: number) {
  const g = mergeGeos(paths.map((pts) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 16, r, 5, false)))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2))
  return g
}

/** a piece thinned harder than Kit's own pass: big smooth shells, and pieces whose pattern is all painted */
function lean(geo: THREE.BufferGeometry, error: number, normal = 1.5) {
  const out = simplifyMesh(geo, { error, weights: { normal } })
  if (out !== geo) geo.dispose()
  return out
}

// ── the monarch's wing plan (the garden's monarca, ../../monarca/monarca.ts): x toward the head, s out from the body ──
/** forewing outline */
export const FORE: P2[] = [
  [0.1, 0.1], [0.155, 0.3], [0.22, 0.52], [0.28, 0.74], [0.33, 0.93], [0.35, 1.05], [0.3, 1.13], [0.19, 1.15], [0.06, 1.1],
  [-0.07, 1.01], [-0.18, 0.9], [-0.27, 0.79], [-0.32, 0.69], [-0.29, 0.58], [-0.2, 0.43], [-0.11, 0.27], [-0.03, 0.12],
]
/** hindwing outline, tucked under the forewing's inner margin (shrunk about its root, as the monarca's) */
const HIND_K = 0.9
export const HIND: P2[] = (
  [
    [0.03, 0.1], [0.04, 0.3], [-0.03, 0.5], [-0.14, 0.64], [-0.28, 0.71], [-0.42, 0.66], [-0.54, 0.56], [-0.63, 0.45],
    [-0.67, 0.34], [-0.63, 0.24], [-0.53, 0.18], [-0.38, 0.155], [-0.22, 0.13], [-0.08, 0.1],
  ] as P2[]
).map(([x, s]): P2 => [x * HIND_K, 0.1 + (s - 0.1) * HIND_K])
export const FORE_VEINS: P2[][] = [
  [[0.05, 0.12], [0.005, 0.28], [0.0, 0.45], [0.04, 0.58], [0.11, 0.64], [0.19, 0.655], [0.28, 0.64]],
  [[0.2, 0.655], [0.22, 0.8], [0.25, 0.94]],
  [[0.12, 0.645], [0.11, 0.82], [0.08, 1.0], [0.07, 1.1]],
  [[0.05, 0.595], [0.0, 0.77], [-0.06, 0.95], [-0.08, 1.02]],
  [[0.005, 0.45], [-0.07, 0.64], [-0.16, 0.84], [-0.19, 0.9]],
  [[0.0, 0.3], [-0.12, 0.5], [-0.24, 0.72], [-0.28, 0.79]],
]
const HIND_CELL: P2[] = [[-0.1, 0.15], [-0.2, 0.25], [-0.3, 0.35], [-0.38, 0.375], [-0.425, 0.33], [-0.4, 0.26], [-0.3, 0.2], [-0.19, 0.165]]
export const HIND_VEINS: P2[][] = ([
  [...HIND_CELL, HIND_CELL[0]!],
  [[-0.3, 0.35], [-0.29, 0.5], [-0.28, 0.66]],
  [[-0.37, 0.375], [-0.4, 0.5], [-0.43, 0.62]],
  [[-0.415, 0.355], [-0.49, 0.43], [-0.56, 0.5]],
  [[-0.425, 0.31], [-0.52, 0.31], [-0.62, 0.32]],
  [[-0.405, 0.26], [-0.49, 0.22], [-0.57, 0.19]],
] as P2[][]).map((v) => v.map((p): P2 => [p[0]! * HIND_K, 0.1 + (p[1]! - 0.1) * HIND_K]))
/** the wing root (the monarca's ROOT2) */
export const ROOT: P2 = [0.03, 0.1]

/** a Catmull–Rom curve through the control points, `per` samples per span */
export function spline(ctrl: P2[], per: number, closed: boolean): P2[] {
  const n = ctrl.length
  const at = (i: number): P2 => (closed ? ctrl[((i % n) + n) % n]! : ctrl[Math.min(n - 1, Math.max(0, i))]!)
  const out: P2[] = []
  const spans = closed ? n : n - 1
  for (let i = 0; i < spans; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let k = 0; k < per; k++) {
      const t = k / per
      const t2 = t * t
      const t3 = t2 * t
      const c = (a: number, b: number, cc: number, d: number) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3)
      out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  if (!closed) out.push(ctrl[n - 1]!)
  return out
}

/**
 * How a wing plan lies on a flat plane: `k` its size, `phi` how far it's turned up (the forewing's apex up and out, the
 * hindwing down and out). Plane coordinates (a out, b up) from plan (x, s): turned about ROOT by phi.
 */
export interface WingLay {
  k: number
  phi: number
}
export function toPlane(l: WingLay, x: number, s: number): P2 {
  const xs = x - ROOT[0]
  const ss = s - ROOT[1]
  const c = Math.cos(l.phi)
  const sn = Math.sin(l.phi)
  return [l.k * (ss * c - xs * sn), l.k * (ss * sn + xs * c)]
}

// ── the costume wings: flat paper plates on a wire, on a bone each off the chest ──────────────────────────────────
/** the costume's wing plan on the back: size and turn, where the root sits (right side), and how far back they sweep */
export const WINGS = {
  lay: { k: 0.6, phi: 0.36 } as WingLay,
  root: [-0.172, 1.11, 0.03] as V3,
  /** the plane's sweep back from straight across (rad) */
  sweep: 0.3,
  /** the plate's thickness */
  depth: 0.005,
}
/** the wing plane's axes for side s: out along the plane, up, and its normal (back for the right wing) */
export function wingAxes(s: number) {
  const out: V3 = [-Math.sin(WINGS.sweep), 0, s * Math.cos(WINGS.sweep)]
  const up: V3 = [0, 1, 0]
  return { out, up, n: norm(cross(out, up)) }
}
export const WING_BONES: BoneDef[] = SIDES.map((s) => ({ name: `wing${s > 0 ? 'R' : 'L'}`, parent: 'chest', pivot: [WINGS.root[0], WINGS.root[1], s * WINGS.root[2]] as V3 }))

/** one costume wing plate (the fore or hind plan) for side s, lying `off` along the plane's forward normal */
function wingPlate(plan: P2[], s: number, off: number) {
  const pts = spline(plan, 4, true).map(([x, sv]) => toPlane(WINGS.lay, x, sv))
  const shape = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)))
  const geo = new THREE.ExtrudeGeometry(shape, { depth: WINGS.depth, bevelEnabled: false, curveSegments: 1 })
  const { out, up, n } = wingAxes(s)
  // (out, up, n) is right-handed on both sides, so the plate keeps its winding; n points back on the right, forward on
  // the left: centre the plate's thickness on the plane and push it `off` toward the front
  const fwd = scale(n, Math.sign(n[0]) || 1)
  const o = add(add([WINGS.root[0], WINGS.root[1], s * WINGS.root[2]], n, -WINGS.depth / 2), fwd, off)
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...out), new THREE.Vector3(...up), new THREE.Vector3(...n)).setPosition(o[0], o[1], o[2])
  geo.applyMatrix4(m)
  geo.computeVertexNormals()
  return geo
}

/** two antenna bones on the head (a head option hangs its antennae on them; the clips bob them) */
export const ANT_BONES: BoneDef[] = SIDES.map((s) => ({ name: `ant${s > 0 ? 'R' : 'L'}`, parent: 'head', pivot: [0.03, 1.77, s * 0.05] as V3 }))

// ── the tutu ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** two tiers, each a hollow bell measured as ρ = hypot((x − cx)/sq, z): an over-tier flaring wide, a longer one under */
export interface Tier {
  top: number
  hem: number
  r0: number
  r1: number
  pow: number
  /** scallops round the hem, and how deep */
  lobes: number
  lobe: number
}
export const SKIRT = { cx: -0.004, sq: 0.9, half: 0.0075 }
export const TIERS: Tier[] = [
  { top: 0.905, hem: 0.62, r0: 0.19, r1: 0.145, pow: 1.0, lobes: 10, lobe: 0.03 },
  { top: 0.86, hem: 0.49, r0: 0.19, r1: 0.12, pow: 0.9, lobes: 12, lobe: 0.028 },
]
export const tierR = (T: Tier, y: number) => T.r0 + T.r1 * clamp01((T.top - y) / (T.top - T.hem)) ** T.pow
/** each tier narrows side to side toward its hem (round at the waist), so her hanging hands stay clear of it */
export const SZ = 0.2
export const tierSz = (T: Tier, y: number) => 1 - SZ * clamp01((T.top - y) / (T.top - T.hem))
/** the hem's height at angle th: scalloped, rounded lobes */
export const tierHem = (T: Tier, th: number) => T.hem + T.lobe * (1 - Math.abs(Math.cos((th * T.lobes) / 2))) ** 0.6
function tierPart(T: Tier): Part {
  return {
    name: 'tier',
    k: 0,
    bc: [SKIRT.cx, (T.top + T.hem) / 2, 0],
    br: 0.5,
    dist(x, y, z) {
      const dx = (x - SKIRT.cx) / SKIRT.sq
      const zz = z / tierSz(T, y)
      const rho = Math.hypot(dx, zz)
      const th = Math.atan2(zz, dx)
      const shell = (Math.abs(rho - tierR(T, y)) - SKIRT.half) * 0.7
      return Math.max(shell, y - T.top, tierHem(T, th) - y)
    },
    info: NO_INFO,
  }
}
export const SKIRT_BONE: BoneDef = { name: 'skirt', parent: 'pelvis', pivot: [SKIRT.cx, 0.88, 0] }


/** the puff sleeves end this far down the upper arm (see sleeve's `until`) */
export const SLEEVE_UNTIL = -0.42
/** the socks' tops and the shoes' upper line */
export const SOCK_TOP = 0.15

// ── the figure ───────────────────────────────────────────────────────────────────────────────────────────────────
export function buildMariposa(): Figure<string> {
  const K = new Kit([SKIRT_BONE, ...WING_BONES, ...ANT_BONES])

  // chubby child's arms with big soft hands, bare only below the puff sleeves
  for (const s of SIDES) {
    const j = joints(s)
    const { at, dir } = sleeveEnd(s, SLEEVE_UNTIL)
    const arm: Part[] = [tube('upperarm', [j.shoulder, j.elbow], [0.056, 0.047], 0), tube('forearm', [j.elbow, j.wrist], [0.047, 0.035], 0.02), ...handParts(s, 0.0035)]
    const bare = arm.map((p) => cut(p, add(at, dir, -0.03), scale(dir, -1)))
    // the arm alone: the skin starts inside the sleeve, well down the upper arm, and any share of the chest there held
    // it back as the arm rose, a wedge of skin hanging into the armpit under the sleeve (the user)
    // (weighted on the fine mesh, then thinned: the fingers keep their shape)
    K.pieces.push({ key: 'skin', geo: lean(skin(meshOf(bare, { h: 0.0055 }), side(s, ...ARM), false, 0.015), 0.0075, 2.2) })
  }
  K.neck()

  // legs: bare from inside the tutu down to the socks (thigh, knee, shin), white socks with a folded cuff, black Mary
  // Janes with a strap over the instep
  for (const s of SIDES) {
    const j = joints(s)
    const leg: Part[] = [tube('thigh', [j.hip, j.knee], [0.076, 0.056], 0), tube('shin', [j.knee, j.calf, j.ankle], [0.056, 0.058, 0.04], 0.03)]
    const bare = leg.map((p) => cut(cut(p, [0, 0.64, 0], [0, 1, 0]), [0, SOCK_TOP - 0.03, 0], [0, -1, 0]))
    K.pieces.push({ key: 'skin', geo: lean(skin(meshOf(bare, { h: 0.0055 }), [...side(s, 'thigh', 'shin', 'foot')], false, 0.015), 0.0055, 2.2) })
    const feet = footParts(s).filter((p) => p.name !== 'toe')
    const z = s * 0.1
    const shin = tube('shin', [j.ankle, j.calf], [0.04, 0.058], 0)
    const sockU = unionOf('sock', [shin, ...feet])
    const sock = within(grown(sockU, 0.005), rbox('band', [0, SOCK_TOP / 2 + 0.02, z], [0.3, SOCK_TOP / 2 - 0.02, 0.2], 0.002, 0))
    const cuff: Part = {
      ...grown(tube('cuff', [[0, SOCK_TOP - 0.035, z], [-0.004, SOCK_TOP + 0.003, z]], [0.042, 0.046], 0), 0.008),
      k: 0.006,
    }
    K.pieces.push({ key: 'sock', geo: lean(skin(meshOf([sock, cuff], { h: 0.0048 }), side(s, 'shin', 'foot'), true, 0.045), 0.0045, 2.2) })
    // the shoe: a sole and a round toe box grown from the foot, a heel
    const last = unionOf('last', [...feet.filter((p) => p.name !== 'ankleIn' && p.name !== 'ankleOut'), ellipsoid('toebox', [0.11, 0.03, z + s * 0.002], [0.066, 0.032, 0.058], 0.035)])
    const upperLine: Part = { name: 'line', k: 0, bc: [0.05, 0.05, z], br: 0.2, dist: (x, y) => y - Math.max(0.05, 0.046 + 0.45 * (x - 0.035)), info: NO_INFO }
    const shoe: Part[] = [within(grown(last, 0.011), upperLine), ellipsoid('welt', [0.05, 0.012, z + s * 0.002], [0.142, 0.014, 0.07], 0.012)]
    K.cloth('shoe', lean(meshOf(shoe, { h: 0.0042 }), 0.0055), side(s, 'foot', 'toes'))
    // the strap: a band of the sock's own surface lifted a little, over the instep from the shoe's upper on one side to
    // the other (kept below the ankle), riding with the sock
    const band: Part = {
      name: 'strapband',
      k: 0,
      bc: [0.045, 0.07, z],
      br: 0.15,
      // a slab leaning forward over the instep, so the strap crosses its top on the slant (never up the ankle); below the shoe's upper it's hidden
      dist: (x, y) => Math.max(Math.abs((x - 0.045) * 0.944 - (y - 0.07) * 0.33) - 0.0095, 0.03 - y, y - 0.108),
      info: NO_INFO,
    }
    const strap = within(grown(sockU, 0.0085), band)
    K.cloth('shoe', lean(meshOf([strap], { h: 0.0035 }), 0.004), side(s, 'shin', 'foot'))
    // a round button seated on the strap's outer side
    const hit = hitSurface(fieldWith([strap]), [0.047, 0.064, z + s * 0.2], [0, 0, -s])
    const bn = hit.n
    const bt = norm(cross(bn, [0, 1, 0]))
    K.cloth('button', lean(meshOf([ellipsoid('button', add(hit.p, bn, 0.001), [0.0045, 0.0105, 0.0105], 0, [bn, norm(cross(bt, bn)), bt])], { h: 0.002 }), 0.0012), side(s, 'shin', 'foot'))
  }

  // the top: a child's straight body (the belly as full as the chest), a round neck, shoulders over the puff sleeves'
  // caps; it runs down inside the tutu
  const top: Part[] = [CHEST(0.018), BELLY(0.026), ...shoulders(0.018)]
  const topGeo = meshOf([cut(unionOf('top', top), [0, 0.82, 0], [0, -1, 0])], { h: 0.0072, holes: [neckHole(1.262, 0.064)], holeK: 0.02 })
  K.pieces.push({ key: 'top', geo: lean(skin(topGeo, TORSO, true, 0.045), 0.0085, 2.2) })
  // the puff sleeves (Kit's sleeves, thinned harder: their pattern is painted)
  for (const s of SIDES)
    K.pieces.push({ key: 'sleeve', geo: lean(skin(meshOf([sleeve(s, SLEEVE_UNTIL, [0.078, 0.07, 0.068])], { h: 0.007 }), side(s, 'upperarm', 'forearm'), true, 0.045), 0.007, 2.2) })

  // the tutu: two hollow tiers on the skirt's bone, the wider one on top
  for (const [i, T] of TIERS.entries()) K.rigid(i === 0 ? 'tutu' : 'skirt', lean(meshOf([tierPart(T)], { h: 0.006 }), 0.0075), SKIRT_BONE.name)
  // a waistband standing clear of the over-tier: a lathed ring with rounded edges, squashed to the skirt's oval
  const prof: THREE.Vector2[] = []
  for (let i = 0; i <= 10; i++) {
    // a rounded rectangle, 0.022 thick and 0.04 tall, round the loop from the bottom inside
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const [c, sn] = [Math.cos(a), Math.sin(a)]
    const sq = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45
    prof.push(new THREE.Vector2(0.205 - 0.011 * sq(c), 0.898 + 0.02 * sq(sn)))
  }
  const ring = new THREE.LatheGeometry(prof, 26)
  ring.scale(SKIRT.sq, 1, 1)
  ring.translate(SKIRT.cx, 0, 0)
  K.rigid('band', ring, SKIRT_BONE.name)

  // ── the costume wings ──────────────────────────────────────────────────────────────────────────────────────────
  for (const s of SIDES) {
    const bone = `wing${s > 0 ? 'R' : 'L'}`
    // the forewing lies behind the hindwing (over it, seen from the back)
    K.rigid('hindwing', wingPlate(HIND, s, 0.005), bone)
    K.rigid('forewing', wingPlate(FORE, s, -0.004), bone)
    // the wire round each plate's edge
    for (const [plan, off] of [[HIND, 0.005], [FORE, -0.004]] as const) {
      const { out, up, n } = wingAxes(s)
      const fwd = scale(n, Math.sign(n[0]) || 1)
      const o = add([WINGS.root[0], WINGS.root[1], s * WINGS.root[2]], fwd, off)
      const loop = spline(plan, 5, true).map(([x, sv]) => {
        const [a, b] = toPlane(WINGS.lay, x, sv)
        return add(add(o, out, a), up, b)
      })
      K.rigid('wire', fine([[...loop, loop[0]!]], 0.0042), bone)
    }
  }
  // the costume's butterfly body between the wings, on her back: a padded black body dotted white, with the roots in it
  const bx = WINGS.root[0] + 0.012
  const body: Part[] = [
    ellipsoid('thorax', [bx, 1.1, 0], [0.036, 0.075, 0.044], 0),
    ellipsoid('abdomen', [bx - 0.004, 0.975, 0], [0.028, 0.075, 0.032], 0.03),
    ellipsoid('head', [bx - 0.002, 1.19, 0], [0.028, 0.03, 0.032], 0.015),
  ]
  K.rigid('wingbody', lean(meshOf(body, { h: 0.004 }), 0.004), 'chest')
  // elastic straps from the body over each shoulder to the front of the armpit, grown on the top's own union
  const topU = unionOf('top', top)
  for (const s of SIDES) {
    const strap: Part = {
      name: 'strap',
      k: 0,
      bc: [0, 1.15, s * 0.12],
      br: 0.3,
      // a band round the shoulder, in the plane leaning out from the neck toward the armpit
      dist: (x, y, z) => {
        const nrm = norm([0, 0.55, s * 1])
        const d = (x - 0) * 0 + (y - 1.14) * nrm[1] + (z - s * 0.13) * nrm[2]
        return Math.abs(d) - 0.011
      },
      info: NO_INFO,
    }
    // (a strap barely bends: thinned hard before it's weighted)
    // on the chest alone: shared with the upper arm, it stretched into a flap under the arm when the arm rose
    K.cloth('strap', lean(meshOf([within(grown(topU, 0.006), strap)], { h: 0.008 }), 0.016), ['chest'])
  }

  // ── the head: the monarch alebrije helmet (./head.ts) ─────────────────────────────────────────────────────────
  buildHead(K)

  return K.done('mariposa')
}
