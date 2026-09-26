// PROTOTYPE — throwaway look test (see ./index.ts): Mariposa's head option B, "Tallada". A carved and painted wooden
// folk figure, from the carver who made the garden's Don Quijote and Sancho (../../quijote/head.ts, ../../sancho/), but a
// sweet little girl: a round child's face cut in soft chisel planes (a big forehead, apple cheeks, a small round chin),
// a small carved button nose planed at the tip, painted eyes on carved balls set in shallow sockets (thin lids, a black
// outline, glancing and blinking), round rosy spots and a small painted smile (./b.paint.ts). Dark brown hair carved in
// grooved locks: straight bangs with scalloped lock ends, a bob round the back, two short bunches sticking out at the
// sides, each tied with a carved orange bow on its front. A carved headband across the crown, a little monarch perched
// on it (a carved body, two small wing plates painted like the garden monarca's), and two carved antennae with ball tips
// on the 'antR' / 'antL' bones. All in the kit's coordinates (the stage scales her by 0.6). Node-safe: baked.
import * as THREE from 'three'
import { type Part, type PartInfo, type V3, ellipsoid, fieldOf, hitSurface, tube } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import { NO_INFO, SIDES, add, cross, grown, meshOf, norm, smax, sub, unionOf, within, fieldWith } from '../../../humano/body'
import type { Kit } from '../../../humano/body'
import { FORE, HIND, spline, toPlane, type WingLay } from '../mariposa'
import type { MariposaHead } from './index'

// ── numbers the paint (./b.paint.ts) reads ─────────────────────────────────────────────────────────────────────────
/** the painted eyes: height and spread on the face, the balls' radius, how deep they sit */
export const B_EYE = { y: 1.523, z: 0.064, r: 0.033, sink: 0.022 }
/** the carved lids' edges (fraction of the ball's radius above / below its middle): thin, a wide-open child's eye */
export const B_LIDS = { upper: 0.6, lower: -0.62 }
/** the hair's locks round the head: how many crests round, the axis they fan round (x, z of a vertical line) */
export const HAIR = { locks: 11, ax: -0.03, t: 0.021 }
/** the painted smile: its middle's height, its half-width, how much it curves up */
export const SMILE = { y: 1.436, w: 0.022, curve: 16 }
/** the band's plane: its normal (leaning back at the top) and a point on it */
export const BAND = { n: norm([1, 0.22, 0]), p: [0.058, 1.77, 0] as V3, half: 0.013, lift: 0.011 }
/** the little monarch on the band: the wing plates' size and turn (plan → plane, as the costume's), their root */
export const HWING = { lay: { k: 0.12, phi: 0.2 } as WingLay, depth: 0.0045 }
/**
 * The head is designed in its own frame (the numbers above, and every piece below) and grown G× about O, a point by the
 * crown, onto the kit: a child's big head, grown down over the neck (a short child's neck), the crown and the antennae's
 * bones staying where they are. The paint maps back (toD in ./b.paint.ts).
 */
export const GROW = { G: 1.27, O: [0.02, 1.81, 0] as V3 }
function toKit(geo: THREE.BufferGeometry) {
  const [ox, oy, oz] = GROW.O
  geo.translate(-ox, -oy, -oz)
  geo.scale(GROW.G, GROW.G, GROW.G)
  geo.translate(ox, oy, oz)
  return geo
}

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const perpTo = (hint: V3, axis: V3) => norm(sub(hint, scale(axis, dot(hint, axis))))
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number, k = 0): Part {
  return { name, k, bc, br, dist, info: NO_INFO }
}
/** thinned a little harder than Kit's own pass (the grooves are painted too) */
function lean(geo: THREE.BufferGeometry, error: number) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.8 } })
  if (out !== geo) geo.dispose()
  return out
}
/** a three.js primitive kept as it is (Kit thins only meshes without uvs) */
function placed(geo: THREE.BufferGeometry, c: V3) {
  geo.translate(...c)
  return geo
}

