// PROTOTYPE — throwaway look test (see ../gente.ts): Mariposa, a little girl dressed as a monarch butterfly for the
// Michoacán monarch festival. A round papier-mâché head-mask: a black hood dotted white (the monarch's head) framing a
// peach face, a monarch painted across the upper face with its wings spread over her big glancing eyes (orange panes,
// smooth black veins, a white-dotted black border, the garden's monarca's own wing plan) and its dotted body down the
// forehead; a small smile, rosy cheeks. Two antennae on thin stalks with black pom balls (each on its own bone, so they
// bob). Paper-and-wire costume wings on her back, forewings over hindwings, on a bone each off the chest so they flap.
// A black top printed with white dots, puff sleeves, an orange two-tier tutu printed like a wing (veins from the waist,
// a dotted black hem), white socks, black Mary Janes, two short pigtails with orange bows. Built in the adult kit's
// coordinates (../../humano/body.ts) with a child's big head, chunky hands and straight waist; the stage scales her
// down (Motion.size in ./pose.ts). Node-safe: baked on the dev server.
import * as THREE from 'three'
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
  neckHole,
  norm,
  rbox,
  shoulders,
  side,
  sleeveEnd,
  strands,
  sub,
  unionOf,
  within,
} from '../../humano/body'

type P2 = [number, number]
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]

/** thin tubes kept as they are (Kit thins only meshes without uvs) */
function fine(paths: V3[][], r: number) {
  const g = strands(paths, r)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2))
  return g
}

/** a piece thinned harder than Kit's own pass, for big smooth rigid shells (the skirt's tiers) */
function lean(geo: THREE.BufferGeometry, error: number) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.5 } })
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
  const pts = spline(plan, 8, true).map(([x, sv]) => toPlane(WINGS.lay, x, sv))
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

// ── the mask ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** the mask's centre (its paint measures round it) and its plain shape: a child's round head, full cheeks, small chin */
export const MASK_C: V3 = [0.035, 1.555, 0]
export const MASK_R = 0.232
function maskParts(): Part[] {
  return [
    ellipsoid('cranium', MASK_C, [0.222, MASK_R, 0.236], 0),
    ellipsoid('cheeks', [0.075, 1.445, 0], [0.18, 0.15, 0.205], 0.09),
    ellipsoid('chin', [0.118, 1.375, 0], [0.105, 0.075, 0.12], 0.06),
  ]
}
const PLAIN = fieldOf(maskParts())
const onMask = (y: number, z: number) => hitSurface(PLAIN, [0.7, y, z], [-1, 0, 0])

export const EYE_R = 0.052
/** the face's features on the plain mask (the paint uses them too) */
export const FACE = {
  eyes: SIDES.map((s) => onMask(1.5, s * 0.092)),
  nose: onMask(1.438, 0),
}

/** the antennae: a stalk from the crown curving up, out and forward, a pom ball at the tip; a bone each at the base */
function antennaPath(s: number): V3[] {
  return [
    [0.03, 1.765, s * 0.05],
    [0.05, 1.86, s * 0.075],
    [0.085, 1.95, s * 0.11],
    [0.135, 2.01, s * 0.145],
    [0.18, 2.035, s * 0.165],
  ]
}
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