// ── the carved head ──────────────────────────────────────────────────────────────────────────────────────────────
/** a child's round head: a big cranium and round back, a small face under it, apple cheeks, a small round chin */
const CRANIUM = () => [ellipsoid('cranium', [0.012, 1.59, 0], [0.166, 0.166, 0.158], 0), ellipsoid('occiput', [-0.028, 1.575, 0], [0.152, 0.148, 0.15], 0.05)]
const FACE = () => [
  ellipsoid('face', [0.06, 1.49, 0], [0.114, 0.1, 0.145], 0.06),
  ...SIDES.map((s) => ellipsoid('cheek', [0.114, 1.466, s * 0.08], [0.06, 0.054, 0.062], 0.035)),
  ellipsoid('chin', [0.122, 1.42, 0], [0.042, 0.032, 0.07], 0.04),
]

/** the soft chisel planes, each cut `depth` into the smooth head along its normal, aimed through a point inside */
const FACETS: [V3, V3, number][] = [
  // the forehead's front (under the bangs), the temples
  [[0.95, 0.3, 0], [0.02, 1.62, 0], 0.005],
  ...SIDES.flatMap((s): [V3, V3, number][] => [
    [[0.5, 0.35, s * 0.8], [0.02, 1.62, 0], 0.006],
    // the cheek's front and side planes, the plane under the cheek toward the chin, the jaw's side
    [[0.86, 0.06, s * 0.5], [0.08, 1.475, s * 0.03], 0.006],
    [[0.3, 0.02, s * 0.95], [0.04, 1.48, 0], 0.007],
    [[0.55, -0.5, s * 0.67], [0.06, 1.44, 0], 0.004],
    [[0.1, -0.35, s * 0.93], [0.02, 1.44, 0], 0.005],
  ]),
  // the chin's front and underside
  [[0.95, -0.3, 0], [0.1, 1.415, 0], 0.004],
  [[0.3, -0.95, 0], [0.1, 1.415, 0], 0.005],
]
const FACET_K = 0.007

let coreMemo: Part | null = null
function carvedCore(): Part {
  if (coreMemo) return coreMemo
  const smooth = unionOf('smooth', [...CRANIUM(), ...FACE()])
  const planes = FACETS.map(([d, aim, depth]) => {
    const n = norm(d)
    const { p } = hitSurface(smooth.dist, add(aim, n, 0.5), scale(n, -1))
    return [n, add(p, n, -depth)] as [V3, V3]
  })
  coreMemo = {
    ...smooth,
    k: 0,
    dist(x, y, z) {
      let d = smooth.dist(x, y, z)
      for (const [n, p] of planes) d = smax(d, (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], FACET_K)
      return d
    },
  }
  return coreMemo
}

/** a small button nose: a ball planed flat across the tip, on its two sides and underneath, blended wide into the face */
function nose(): Part {
  const e = ellipsoid('nose', [0.172, 1.484, 0], [0.024, 0.021, 0.021], 0.024)
  const planes: [V3, V3][] = [
    [norm([0.92, 0.25, 0]), [0.193, 1.488, 0]],
    [norm([0.3, -0.95, 0]), [0.18, 1.47, 0]],
    ...SIDES.map((s): [V3, V3] => [norm([0.55, 0.08, s * 0.83]), [0.184, 1.486, s * 0.011]]),
  ]
  return {
    ...e,
    dist(x, y, z) {
      let d = e.dist(x, y, z)
      for (const [n, p] of planes) d = smax(d, (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], 0.0035)
      return d
    },
  }
}

const faceField = () => fieldOf([carvedCore(), nose()])

let eyesMemo: { s: number; p: V3; n: V3; c: V3 }[] | null = null
/** the eyeballs: where they meet the face, the way they face (a little more forward than the face), their centres */
export function bEyes() {
  if (eyesMemo) return eyesMemo
  const F = faceField()
  eyesMemo = SIDES.map((s) => {
    const { p } = hitSurface(F, [0.6, B_EYE.y, s * B_EYE.z], [-1, 0, 0])
    // (looking level and nearly straight ahead, a little out, whatever the face's slope there)
    const nn = norm([1, 0.02, s * 0.2])
    return { s, p, n: nn, c: add(p, nn, -B_EYE.sink) }
  })
  return eyesMemo
}
/** the rosy spots' centres on the cheeks (the right one; the left is its mirror) */
export function bCheek(): V3 {
  return hitSurface(faceField(), [0.6, 1.474, 0.08], [-1, 0, 0]).p
}

/**
 * One eyelid: the cap of a shell round an eyeball at c about `axis`, down to where the axis component is `edge`, the
 * part behind the ball left off, its edge rolled back in to the ball (after Quijote's). A uv'd grid, so Kit keeps it.
 */
function lidSheet(c: V3, axis: V3, fwd: V3, sd: V3, r: number, edge: number): THREE.BufferGeometry {
  const Ro = r + 0.005
  const Ri = r + 0.0008
  const th0 = Math.acos(edge)
  const ROWS = 3
  const RIM = 2
  const COLS = 10
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= ROWS + RIM; i++) {
    const rim = Math.max(0, i - ROWS) / RIM
    const th = i <= ROWS ? (th0 * i) / ROWS : th0 + 0.04 * Math.sin(Math.PI * rim)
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

// ── the hair ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** the locks round the head: 1 on a lock's crest … 0 in the groove between two (by the angle round HAIR's axis) */
export function hairCrest(x: number, y: number, z: number) {
  const th = Math.atan2(z, x - HAIR.ax)
  const u = (th * HAIR.locks) / Math.PI + 0.1 * Math.sin(y * 40)
  return Math.sqrt(Math.abs(Math.cos(Math.PI * u)))
}
/** the hair's lower edge by the angle round from the front: straight bangs across the forehead, each lock's end
 * rounded a little lower, falling at the temples to a bob round the back */
export const BANGS = { y: 1.604, drop: 0.012, back: 1.405, from: 0.95, to: 1.45 }
function hairEdge(x: number, y: number, z: number) {
  const th = Math.abs(Math.atan2(z, x - HAIR.ax))
  const tip = BANGS.drop * hairCrest(x, y, z)
  return BANGS.y - tip + (BANGS.back - BANGS.y) * sstep(BANGS.from, BANGS.to, th)
}
function hairPart(): Part {
  const shell = grown(unionOf('skull', CRANIUM()), HAIR.t)
  return { ...shell, dist: (x, y, z) => smax(shell.dist(x, y, z), hairEdge(x, y, z) - y, 0.006) }
}
/** the grooves between the locks, fading out round the crown (where they'd meet) */
function hairGrooves(x: number, y: number, z: number) {
  const rr = Math.hypot(z, x - HAIR.ax)
  return 0.0055 * (1 - hairCrest(x, y, z)) * sstep(0.03, 0.08, rr)
}

/** the two bunches: out and a little down from above the ears, fat by the tie, tapering to a curled-up point */
function bunch(s: number): Part {
  return tube(
    'bunch',
    [
      [-0.03, 1.615, s * 0.15],
      [-0.034, 1.605, s * 0.2],
      [-0.038, 1.575, s * 0.243],
      [-0.034, 1.53, s * 0.263],
      [-0.026, 1.49, s * 0.262],
      [-0.02, 1.465, s * 0.252],
    ],
    [0.028, 0.034, 0.04, 0.034, 0.022, 0.009],
    0.02,
  )
}
/** where each bunch is tied: the knot of its bow, on the front of the bunch by the head */
export const TIE: V3 = [0.01, 1.612, 0.212]

// ── the band and the little monarch ─────────────────────────────────────────────────────────────────────────────
let bandMemo: Part | null = null
/** a band of the hair's own surface lifted a little, across the crown in BAND's plane, down to the temples */
function bandPart(): Part {
  if (bandMemo) return bandMemo
  const slab = region('slab', BAND.p, 0.4, (x, y, z) => Math.max(Math.abs(dot(sub([x, y, z], BAND.p), BAND.n)) - BAND.half, 1.53 - y))
  bandMemo = within(grown(hairPart(), BAND.lift), slab)
  return bandMemo
}
/** the little monarch's wing frame for side s: its root on the band, out along the plate, up it, and its normal */
export function wingFrame(s: number) {
  const top = hitSurface(fieldOf([bandPart()]), [BAND.p[0], 2.2, s * 0.02], [0, -1, 0])
  const root = add(top.p, [0, 1, 0], -0.004)
  // out: up and out to the side (a V), swept back a little; up: the plate's own up, leaning back
  const out = norm([-0.12, 0.5, s * 0.86])
  const up = perpTo([-0.4, 1, -s * 0.5], out)
  const n = cross(out, up)
  return { root: [root[0], root[1], s * 0.022] as V3, out, up, n }
}
/** a wing plate (the fore or hind plan) for side s, `off` along its normal */
function wingPlate(plan: [number, number][], s: number, off: number) {
  const pts = spline(plan, 2, true).map(([x, sv]) => toPlane(HWING.lay, x, sv))
  const shape = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)))
  const geo = new THREE.ExtrudeGeometry(shape, { depth: HWING.depth, bevelEnabled: false, curveSegments: 1 })
  geo.translate(0, 0, -HWING.depth / 2 + off)
  const { root, out, up, n } = wingFrame(s)
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...out), new THREE.Vector3(...up), new THREE.Vector3(...n)).setPosition(...root)
  geo.applyMatrix4(m)
  geo.computeVertexNormals()
  return geo
}