/** which way each pigtail points (side s): out, a little down and back */
export const PIGTAIL_DIR = (s: number): V3 => norm([-0.5, -0.5, s])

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
    K.add('skin', meshOf(bare, { h: 0.0055 }), ['chest', ...side(s, ...ARM)])
  }
  K.neck()

  // legs: bare from inside the tutu down to the socks (thigh, knee, shin), white socks with a folded cuff, black Mary
  // Janes with a strap over the instep
  for (const s of SIDES) {
    const j = joints(s)
    const leg: Part[] = [tube('thigh', [j.hip, j.knee], [0.076, 0.056], 0), tube('shin', [j.knee, j.calf, j.ankle], [0.056, 0.058, 0.04], 0.03)]
    const bare = leg.map((p) => cut(cut(p, [0, 0.64, 0], [0, 1, 0]), [0, SOCK_TOP - 0.03, 0], [0, -1, 0]))
    K.add('skin', meshOf(bare, { h: 0.0045 }), [...side(s, 'thigh', 'shin', 'foot')])
    const feet = footParts(s).filter((p) => p.name !== 'toe')
    const z = s * 0.1
    const shin = tube('shin', [j.ankle, j.calf], [0.04, 0.058], 0)
    const sockU = unionOf('sock', [shin, ...feet])
    const sock = within(grown(sockU, 0.005), rbox('band', [0, SOCK_TOP / 2 + 0.02, z], [0.3, SOCK_TOP / 2 - 0.02, 0.2], 0.002, 0))
    const cuff: Part = {
      ...grown(tube('cuff', [[0, SOCK_TOP - 0.035, z], [-0.004, SOCK_TOP + 0.003, z]], [0.042, 0.046], 0), 0.008),
      k: 0.006,
    }
    K.cloth('sock', meshOf([sock, cuff], { h: 0.0048 }), side(s, 'shin', 'foot'))
    // the shoe: a sole and a round toe box grown from the foot, a heel
    const last = unionOf('last', [...feet.filter((p) => p.name !== 'ankleIn' && p.name !== 'ankleOut'), ellipsoid('toebox', [0.11, 0.03, z + s * 0.002], [0.066, 0.032, 0.058], 0.035)])
    const upperLine: Part = { name: 'line', k: 0, bc: [0.05, 0.05, z], br: 0.2, dist: (x, y) => y - Math.max(0.05, 0.046 + 0.45 * (x - 0.035)), info: NO_INFO }
    const shoe: Part[] = [within(grown(last, 0.011), upperLine), ellipsoid('welt', [0.05, 0.012, z + s * 0.002], [0.142, 0.014, 0.07], 0.012)]
    K.cloth('shoe', lean(meshOf(shoe, { h: 0.0042 }), 0.0035), side(s, 'foot', 'toes'))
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
    K.cloth('shoe', lean(meshOf([strap], { h: 0.0035 }), 0.002), side(s, 'shin', 'foot'))
    // a round button seated on the strap's outer side
    const hit = hitSurface(fieldWith([strap]), [0.047, 0.064, z + s * 0.2], [0, 0, -s])
    const bn = hit.n
    const bt = norm(cross(bn, [0, 1, 0]))
    K.cloth('button', meshOf([ellipsoid('button', add(hit.p, bn, 0.001), [0.0045, 0.0105, 0.0105], 0, [bn, norm(cross(bt, bn)), bt])], { h: 0.002 }), side(s, 'shin', 'foot'))
  }

  // the top: a child's straight body (the belly as full as the chest), a round neck, shoulders over the puff sleeves'
  // caps; it runs down inside the tutu
  const top: Part[] = [CHEST(0.018), BELLY(0.026), ...shoulders(0.018)]
  K.cloth('top', meshOf([cut(unionOf('top', top), [0, 0.82, 0], [0, -1, 0])], { h: 0.0072, holes: [neckHole(1.262, 0.064)], holeK: 0.02 }), TORSO)
  K.sleeves('sleeve', SLEEVE_UNTIL, [0.078, 0.07, 0.068])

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
  const ring = new THREE.LatheGeometry(prof, 40)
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
  K.rigid('wingbody', meshOf(body, { h: 0.004 }), 'chest')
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
    K.cloth('strap', lean(meshOf([within(grown(topU, 0.006), strap)], { h: 0.0045 }), 0.006), ['chest', ...side(s, 'upperarm')])
  }

  // ── the mask: rigid on the head ────────────────────────────────────────────────────────────────────────────────
  const sockets = FACE.eyes.map((e) => ellipsoid('socket', add(e.p, e.n, 0.004), [0.053, 0.053, 0.053], 0))
  const nose = ellipsoid('nose', add(FACE.nose.p, FACE.nose.n, -0.004), [0.022, 0.02, 0.026], 0.02)
  K.rigid('mask', meshOf([...maskParts(), nose], { h: 0.0055, holes: sockets, holeK: 0.012 }))
  // big eyes set in the sockets
  for (const e of FACE.eyes) {
    const g = new THREE.SphereGeometry(EYE_R, 22, 14)
    g.translate(...add(e.p, e.n, -0.035))
    K.rigid('eye', g)
  }

  // the antennae: stalks, a bead at each root, pom balls
  for (const s of SIDES) {
    const bone = `ant${s > 0 ? 'R' : 'L'}`
    const path = antennaPath(s)
    K.rigid('antenna', fine([path], 0.0085), bone)
    const tip = path[path.length - 1]!
    const dir = norm(sub(tip, path[path.length - 2]!))
    K.rigid('pom', meshOf([ellipsoid('pom', add(tip, dir, 0.022), [0.036, 0.036, 0.036], 0)], { h: 0.004 }), bone)
    K.rigid('antenna', meshOf([ellipsoid('bead', [0.028, 1.772, s * 0.05], [0.018, 0.012, 0.018], 0)], { h: 0.003 }), 'head')
  }

  // two short bunches sticking out from under the mask's sides, tied with orange bows on their fronts
  const hair: Part[] = []
  const tails: Part[] = []
  const bows: Part[] = []
  // the hair at the nape below the mask
  hair.push(within(grown(tube('nape', [[0, 1.26, 0], [0.012, 1.42, 0]], [0.052, 0.047], 0), 0.012), { name: 'back', k: 0, bc: [0, 1.35, 0], br: 0.2, dist: (x, y) => Math.max(x + 0.01, 1.285 - y), info: NO_INFO }))
  for (const s of SIDES) {
    // a short braid: a chain of lobes leaning left and right in turn, from the tie out and down behind the shoulder,
    // tied off above a tapered tuft
    const root: V3 = [-0.05, 1.405, s * 0.15]
    const tie: V3 = [-0.058, 1.4, s * 0.198]
    const dir: V3 = PIGTAIL_DIR(s)
    tails.push(tube('root', [root, tie], [0.028, 0.019], 0.01))
    const path: V3[] = [tie, add(tie, dir, 0.035), add(add(tie, dir, 0.07), [0, -0.012, 0]), add(add(tie, dir, 0.098), [0, -0.03, 0])]
    let prev = path[0]!
    let n = 0
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!
      const b = path[i]!
      const steps = Math.ceil(Math.hypot(...sub(b, a)) / 0.019)
      for (let k = 1; k <= steps; k++) {
        const p = lerp3(a, b, k / steps)
        const along = norm(sub(p, prev))
        const acr = norm(cross(along, [1, 0, 0]))
        const lr = n++ % 2 ? 1 : -1
        const r = 0.0235 - 0.006 * ((i - 1 + k / steps) / (path.length - 1))
        const c = add(p, acr, lr * 0.006)
        tails.push(squashed(ellipsoid('lobe', c, [r, r, r], 0.005), c, along, 0.78))
        prev = p
      }
    }
    const end = path[path.length - 1]!
    const ed = norm(sub(end, path[path.length - 2]!))
    tails.push(ellipsoid('band', add(end, ed, 0.012), [0.012, 0.012, 0.012], 0.004))
    tails.push(tube('tuft', [add(end, ed, 0.014), add(add(end, ed, 0.042), [0, -0.006, 0])], [0.015, 0.004], 0.008))
    tails.push(ellipsoid('tie', tie, [0.02, 0.02, 0.013], 0.006))
    // the bow on the tie's front: a knot, two loops up and down, two short tails
    const fwd: V3 = norm([1, 0.05, s * 0.3])
    const c = add(tie, fwd, 0.017)
    const acr: V3 = norm(cross(fwd, [0, 1, 0]))
    bows.push(ellipsoid('knot', c, [0.009, 0.011, 0.011], 0.004))
    for (const k of [1, -1]) bows.push(ellipsoid('loop', add(add(c, [0, k * 0.024, 0]), fwd, -0.004), [0.009, 0.022, 0.017], 0.008, [fwd, [0, 1, 0], acr]))
    for (const k of [1, -1]) bows.push(tube('tail', [c, add(add(c, [0, -0.02, 0]), acr, 0.012 * k), add(add(c, [0, -0.036, 0]), acr, 0.02 * k)], [0.008, 0.008, 0.006], 0.005))
  }
  K.rigid('hair', lean(meshOf(hair, { h: 0.0045 }), 0.004))
  K.rigid('pigtail', lean(meshOf(tails, { h: 0.003 }), 0.0025))
  K.rigid('bow', meshOf(bows, { h: 0.0032 }))

  return K.done('mariposa')
}