// ── the bow ──────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * A carved bow at c for side s, facing forward and out (so it reads from the front and the side): a knot, two loops out
 * to the sides tilted up, each with a hollow gouged into its face so it reads as a loop, two short tails hanging down
 */
function bowParts(c: V3, s: number): { parts: Part[]; holes: Part[] } {
  const f = norm([1, 0.05, s * 0.55])
  const across0 = norm(cross([0, 1, 0], f))
  const parts: Part[] = []
  const holes: Part[] = []
  for (const dir of [1, -1]) {
    const d = norm(add(scale(across0, dir), [0, 1, 0], 0.32))
    const w = norm(cross(f, d))
    const lc = add(c, d, 0.032)
    parts.push(ellipsoid('loop', lc, [0.034, 0.022, 0.013], 0.014, [d, w, f]))
    holes.push(ellipsoid('eye', add(add(lc, f, 0.012), d, 0.006), [0.017, 0.009, 0.01], 0, [d, w, f]))
  }
  for (const dir of [1, -1]) {
    const a = scale(across0, dir)
    parts.push(tube('tail', [add(c, f, -0.004), add(add(c, [0, -0.032, 0]), a, 0.013), add(add(add(c, [0, -0.052, 0]), a, 0.024), f, 0.002)], [0.009, 0.0085, 0.008], 0.01))
  }
  parts.push(ellipsoid('knot', add(c, f, 0.006), [0.015, 0.017, 0.015], 0.01))
  return { parts, holes }
}

// ── the figure's head ────────────────────────────────────────────────────────────────────────────────────────────
function build(K: Kit) {
  const EYES = bEyes()

  // ── the face: the carved block and the nose, shallow sockets for the eyes ──
  const holes: Part[] = []
  for (const e of EYES) {
    const a2 = perpTo([0, 1, 0], e.n)
    holes.push(ellipsoid('socket', e.p, [0.012, 0.03, 0.036], 0, [e.n, a2, cross(e.n, a2)]))
  }
  const face = fieldWith([carvedCore(), nose()], holes, 0.012)
  K.rigid('bFace', toKit(lean(meshOf([{ ...unionOf('face', [carvedCore(), nose()]), dist: face }], { h: 0.0045 }), 0.004)))

  // thin carved lids round the eyeballs, and the balls
  for (const e of EYES) {
    const up = perpTo([0, 1, 0], e.n)
    const w = cross(e.n, up)
    for (const [sgn, edge] of [[1, B_LIDS.upper]] as [number, number][])
      K.rigid('bLid', toKit(lidSheet(e.c, scale(up, sgn), e.n, scale(w, sgn), B_EYE.r, edge)))
    K.rigid('bEye', toKit(placed(new THREE.SphereGeometry(B_EYE.r, 14, 10), e.c)))
  }

  // ── the hair: the bob with its bangs, the two bunches, grooved ──
  const hair = hairPart()
  K.rigid('bHair', toKit(lean(meshOf([hair], { h: 0.0062, bumps: hairGrooves }), 0.014)))
  const bunches = SIDES.map(bunch)
  const info: PartInfo = { t: 0, a: 0, r: 0 }
  const bunchGrooves = (x: number, y: number, z: number) => {
    const b = bunches[z > 0 ? 0 : 1]!
    b.info(x, y, z, info)
    return 0.0045 * (1 - Math.sqrt(Math.abs(Math.cos((info.a + info.t * 2.2) * 3)))) * sstep(0.08, 0.3, info.t)
  }
  K.rigid('bHair', toKit(lean(meshOf(bunches, { h: 0.0048, bumps: bunchGrooves }), 0.008)))

  // the bows, orange, tied on the front of each bunch by the head
  const bows = SIDES.map((s) => bowParts([TIE[0], TIE[1], s * TIE[2]], s))
  K.rigid('bBow', toKit(lean(meshOf(bows.flatMap((b) => b.parts), { h: 0.0032, holes: bows.flatMap((b) => b.holes), holeK: 0.006 }), 0.004)))

  // ── the band, the little monarch on it ──
  K.rigid('bBand', toKit(lean(meshOf([bandPart()], { h: 0.0042 }), 0.006)))
  const f0 = wingFrame(1)
  // (its body: a short round thorax and abdomen lying back along the band's top, its head at the front)
  const r0: V3 = [f0.root[0], f0.root[1], 0]
  const body: Part[] = [
    ellipsoid('mthorax', add(r0, [0.002, 0.004, 0]), [0.013, 0.012, 0.011], 0),
    ellipsoid('mabdomen', add(r0, [-0.022, 0.01, 0]), [0.018, 0.009, 0.008], 0.008, [norm([1, -0.3, 0]), norm([0.3, 1, 0]), [0, 0, 1]]),
    ellipsoid('mhead', add(r0, [0.016, 0.0, 0]), [0.008, 0.008, 0.009], 0.006),
  ]
  K.rigid('bBand', toKit(lean(meshOf(body, { h: 0.003 }), 0.003)))
  for (const s of SIDES) {
    K.rigid('bHind', toKit(wingPlate(HIND, s, -0.0035)))
    K.rigid('bFore', toKit(wingPlate(FORE, s, 0.0005)))
  }

  // ── the antennae: carved stalks curving up, out and forward, a ball at each tip ──
  for (const s of SIDES) {
    const { pts, ball } = antenna(s)
    K.rigid('bAnt', toKit(lean(meshOf([tube('stalk', pts, [0.0056, 0.005, 0.0046, 0.0043], 0), ellipsoid('ball', ball, [0.0125, 0.0125, 0.0125], 0.006)], { h: 0.0026 }), 0.0025)), s > 0 ? 'antR' : 'antL')
  }
}
/** an antenna's stalk (from the band's top, a little in) and its ball */
export function antenna(s: number) {
  const top = hitSurface(fieldOf([bandPart()]), [BAND.p[0] + 0.004, 2.2, s * 0.042], [0, -1, 0])
  const base = add(top.p, [0, 1, 0], -0.006)
  const pts: V3[] = [base, add(base, [0.012, 0.055, s * 0.012]), add(base, [0.03, 0.105, s * 0.034]), add(base, [0.054, 0.142, s * 0.062])]
  return { pts, ball: add(pts[3]!, [0.005, 0.007, s * 0.004]) }
}

export const HEAD: MariposaHead = {
  name: 'Tallada · carved wood like Quijote',
  build,
}
