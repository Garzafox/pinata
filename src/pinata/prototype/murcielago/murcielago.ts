// PROTOTYPE — el murciélago: a piñata fruit bat (Mexico's fruit and nectar bats, Artibeus and Leptonycteris, with a
// flying fox's round toy face), built procedurally once in a rest pose (flying, wings spread flat), then posed by bones.
//   body    — ONE smooth implicit surface (../paper/sdf.ts): a short round egg of a body with a fuller chest, a big round
//             head blended on with a small k (a slight pinch, so head and body read apart), a muzzle, a chin, the ears
//             (tubes with a radius profile, squashed a little, a cup sunk in with a raised rim) and two small trailing
//             legs with clawed feet (unioned with a tiny blend, then blended on). Eye sockets, nostrils and the mouth are
//             carved in: the mouth is a slit cut right through the muzzle in front of its corners (see SLIT), so the
//             jaw bone opens it and side-on you see daylight between the jaws; shut (JAW_SHUT) the lips press together.
//   wings   — one per side, meshed on their own: a membrane slab (≥ 3 mesh cells thick, a rounded rim, billowing a
//             little between the bones) on a thick round leading edge (humerus, forearm, finger III), with a scalloped
//             trailing edge between the finger tips and a thumb claw at the wrist. Skinned to the shoulder, elbow,
//             wrist and finger IV and V bones (the membrane weighted between neighbouring fingers by angle round the
//             wrist, and toward the body and the leg along the flank), so the hand spreads and folds like a fan.
//   paint   — a 3D grid of regions (../paper/tileMaterial.ts lays one tile per region cell): violet-plum fur, a
//             marigold mantle over the shoulders and nape, a caramel-cream face and belly, rose ear cups (and nose-leaf),
//             a magenta-rose membrane with a darker plum band by the body and arm and a turquoise band along the
//             scallops; ivory claws bare. The finger bones are ink per fragment over the tiles (FINGER_INK), the mouth
//             line and nostrils ink too (MOUTH_INK, `inkLine`).
//   face    — the zorro volador (round 1's variant A, the user's pick): a tapered dog-like muzzle ending in a slim
//             cream nose tip with small inked comma nostrils, big round eyes, a round cranium, broad-based pointed bat
//             ears with a tragus and a whole rose cup, a marigold collar over the shoulders.
//   hang    — the folded wings are a cloak mesh of their own (r3's A, the user's pick), sculpted on the torso's curve:
//             a membrane shell round the sides, the forearm a ridge down the flank, the fingers inked to a scalloped
//             teal hem that meets over the chest. The body is drawn in under it to the head's width (r4, a morph), and
//             the cloak stops short of the shoulders so the marigold collar shows round the neck.
//   Space: +x forward (head), +y up, +z the bat's left; world units (the fox's head top is at y ≈ 1.04). The stage
//   hovers the origin (the body's middle) at about y 0.75.
import * as THREE from 'three'
import type { EyeSpec } from '../paper/Eye'
import { type Flap, type OutlineFlapSettings, type Rgb, outlineFlaps } from '../paper/flaps'
import { type Field, type Part, type V3, ellipsoid, fieldOf, gradient, hitSurface, smin, squashed, surfaceNets, tube } from '../paper/sdf'
import { type SimplifySettings, simplifyMesh } from '../paper/simplify'
import type { Ink, Paper, Tiles } from '../paper/tileMaterial'


/** the fox's paper tile, in world units (the bat is built at world scale) */
export const TILE_W = 0.032
export const TILE_H = 0.025
/** region grid cell (r2: half the fox's, so the small ear cups' rose hollow and the fur of their backs, a few
 * centimetres apart, fall in different cells; at 0.02 they shared cells and the cups tore into shards) */
export const VOX = 0.01
/** mesher cells: the body, and the wings (finer, so the membrane is ~3.5 cells thick) */
const MESH_H = 0.007
const WING_MESH_H = 0.006
/** the body's simplification: small round parts, per-pixel paper, so a light fit; the ink weighed so the nostrils'
 * and the mouth's edges keep their triangles */
export const MESH_SIMPLIFY: SimplifySettings = { error: 0.0025, weights: { normal: 3, ink: 2 } }
/** the wings' (nearly flat: a looser fit; the finger ink weighed so the triangles line up along each line) */
const WING_SIMPLIFY: SimplifySettings = { error: 0.003, weights: { normal: 1.5, ink: 3 } }
/** the wings' tile-plane bias toward their faces' plane (y), so no seam crosses a membrane face */
const WING_PLANE_BIAS = 0.45

// ── helpers ─────────────────────────────────────────────────────────────────
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const tangent = (a: V3, n: V3) => sub(a, mul(n, dot(a, n)))
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const lerpTable = (tab: [number, number][], t: number) => {
  if (t <= tab[0]![0]) return tab[0]![1]
  for (let i = 1; i < tab.length; i++) {
    const [t1, v1] = tab[i]!
    const [t0, v0] = tab[i - 1]!
    if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
  }
  return tab[tab.length - 1]![1]
}
const hash = (i: number, j: number, k: number, s: number) => {
  let h = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
const near = (g: Part, p: V3, m: number) => Math.hypot(p[0] - g.bc[0], p[1] - g.bc[1], p[2] - g.bc[2]) - g.br < m
/** nearest point on a polyline: [distance, index + fraction] */
function nearestOn(P: V3[], p: V3): [number, number] {
  let bd = Infinity
  let bt = 0
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i]!
    const ab = sub(P[i + 1]!, a)
    const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
    const dd = Math.hypot(...sub(add(a, ab, k), p))
    if (dd < bd) {
      bd = dd
      bt = i + k
    }
  }
  return [bd, bt]
}

// ── the head ────────────────────────────────────────────────────────────────
interface EarSpec {
  /** the root: from the head's centre toward this (head-local, left side) */
  dir: V3
  /** the ear's spine: up, out and a little back */
  up: V3
  len: number
  /** [t along, radius] */
  r: [number, number][]
  /** the tip bends forward this far (a soft curl) */
  curl: number
}

interface HeadSpec {
  /** the head's centre (the head frame's origin, axis-aligned) and radii */
  c: V3
  r: V3
  /** head-local: the muzzle tube, its end and radii; a chin under it; the nose tip */
  muzzle: { from: V3; to: V3; r: [number, number]; k: number }
  chin: { c: V3; r: V3; k: number }
  nose: { c: V3; r: V3; k: number }
  /** the mouth: its head-local height (the slit's mid-plane) and where its corners are (head-local x) */
  mouth: { y: number; back: number; taper: number }
  /** the comma nostrils: aimed from `from` (head-local) toward `dir` (left side); their round head's radius, length */
  nostrils: { from: V3; dir: V3; r: number; len: number }
  /** where the eyes sit (from the head's centre, left side) and the cream face's oval in the head's own angles */
  eyeDir: V3
  face: { yaw: number; pitch: number; pitchR: number }
  /** the collar runs forward of this body x; on the head, behind this head-local x (the nape) */
  mantle: number
  nape: number
  /** the body egg's radii (its centre is BODY_C) */
  body: V3
  ear: EarSpec
}

/**
 * The zorro volador. (r2: the cranium a little rounder, round 1's C; the ears round 1's B's broad-based pointed bat
 * ear, about 18% taller and wider; the nose a slimmer tapered tip, head-on its round bulb read as a pig's disc; the
 * collar narrowed to the shoulders.)
 */
const HEAD: HeadSpec = {
  c: [0.165, 0.045, 0],
  r: [0.102, 0.099, 0.109],
  // (r3: longer and slimmer, so head-on the tip stands forward of the cheeks instead of sitting on a flat face)
  muzzle: { from: [0.03, -0.02, 0], to: [0.154, -0.03, 0], r: [0.048, 0.0165], k: 0.045 },
  chin: { c: [0.08, -0.056, 0], r: [0.056, 0.026, 0.04], k: 0.03 },
  nose: { c: [0.162, -0.021, 0], r: [0.0155, 0.013, 0.0145], k: 0.016 },
  mouth: { y: -0.038, back: 0.072, taper: 0.035 },
  // (r3: at the tip's sides, their tails curling up and out: head-on, r2's sat in the middle of the pad, a pig's)
  nostrils: { from: [0.162, -0.021, 0], dir: [0.6, 0.1, 0.8], r: 0.003, len: 0.011 },
  eyeDir: [0.68, 0.3, 0.64],
  face: { yaw: 1.08, pitch: -0.14, pitchR: 0.6 },
  mantle: 0.005,
  nape: -0.045,
  body: [0.13, 0.105, 0.105],
  ear: {
    dir: [-0.12, 0.76, 0.64],
    up: [-0.15, 0.86, 0.48],
    len: 0.142,
    r: [
      [0, 0.045],
      [0.28, 0.053],
      [0.6, 0.037],
      [0.85, 0.016],
      [1, 0.005],
    ],
    curl: 0.02,
  },
}

const hat = (v: HeadSpec, l: V3): V3 => add(v.c, l)
const hlocal = (v: HeadSpec, p: V3): V3 => sub(p, v.c)

// ── body shape ──────────────────────────────────────────────────────────────
const BODY_C: V3 = [-0.07, 0, 0]
/** the chest: flight muscles, fuller than the rump */
const CHEST_C: V3 = [0.0, 0.008, 0]
const CHEST_R: V3 = [0.095, 0.1, 0.11]
/** the head's blend onto the chest: small, so a slight pinch shows (a dark round head merges into the body otherwise) */
const NECK_K = 0.035
/** bone pivots */
export const NECK: V3 = [0.085, 0.04, 0]
const HIP: V3 = [-0.14, -0.03, 0.05]
const KNEE: V3 = [-0.215, -0.015, 0.1]
const ANKLE: V3 = [-0.285, -0.002, 0.095]
const LEG_UNION_K = 0.008
/** toes' tips past this x are the claws (bare ivory) */
const CLAW_X = -0.318

function legPart(side: 1 | -1): Part {
  const z = (p: V3): V3 => [p[0], p[1], p[2] * side]
  const pieces: Part[] = [
    tube('leg', [z(HIP), z(KNEE), z(ANKLE)], [0.026, 0.02, 0.015], 0),
    ellipsoid('foot', z([-0.302, 0.0, 0.095]), [0.022, 0.011, 0.02], 0),
    ...[0.08, 0.095, 0.11].map((tz) => tube('toe', [z([-0.3, 0.002, 0.095 + (tz - 0.095) * 0.5]), z([-0.334, 0.003, tz])], [0.0088, 0.0058], 0)),
  ]
  return {
    name: side === 1 ? 'legL' : 'legR',
    k: 0.035,
    bc: z([-0.235, -0.01, 0.085]),
    br: 0.14,
    dist(x, y, zz) {
      let d = 1e9
      for (const l of pieces) {
        const lb = Math.hypot(x - l.bc[0], y - l.bc[1], zz - l.bc[2]) - l.br
        if (lb > d + LEG_UNION_K) continue
        d = smin(d, l.dist(x, y, zz), LEG_UNION_K)
      }
      return d
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
}

/** body, chest, head, muzzle, chin, nose: the field the ears' roots are found on */
function baseParts(v: HeadSpec): Part[] {
  return [
    ellipsoid('body', BODY_C, v.body, 0),
    ellipsoid('chest', CHEST_C, CHEST_R, 0.06),
    ellipsoid('head', v.c, v.r, NECK_K),
    tube('muzzle', [hat(v, v.muzzle.from), hat(v, v.muzzle.to)], v.muzzle.r, v.muzzle.k),
    ellipsoid('chin', hat(v, v.chin.c), v.chin.r, v.chin.k),
    ellipsoid('nose', hat(v, v.nose.c), v.nose.r, v.nose.k),
  ]
}

/** the ear's front-to-back thickness as a fraction of its width */
const EAR_FLAT = 0.74
/** the cup (the vaca's): a tube `r` × the ear's radius running up the ear just in front of its face, sunk in `depth`
 * × the radius (by cupEnv along the ear: none at the root and the tip), so a raised rim stays all round */
const EAR_CUP = { r: 0.64, depth: 0.7 }
/** the floor the cup leaves is never thinner than this (3 mesh cells: thinner, round 1's tore through into shards) */
const EAR_FLOOR = 0.022
/** the cup's carve blends into the rim this much (one rounded lip, no crease) */
const CUP_K = 0.008
const cupEnv = (t: number) => smooth(0.06, 0.28, t) * (1 - smooth(0.8, 0.97, t))
/** the rose hollow: wherever the cup's carve is what shapes the ear (the cup nearer than the uncarved ear's surface, by
 * `margin`: the crease where the rim turns into the hollow, so the rim keeps the fur and the whole hollow, walls and
 * all, is one clean rose oval) and within `near` of the cup's surface (never the ear's back). */
const EAR_PINK = { margin: 0.001, near: 0.012 }
/** The hollow is inked rose per fragment, not tiled (r2: tiled, its small steep walls took tiles on changing planes
 * and the cup tore into shards whichever way; a region painted bare still had the tiles' stepped, ragged edge): ink
 * `band` inside, rising by `slope` per unit of the hollow's signed distance outside it (so the mouth's dark bands
 * between leave a thin maroon line round the cup's lip). */
const EAR_INK = { band: -0.03, floor: -0.036, slope: 7 }
/** the hollow's signed distance (< 0 inside, see EAR_PINK) */
const hollowDist = (e: Ear, p: V3) => {
  const c = e.cup.dist(...p)
  return Math.max(c + e.solid.dist(...p) + EAR_PINK.margin, c - EAR_PINK.near)
}
/** the hollow's tiles all lie on the forward plane (its walls face out as much as forward, and a seam between the
 * planes ran across the cup as a torn line of shards); the ear's front face leans that way too */
const EAR_HOLLOW_BIAS = 1.0
const EAR_FRONT_BIAS = 0.3

interface Ear {
  /** the ear before its cup is carved, and the cup */
  solid: Part
  cup: Part
  root: V3
  up: V3
}

function earParts(v: HeadSpec, f: Field) {
  const e = v.ear
  const ears: Ear[] = []
  const tragi: Part[] = []
  for (const side of [1, -1] as const) {
    const { p: root } = hitSurface(f, v.c, [e.dir[0], e.dir[1], e.dir[2] * side])
    const up = norm([e.up[0], e.up[1], e.up[2] * side])
    // the cup faces forward and a little out
    const fwd = norm(tangent([1, 0, 0.35 * side], up))
    const pts: V3[] = []
    const radii: number[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      pts.push(add(add(root, up, -0.02 + (e.len + 0.02) * t), fwd, e.curl * t * t))
      radii.push(lerpTable(e.r, t))
    }
    const solid = squashed(tube(side === 1 ? 'earL' : 'earR', pts, radii, 0.02, fwd), root, fwd, EAR_FLAT)
    const cupR = radii.map((r) => r * EAR_CUP.r)
    const cupPts = pts.map((q, i) => {
      const R = radii[i]!
      const depth = Math.max(0, Math.min(R * EAR_CUP.depth * cupEnv(i / 10), 2 * R * EAR_FLAT - EAR_FLOOR))
      return add(q, fwd, R * EAR_FLAT + cupR[i]! - depth)
    })
    ears.push({ solid, cup: tube('cup', cupPts, cupR, 0, fwd), root, up })
    // the tragus: a small blunt finger standing up in the cup's mouth, low and forward
    tragi.push(tube('tragus', [add(pts[1]!, fwd, radii[1]! * EAR_FLAT * 0.55), add(pts[3]!, fwd, radii[3]! * EAR_FLAT * 0.85)], [0.0105, 0.0048], 0))
  }
  return { ears, tragi }
}

// ── face ────────────────────────────────────────────────────────────────────
/** how deep the eye sits in its socket, and the socket's crater (× the eye's scale: the monarca's) */
const EYE_SINK = 0.03
const SOCKET_OUT = 0.035
const SOCKET_R = 0.078
/**
 * The mouth's slit: a thin slab at the mouth's height, cut right through the muzzle in front of the corners (the
 * llama's and the vaca's: open, you see through between the jaws). Half-height `h` at the front (1.5 mesher cells, so
 * the lips never fuse), never more than the jaw's shut turn closes at that point (`close` × JAW_SHUT × the distance in
 * front of the hinge: toward the corners it narrows until the lips fuse), its end rounded by `k`.
 */
const SLIT = { h: 0.0105, close: 0.45, k: 0.008 }
/** the slit's walls' ink: `start` at the lips, darkening by `rate` per unit depth under the plain surface (see
 * MOUTH_INK), so the lips' rounded edges stay paper and the walls inside go dark */
const SLIT_INK = { start: 0.012, rate: 2 }
/** the jaw's hinge: this far behind the mouth's corners, a hair above the slit (far enough back that the shut turn
 * closes the slit right to the corners) */
const JAW_BACK = 0.05
/** the upper lip's bead: a soft swell `up` above the mouth line, `h` high and `w` across, on the front arc */
const BEAD = { up: 0.009, h: 0.0035, w: 0.006 }
/** the mouth's ink line: its half-width offset (see tileMaterial's `line`: more negative = wider) (r4: thinner) */
const MOUTH_LINE = -0.0017
/** (r4) the line fades out between these (0 the middle, 1 the corners), so it stops at the muzzle's edge: run back to
 * the corners on the cheeks, the hanging face read a long dark scowl under the nose */
const MOUTH_FADE = [0.45, 0.78]
const MOUTH_STEPS = 48
/** the nose's leather pad: a smooth dusky-rose cap on the tip's front (head-on its tiles laid a target of rings round
 * the round tip: a pig's disc), an oval in the head's (y, z) round `c` with radii `r`, forward of head-local x `x`. Its
 * ink rises from `ink` at the edge by `slope` × the distance out (floored at `floor`, inside the first band), so its
 * edge is smooth between vertices. */
const NOSE_PAD = { c: [-0.017, 0] as [number, number], r: [0.0105, 0.0125] as [number, number], x: 0.158, ink: 0.0025, slope: 0.25, floor: 0.0016 }
/** (r3) the pad widens by this at its top and narrows to a point at its bottom (a dog's rounded triangle), and a thin
 * philtrum line runs from that point down to the upper lip */
const NOSE_TOP = 0.55
const PHILTRUM = { from: -0.027, to: -0.031, w: 0.0011 }
/** the nostrils' dimples sit this far under the skin; a vertex this near a comma takes its line (not the mouth's) */
const NOSTRIL_SINK = 0.0012
const NOSTRIL_REACH = 0.012

/** The mouth's and nostrils' ink: a dark plum line, then (inside the open mouth, by depth) a dark maroon and, deepest,
 * near black (drawn flat by the stage, so the stretched open skin reads as a hollow, not a shape). */
export const MOUTH_INK: Ink = [
  // the nose's leather (see NOSE_PAD): smooth, over the tiles (a thin halo of it rims the lines below)
  { below: 0.0025, color: [0x6e, 0x33, 0x4e] },
  { below: 0.0012, color: [0x4a, 0x16, 0x2a] },
  { below: -0.0012, color: [0x2c, 0x0a, 0x16] },
  { below: -0.008, color: [0x6a, 0x14, 0x2a] },
  { below: -0.024, color: [0x30, 0x06, 0x10] },
  // the ear cups' rose hollows (see EAR_INK), below anything the mouth reaches
  { below: -0.03, color: [0xec, 0x6f, 0x9a] },
]
/** MOUTH_INK's band for the back of the open mouth (drawn flat by the stage), and the ear cups' */
export const MOUTH_DEEP = 4
export const EAR_BAND = 5
/** the mouth's walls never ink deeper than this (clear of the ears' band) */
const MOUTH_FLOOR = -0.028

interface Face {
  eyes: EyeSpec[]
  carve: (base: Field) => Field
  inkAt: (p: V3) => number
  lineAt: (p: V3) => [number, number, number, number]
  jawShare: (p: V3) => number
  inMouth: (p: V3) => boolean
  lips: V3
  hinge: V3
  jawShut: number
  tongue: { c: V3; r: V3 }
  canines: { p: V3; len: number; r: number }[]
}

function face(f: Field, v: HeadSpec, eyeScale: number, ears: Ear[], tragi: Part[]): Face {
  const S = eyeScale
  const eyes: EyeSpec[] = [1, -1].map((side) => {
    // on the front-sides of the round head, a little high, so both show from the front
    const { p, n } = hitSurface(f, hat(v, [0, 0.02, 0]), [v.eyeDir[0], v.eyeDir[1], v.eyeDir[2] * side])
    return { p: add(p, n, -EYE_SINK * S), n, up: [0, 1, 0], fwd: [1, 0, 0] }
  })
  const sockets = eyes.map((e) => ({ c: add(e.p, e.n, (EYE_SINK + SOCKET_OUT) * S), r: SOCKET_R * S }))

  // the mouth line: where the slit's mid-plane meets the plain surface, from one corner round the front to the other
  const MY = v.mouth.y
  const back = v.mouth.back
  const m0 = hat(v, [back + 0.02, MY, 0])
  const ray = (phi: number) => hitSurface(f, m0, [Math.cos(phi), 0, Math.sin(phi)], 0.4).p
  let phiMax = 0
  for (let phi = 0; phi < 2.6; phi += 0.02) {
    if (hlocal(v, ray(phi))[0] < back + 0.004) break
    phiMax = phi
  }
  const rough: V3[] = []
  for (let i = 0; i <= 80; i++) rough.push(ray(-phiMax + (2 * phiMax * i) / 80))
  const cum = [0]
  for (let i = 1; i < rough.length; i++) cum.push(cum[i - 1]! + Math.hypot(...sub(rough[i]!, rough[i - 1]!)))
  const total = cum[cum.length - 1]!
  const line: V3[] = []
  for (let i = 0, j = 0; i <= MOUTH_STEPS; i++) {
    const s = (i / MOUTH_STEPS) * total
    while (j < rough.length - 2 && cum[j + 1]! < s) j++
    const k = (s - cum[j]!) / (cum[j + 1]! - cum[j]! || 1)
    line.push(add(mul(rough[j]!, 1 - k), rough[j + 1]!, k))
  }
  const normals = line.map((p) => gradient(f, ...p))
  const snap = (p: V3): V3 => {
    let q = p
    for (let it = 0; it < 6; it++) q = add(q, gradient(f, ...q), -f(...q))
    return q
  }
  const upper = line.map((p, i) => snap(add(p, norm(tangent([0, 1, 0], normals[i]!)), BEAD.up)))
  const lips = ray(0)
  const lineX = line.map((q) => hlocal(v, q)[0])
  const mouthC: V3 = mul(line.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / line.length)
  const mouthR = Math.max(...line.map((q) => Math.hypot(...sub(q, mouthC)))) + 0.05

  // the jaw: hinged behind the corners; shut, it turns up just enough to press the lips over the front's gap
  const hingeL: V3 = [back - JAW_BACK, MY + 0.004, 0]
  const lipsX = hlocal(v, lips)[0]
  const jawShut = ((2 * SLIT.h) / (lipsX - hingeL[0])) * 1.1
  /** the slit's half-height at head-local x */
  const slitH = (x: number) => Math.max(0, Math.min(SLIT.h, SLIT.close * jawShut * (x - hingeL[0])))
  /** the slit: negative inside */
  const slit = (p: V3) => {
    const l = hlocal(v, p)
    if (l[0] < back - 0.04 || Math.abs(l[1] - MY) > 0.05) return 1
    const dy = Math.abs(l[1] - MY) - slitH(l[0])
    // right through the muzzle in front of the corners: max(dy, back − x), rounded
    return -smin(-dy, l[0] - back, SLIT.k)
  }
  const bead = (p: V3) => {
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return 0
    const [d, t] = nearestOn(upper, p)
    const u = Math.abs(t / MOUTH_STEPS - 0.5) * 2
    return BEAD.h * smooth(0.95, 0.55, u) * Math.exp(-((d / BEAD.w) ** 2))
  }

  // the nostrils: two small commas, inked per fragment (see lineAt) over a shallow dimple each: a round head low and
  // toward the middle, a tail sweeping up and out, thinning. (r1's were carved holes as wide as a mesh cell or two:
  // head-on two big dark ovals on the nose, a pig's disc.)
  const nostrils: Part[] = []
  const commas: { pts: V3[]; w: number[] }[] = []
  const N = v.nostrils
  for (const side of [1, -1]) {
    const { p, n } = hitSurface(f, hat(v, N.from), norm([N.dir[0], N.dir[1], N.dir[2] * side]))
    const along = norm(tangent([0, 1, 0.9 * side], n))
    const across = cross(n, along)
    const pts: V3[] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      pts.push(snap(add(add(p, along, N.len * t), across, -side * 0.3 * N.len * t * t)))
    }
    const w = pts.map((_, i) => -(N.r + (N.r * 0.45 - N.r) * smooth(0.15, 1, i / 8)))
    commas.push({ pts, w })
    nostrils.push(tube('nostril', pts.map((q) => add(q, n, -NOSTRIL_SINK)), pts.map((_, i) => -w[i]! + 0.001), 0))
  }
  // the philtrum: from the pad's point straight down the middle, stopping short of the lip line (ink only)
  {
    const pts: V3[] = []
    for (let i = 0; i <= 6; i++) pts.push(hitSurface(f, hat(v, [0.1, PHILTRUM.from + ((PHILTRUM.to - PHILTRUM.from) * i) / 6, 0]), [1, 0, 0]).p)
    commas.push({ pts, w: pts.map(() => -PHILTRUM.w) })
  }

  const jawShare = (p: V3) => {
    const l = hlocal(v, p)
    const ramp = 0.003 + 0.035 * (1 - smooth(back - 0.015, back + 0.01, l[0]))
    return smooth(-ramp, ramp, MY - l[1]) * smooth(back - 0.055, back - 0.008, l[0])
  }

  const carve =
    (base: Field): Field =>
    (x, y, z) => {
      const p: V3 = [x, y, z]
      let d = base(x, y, z)
      for (const s of sockets) if (Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) < s.r + 0.03) d = -smin(-d, Math.hypot(x - s.c[0], y - s.c[1], z - s.c[2]) - s.r, 0.012)
      for (const e of ears) if (near(e.cup, p, 0.03)) d = -smin(-d, e.cup.dist(x, y, z), CUP_K)
      for (const t of tragi) if (near(t, p, 0.02)) d = smin(d, t.dist(x, y, z), 0.004)
      d -= bead(p)
      d = -smin(-d, slit(p), 0.004)
      for (const o of nostrils) if (near(o, p, 0.02)) d = -smin(-d, o.dist(x, y, z), 0.003)
      return d
    }
  /** the nose's leather, and the slit's walls darkening with depth */
  const inkAt = (p: V3) => {
    const l = hlocal(v, p)
    // (wider at the top: a dog's rounded triangle, not a pig's oval)
    const up = (l[1] - NOSE_PAD.c[0]) / NOSE_PAD.r[0]
    const e = Math.hypot(up, (l[2] - NOSE_PAD.c[1]) / (NOSE_PAD.r[1] * (1 + NOSE_TOP * Math.max(-1, Math.min(1, up)))))
    const d = Math.max((e - 1) * Math.min(...NOSE_PAD.r), NOSE_PAD.x - l[0])
    const nose = Math.max(NOSE_PAD.floor, NOSE_PAD.ink + NOSE_PAD.slope * d)
    let ink = Math.min(nose, slit(p) < 0.006 ? Math.max(MOUTH_FLOOR, SLIT_INK.start - SLIT_INK.rate * Math.max(0, -f(...p))) : 1)
    for (const e of ears) if (near(e.solid, p, 0.02)) ink = Math.min(ink, Math.max(EAR_INK.floor, EAR_INK.band + EAR_INK.slope * hollowDist(e, p)))
    return ink
  }
  /** the inked line nearest p (the mouth, or a nostril's comma): the offset to it along the surface, and the amount
   * added to its length (see tileMaterial's `line`) */
  const lineAt = (p: V3): [number, number, number, number] => {
    // (r3: the nearest of the commas, the philtrum and the mouth: the philtrum runs down to the lip line)
    let comma: [number, number, number, number] | null = null
    let cd = NOSTRIL_REACH
    for (const c of commas) {
      const [d, t] = nearestOn(c.pts, p)
      if (d > cd) continue
      cd = d
      const i = Math.min(c.pts.length - 2, Math.floor(t))
      const k = t - i
      const q = add(mul(c.pts[i]!, 1 - k), c.pts[i + 1]!, k)
      const off = tangent(sub(q, p), gradient(f, ...q))
      comma = [off[0], off[1], off[2], c.w[i]! * (1 - k) + c.w[i + 1]! * k]
    }
    if (Math.hypot(...sub(p, mouthC)) > mouthR) return comma ?? [0.1, 0, 0, 0]
    let best: [number, number, number, number] = [0.1, 0, 0, 0]
    let bd = comma ? cd * cd : Infinity
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!
      const ab = sub(line[i + 1]!, a)
      const k = Math.min(1, Math.max(0, dot(sub(p, a), ab) / (dot(ab, ab) || 1)))
      const off = sub(add(a, ab, k), p)
      const dd = dot(off, off)
      if (dd >= bd) continue
      bd = dd
      const n = norm(add(mul(normals[i]!, 1 - k), normals[i + 1]!, k))
      const t = tangent(off, n)
      // wide enough to take in the lips' edges either side of the slit (shut, they meet in one line), thinning to
      // nothing at the corners
      const u = Math.abs((i + k) / MOUTH_STEPS - 0.5) * 2
      const fade = smooth(MOUTH_FADE[0]!, MOUTH_FADE[1]!, u)
      best = [t[0], t[1], t[2], (MOUTH_LINE - slitH(lineX[i]!)) * (1 - fade) + 0.006 * fade]
    }
    return bd === cd * cd && comma ? comma : best
  }
  const inMouth = (p: V3) => slit(p) < 0.02 || Math.hypot(...sub(p, lips)) < 0.05
  // the tongue rests on the slit's floor inside the lower lip; two canines hang from the roof just behind the upper lip
  const tongue = { c: hat(v, [lipsX - 0.036, MY - slitH(lipsX - 0.036) - 0.001, 0]), r: [0.026, 0.0075, 0.019] as V3 }
  // (r3: bigger and further out to the sides, so side-on the near one shows in the gap; r2's hid behind the lip)
  const canines = [1, -1].map((side) => {
    // the mouth line's point off the middle
    let q = line[0]!
    for (const pt of line) if (Math.abs(hlocal(v, pt)[2] - 0.024 * side) < Math.abs(hlocal(v, q)[2] - 0.024 * side)) q = pt
    const l = hlocal(v, q)
    return { p: hat(v, [l[0] - 0.012, MY + slitH(l[0] - 0.012) + 0.004, l[2] * 0.82]), len: 0.021, r: 0.0055 }
  })
  return { eyes, carve, inkAt, lineAt, jawShare, inMouth, lips, hinge: hat(v, hingeL), jawShut, tongue, canines }
}

// ── wings (2D layout) ───────────────────────────────────────────────────────
type P2 = [number, number]
/** The left wing at rest (spread flat), in (x forward, s = outward along +z). The joints: */
const WING_Y = 0.02
// (r2: the wrist brought in to ~45% of the half-span and the fingers fanned wide from it, finger V back to the trailing
// edge about halfway between the wrist and the body, as in wings-spread-front.jpg; r1's wrist sat 60% out with IV and V
// short and parallel near the tip, and the wing read as a scalloped banner)
const J_S: P2 = [0.035, 0.085]
const J_E: P2 = [0.085, 0.2]
const J_W: P2 = [0.045, 0.4]
/** the finger tips: III at the leading tip, IV, V; and where the membrane meets the leg */
const T3: P2 = [-0.03, 0.87]
const T4: P2 = [-0.27, 0.6]
const T5: P2 = [-0.29, 0.25]
const ANKLE2: P2 = [ANKLE[0], ANKLE[2]]
/** the leading edge's bones: humerus, forearm, finger III */
const ARM: P2[] = [J_S, J_E, J_W, T3]
/** the fingers IV and V, bowed a little */
const FINGER4: P2[] = [J_W, [-0.11, 0.515], T4]
const FINGER5: P2[] = [J_W, [-0.12, 0.335], T5]
/** the membrane's root along the flank (inside the body) and the leg, from the ankle forward */
const INNER: P2[] = [ANKLE2, [-0.245, 0.075], [-0.2, 0.045], [-0.05, 0.035], [0.06, 0.035]]
/** the leading edge, a tube's radius in front of the arm */
const LEAD: P2[] = [[0.06, 0.035], [0.058, 0.085], [0.105, 0.2], [0.064, 0.4], [0.027, 0.62], T3]
/** the scallops' depth between the tips (the last, from finger V to the ankle, the arm membrane's) */
const SCALLOP = [0.06, 0.06, 0.045]
/** the leading edge's tube radius along it (t: 0 shoulder, 1 elbow, 2 wrist, 3 finger III's tip) */
const ARM_R: [number, number][] = [
  [0, 0.02],
  [1, 0.017],
  [2, 0.013],
  [2.6, 0.009],
  [3, 0.0065],
]
/** the membrane's half-thickness, and the finger bones' raised ridge */
const WING_HALF = 0.0105
const RIDGE = 0.0035
/** the wing's shape at rest: a little dihedral (tips up), the rear dipping to meet the leg, the membrane billowing up
 * between the bones (cambered, quilted by the fingers) */
const DIHEDRAL = 0.04
const REAR_DIP = 0.028
const BILLOW = 0.012
/** the colour bands: the turquoise along the scallops, the plum by the arm and the body */
const TEAL_W = 0.055
const PLUM_W = 0.065
/** the bones' inked half-widths (the forearm along the leading edge, finger III along it to the tip, IV and V), the
 * knuckle's round at the wrist, and the clamp on their signed distance (r3: thinner, the monarca's weight; and only on
 * the membrane's faces, see INK_FACE: r2's wrapped the leading edge's round tube, side-on a thick dark rod) */
// (r4: thinner again, forearm and III at half IV's and V's: they ride the leading edge's round tube, which faces the
// camera where the membrane is seen edge-on, so at the same width they read as a dark rod; drawn from `inkLine` now, see
// wingLine, so lines finer than a mesh cell stay whole)
const BONE_W = { forearm: 0.0014, f3: 0.0014, f45: 0.0032, knuckle: 0.0055 }
/** the ink fades out where the skin turns from the faces (|normal.y| above `hi`) to the rim (below `lo`) */
const INK_FACE = { lo: 0.4, hi: 0.65 }
const INK_CLAMP = 0.01
/** the finger bones' ink: soft charcoal */
export const FINGER_INK: Ink = [{ below: 0, color: [0x2a, 0x1c, 0x2c] }]

const sub2 = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]]
const lerp2 = (a: P2, b: P2, k: number): P2 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]

/** an open Catmull–Rom curve through the points */
function spline(ctrl: P2[], per: number): P2[] {
  const n = ctrl.length
  const at = (i: number): P2 => ctrl[Math.min(n - 1, Math.max(0, i))]!
  const out: P2[] = []
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let k = 0; k < per; k++) {
      const t = k / per
      const t2 = t * t
      const t3 = t2 * t
      const c = (a: number, b: number, cc: number, d: number) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3)
      out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(ctrl[n - 1]!)
  return out
}
/** a scallop from P to Q, bowed `depth` toward `toward` (a quadratic curve) */
function scallop(P: P2, Q: P2, toward: P2, depth: number, n = 16): P2[] {
  const m = lerp2(P, Q, 0.5)
  const d = sub2(toward, m)
  const l = Math.hypot(...d) || 1
  const C: P2 = [m[0] + (d[0] / l) * depth * 2, m[1] + (d[1] / l) * depth * 2]
  const out: P2[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    out.push([(1 - t) ** 2 * P[0] + 2 * (1 - t) * t * C[0] + t * t * Q[0], (1 - t) ** 2 * P[1] + 2 * (1 - t) * t * C[1] + t * t * Q[1]])
  }
  return out
}
function polygonSdf(v: P2[], px: number, pz: number) {
  let d = Infinity
  let sgn = 1
  for (let i = 0, j = v.length - 1; i < v.length; j = i, i++) {
    const [vix, viz] = v[i]!
    const [vjx, vjz] = v[j]!
    const ex = vjx - vix
    const ez = vjz - viz
    const wx = px - vix
    const wz = pz - viz
    const h = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez)))
    const bx = wx - ex * h
    const bz = wz - ez * h
    d = Math.min(d, bx * bx + bz * bz)
    const c1 = pz >= viz
    const c2 = pz < vjz
    const c3 = ex * wz > ez * wx
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sgn = -sgn
  }
  return sgn * Math.sqrt(d)
}
/** distance to a polyline, and the index + fraction of the nearest point */
function polyline(v: P2[], px: number, pz: number): [number, number] {
  let d = Infinity
  let bt = 0
  for (let i = 1; i < v.length; i++) {
    const [ax, az] = v[i - 1]!
    const [bx, bz] = v[i]!
    const ex = bx - ax
    const ez = bz - az
    const h = Math.min(1, Math.max(0, ((px - ax) * ex + (pz - az) * ez) / (ex * ex + ez * ez || 1)))
    const dd = Math.hypot(px - ax - ex * h, pz - az - ez * h)
    if (dd < d) {
      d = dd
      bt = i - 1 + h
    }
  }
  return [d, bt]
}

/** The wing's 2D fields, rasterised once. */
interface WingMap {
  /** a field at (x, s), bilinear; outside the raster: 1 */
  at: (a: Float32Array, x: number, s: number) => number
  /** outline (signed), arm (distance, and t along it), fingers IV–V, the scallops, the inner edge */
  dO: Float32Array
  dArm: Float32Array
  tArm: Float32Array
  dFing: Float32Array
  /** the forearm's and finger III's lines (ink only) */
  dForearm: Float32Array
  dF3: Float32Array
  dTrail: Float32Array
  dInner: Float32Array
  /** the membrane's mid-surface height and half-thickness */
  mid: Float32Array
  half: Float32Array
  finger4: P2[]
  finger5: P2[]
}
const WG = { x0: -0.46, s0: 0.0, step: 0.005, nx: 140, ns: 192 }

function wingMap(): WingMap {
  const trail = [...scallop(T3, T4, J_W, SCALLOP[0]!), ...scallop(T4, T5, J_W, SCALLOP[1]!).slice(1), ...scallop(T5, ANKLE2, [-0.1, 0.18], SCALLOP[2]!).slice(1)]
  const outline = [...spline(LEAD, 8), ...trail.slice(1), ...INNER.slice(1, -1)]
  const finger4 = spline(FINGER4, 6)
  const finger5 = spline(FINGER5, 6)
  const { nx, ns, step, x0, s0 } = WG
  const n = nx * ns
  const m = {
    dO: new Float32Array(n),
    dArm: new Float32Array(n),
    tArm: new Float32Array(n),
    dFing: new Float32Array(n),
    dForearm: new Float32Array(n),
    dF3: new Float32Array(n),
    dTrail: new Float32Array(n),
    dInner: new Float32Array(n),
    mid: new Float32Array(n),
    half: new Float32Array(n),
  }
  for (let j = 0; j < ns; j++)
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * step
      const s = s0 + j * step
      const k = i + nx * j
      const dO = polygonSdf(outline, x, s)
      const [dA, tA] = polyline(ARM, x, s)
      const dF = Math.min(polyline(finger4, x, s)[0], polyline(finger5, x, s)[0])
      m.dO[k] = dO
      m.dArm[k] = dA
      m.tArm[k] = tA
      m.dFing[k] = dF
      m.dForearm[k] = polyline([J_E, J_W], x, s)[0]
      m.dF3[k] = polyline([J_W, T3], x, s)[0]
      m.dTrail[k] = polyline(trail, x, s)[0]
      m.dInner[k] = polyline(INNER, x, s)[0]
      m.mid[k] =
        WING_Y +
        DIHEDRAL * s * s -
        REAR_DIP * smooth(-0.1, -0.28, x) * smooth(0.3, 0.06, s) +
        BILLOW * smooth(0, 0.09, Math.min(dA, dF)) * smooth(0, 0.05, -dO) * smooth(0.06, 0.14, s)
      m.half[k] = WING_HALF + RIDGE * (1 - smooth(0, 0.016, dF))
    }
  const at = (a: Float32Array, x: number, s: number) => {
    const fx = (x - x0) / step
    const fs = (s - s0) / step
    if (fx < 0 || fs < 0 || fx > nx - 1 || fs > ns - 1) return 1
    const i = Math.min(nx - 2, Math.floor(fx))
    const jj = Math.min(ns - 2, Math.floor(fs))
    const u = fx - i
    const w = fs - jj
    const k = i + nx * jj
    return (a[k]! * (1 - u) + a[k + 1]! * u) * (1 - w) + (a[k + nx]! * (1 - u) + a[k + nx + 1]! * u) * w
  }
  return { at, ...m, finger4, finger5 }
}

export const armRadius = (t: number) => lerpTable(ARM_R, t)
/** the membrane's mid-surface height at a 2D point (for pivots) */
const midAt = (m: WingMap, p: P2) => m.at(m.mid, p[0], p[1])

/** the thumb: a short hooked claw on the leading edge at the wrist, pointing forward (left wing) */
function thumbPart(m: WingMap, side: 1 | -1): Part {
  const y = midAt(m, J_W)
  const z = (p: V3): V3 => [p[0], p[1], p[2] * side]
  const [wx, ws] = J_W
  return tube(side === 1 ? 'thumbL' : 'thumbR', [z([wx + 0.01, y + 0.004, ws - 0.005]), z([wx + 0.043, y + 0.018, ws + 0.008]), z([wx + 0.059, y + 0.01, ws + 0.014])], [0.0105, 0.007, 0.0036], 0)
}

/** One wing, rest pose: the slab with a rounded rim, the leading edge's tube, the thumb. */
function wingPart(m: WingMap, side: 1 | -1): Part {
  const thumb = thumbPart(m, side)
  return {
    name: side === 1 ? 'wingL' : 'wingR',
    k: 0,
    bc: [-0.12, WING_Y + 0.02, 0.5 * side],
    br: 0.62,
    dist(x, y, z) {
      const s = z * side
      const dO = m.at(m.dO, x, s)
      if (dO > 0.06) return dO
      const mid = m.at(m.mid, x, s)
      const h = m.at(m.half, x, s)
      const dy = Math.abs(y - mid) - h
      // a slab with rounded edges
      const rr = h * 0.9
      const w0 = dO + rr
      const w1 = dy + rr
      const slab = Math.min(Math.max(w0, w1), 0) + Math.hypot(Math.max(w0, 0), Math.max(w1, 0)) - rr
      const arm = Math.hypot(m.at(m.dArm, x, s), y - mid) - armRadius(m.at(m.tArm, x, s))
      let d = smin(slab, arm, 0.012)
      if (Math.abs(s - J_W[1]) < 0.08 && x > J_W[0] - 0.035) d = smin(d, thumb.dist(x, y, z), 0.006)
      return d
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
}

/** The wing's colour band at (x, s) (left-wing coordinates). */
function wingRegion(m: WingMap, x: number, s: number): Region {
  const dA = m.at(m.dArm, x, s)
  if (dA < armRadius(m.at(m.tArm, x, s)) + 0.006) return 'plum'
  if (m.at(m.dTrail, x, s) < TEAL_W) return 'teal'
  if (Math.min(dA, m.at(m.dInner, x, s)) < PLUM_W) return 'plum'
  return 'wing'
}

/** The bones' ink at (x, s): the signed distance past a line's edge (< 0: inked), clamped. The forearm runs along
 * the leading edge to a round knuckle at the wrist, and fingers III, IV and V fan out from it to the scallops' points. */
function wingInk(m: WingMap, x: number, s: number) {
  const d = Math.min(
    m.at(m.dForearm, x, s) - BONE_W.forearm,
    m.at(m.dF3, x, s) - BONE_W.f3,
    m.at(m.dFing, x, s) - BONE_W.f45,
    Math.hypot(x - J_W[0], s - J_W[1]) - BONE_W.knuckle,
  )
  return Math.max(-INK_CLAMP, Math.min(INK_CLAMP, d))
}

/** The bones' ink as a line (tileMaterial's `line`): the offset (x, 0, s) from (x, s) to the nearest bone's line and
 * minus its half-width, the one whose edge is nearest. Interpolated across a triangle the offset stays exact, where a
 * per-vertex distance breaks a line thinner than a cell into dashes. */
function wingLine(m: WingMap, x: number, s: number): [number, number, number, number] {
  let best: [number, number, number, number] = [0.1, 0, 0, 0]
  let bd = Infinity
  const take = (q: P2, hw: number) => {
    const d = Math.hypot(q[0] - x, q[1] - s) - hw
    if (d >= bd) return
    bd = d
    best = [q[0] - x, 0, q[1] - s, -hw]
  }
  const along = (P: P2[], hw: number) => {
    const [, t] = polyline(P, x, s)
    const i = Math.min(P.length - 2, Math.floor(t))
    take(lerp2(P[i]!, P[i + 1]!, t - i), hw)
  }
  along([J_E, J_W], BONE_W.forearm)
  along([J_W, T3], BONE_W.f3)
  along(m.finger4, BONE_W.f45)
  along(m.finger5, BONE_W.f45)
  take(J_W, BONE_W.knuckle)
  return best
}

// ── rig ─────────────────────────────────────────────────────────────────────
export const BONES = [
  'root',
  'head',
  'jaw',
  'earL',
  'earR',
  'shoulderL',
  'elbowL',
  'wristL',
  'f4L',
  'f5L',
  'shoulderR',
  'elbowR',
  'wristR',
  'f4R',
  'f5R',
  'hipL',
  'kneeL',
  'hipR',
  'kneeR',
  'flankL',
  'flankR',
] as const
export const HEAD_BONE = 1
export const JAW_BONE = 2
export const EAR_BONES: [number, number] = [3, 4]
/** each wing's shoulder, elbow, wrist (finger III), finger IV and finger V: left, right */
export const WING_BONES: [number[], number[]] = [
  [5, 6, 7, 8, 9],
  [10, 11, 12, 13, 14],
]
/** each leg's hip and knee: left, right */
export const LEG_BONES: [number[], number[]] = [
  [15, 16],
  [17, 18],
]
/** each wing's membrane root along the flank (left, right): the arm membrane by the body rides it, so the hang can fold
 * it down against the side (on the root it kept its spread and stood out from the body like a pair of fins) */
export const FLANK_BONES: [number, number] = [19, 20]
/** the flank bones' pivot (left): on the membrane's root line, inside the body */
const FLANK: V3 = [-0.05, WING_Y, 0.04]
export const BONE_PARENT = [-1, 0, 1, 1, 1, 0, 5, 6, 7, 7, 0, 10, 11, 12, 12, 0, 15, 0, 17, 0, 0]

function bonePivots(m: WingMap, earRoots: V3[], hinge: V3): V3[] {
  const w3 = (p: P2, side: number): V3 => [p[0], midAt(m, p), p[1] * side]
  const piv: V3[] = [[0, 0, 0], NECK, hinge, earRoots[0]!, earRoots[1]!]
  for (const side of [1, -1]) {
    const s = w3(J_S, side)
    piv.push(s, w3(J_E, side), w3(J_W, side), w3(J_W, side), w3(J_W, side))
  }
  for (const side of [1, -1]) piv.push([HIP[0], HIP[1], HIP[2] * side], [KNEE[0], KNEE[1], KNEE[2] * side])
  for (const side of [1, -1]) piv.push([FLANK[0], FLANK[1], FLANK[2] * side])
  return piv
}

// ── paint ───────────────────────────────────────────────────────────────────
// 'fur' first: a tile whose centre falls in an unpainted cell reads as fur
export const REGIONS = ['fur', 'mantle', 'cream', 'pink', 'wing', 'plum', 'teal', 'claw'] as const
export type Region = (typeof REGIONS)[number]
export const PALETTE: Record<Region, Rgb> = {
  // deep violet-plum fur
  fur: [0x4b, 0x2e, 0x63],
  // the marigold (cempasúchil) mantle
  mantle: [0xf2, 0xa3, 0x1b],
  // the face, muzzle and belly: warm caramel-cream
  cream: [0xe8, 0xb2, 0x7a],
  // rose (the ear cups' ink is this colour: see MOUTH_INK)
  pink: [0xec, 0x6f, 0x9a],
  // the membrane: magenta-rose, a darker plum band by the body and arm, a turquoise scalloped band
  wing: [0xc2, 0x40, 0x7e],
  plum: [0x6e, 0x2a, 0x62],
  teal: [0x27, 0xb3, 0xa4],
  // thumb and toe claws: bare ivory
  claw: [0xf4, 0xea, 0xd2],
}
/** bare, no paper: the claws */
export const BARE_REGIONS: Region[] = ['claw']
export const BAT_PAPER = (): Paper => ({ colors: REGIONS.map((r) => PALETTE[r]), tileW: TILE_W, tileH: TILE_H, vox: VOX })

const HEAD_PARTS = new Set(['head', 'muzzle', 'chin', 'nose', 'tragus'])

/** the head's own angles at a head-local point: yaw from the front, pitch */
function headAngles(l: V3) {
  return { yaw: Math.atan2(Math.abs(l[2]), l[0]), pitch: Math.atan2(l[1], Math.hypot(l[0], l[2])) }
}

function headRegion(v: HeadSpec, name: string, p: V3, jit: number): Region {
  const l = hlocal(v, p)
  if (name === 'nose' || name === 'muzzle' || name === 'chin') return 'cream'
  const { yaw, pitch } = headAngles(l)
  if (l[0] > 0) {
    const e = (yaw / v.face.yaw) ** 2 + ((pitch - v.face.pitch) / v.face.pitchR) ** 2
    if (e < 1 + jit * 3) return 'cream'
  }
  if (l[0] < v.nape + jit && l[1] < 0.04) return 'mantle'
  return 'fur'
}

/** the cream bib: an oval under the chest and belly (r1's cut by a level plane read as a flat slab from below) */
const BIB = { c: [-0.03, 0] as [number, number], r: [0.14, 0.062] as [number, number], top: -0.045 }

function bodyRegion(v: HeadSpec, p: V3, jit: number): Region {
  if (p[1] < BIB.top + jit * 0.5 && ((p[0] - BIB.c[0]) / BIB.r[0]) ** 2 + ((p[2] - BIB.c[1]) / BIB.r[1]) ** 2 < 1 + jit * 4) return 'cream'
  // the marigold collar: the shoulders and the nape only, so the back behind it shows the plum fur
  if (p[0] > v.mantle + jit && p[1] > -0.06) return 'mantle'
  return 'fur'
}

interface PaintCtx {
  v: HeadSpec
  m: WingMap
  ears: Ear[]
}

function regionOf(c: PaintCtx, name: string, p: V3, jit: number): Region {
  if (name === 'wingL' || name === 'wingR') {
    const s = p[2] * (name === 'wingL' ? 1 : -1)
    return wingRegion(c.m, p[0], s)
  }
  if (name === 'thumbL' || name === 'thumbR') return 'claw'
  if (name === 'legL' || name === 'legR') return p[0] < CLAW_X ? 'claw' : 'plum'
  // (the cups' rose is ink: see EAR_INK)
  if (name === 'earL' || name === 'earR') return 'fur'
  if (HEAD_PARTS.has(name)) return headRegion(c.v, name, p, jit)
  return bodyRegion(c.v, p, jit)
}

function paint(c: PaintCtx, parts: Part[], wingParts: Part[], body: Field, min: V3, dims: V3): Tiles {
  const [ni, nj, nk] = dims
  const data = new Uint8Array(ni * nj * nk)
  const all = [...parts, ...wingParts]
  for (let k = 0; k < nk; k++)
    for (let j = 0; j < nj; j++)
      for (let i = 0; i < ni; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, min[2] + (k + 0.5) * VOX]
        let best = VOX * 3
        let part: Part | null = null
        // by the body's surface the body's own colours win (the wings' roots are buried in the flank)
        const onBody = Math.abs(body(...p)) < VOX * 1.5
        for (const q of onBody ? parts : all) {
          if (Math.hypot(p[0] - q.bc[0], p[1] - q.bc[1], p[2] - q.bc[2]) - q.br > best) continue
          const d = q.dist(...p)
          if (d < best) {
            best = d
            part = q
          }
        }
        if (!part) continue
        const jit = (hash(i, j, k, 3) - 0.5) * 0.03
        data[i + ni * (j + nj * k)] = REGIONS.indexOf(regionOf(c, part.name, p, jit))
      }
  return { data, min, dims }
}

export function regionAt(tiles: Tiles, p: V3): Region {
  const [ni, nj, nk] = tiles.dims
  const i = Math.min(ni - 1, Math.max(0, Math.floor((p[0] - tiles.min[0]) / VOX)))
  const j = Math.min(nj - 1, Math.max(0, Math.floor((p[1] - tiles.min[1]) / VOX)))
  const k = Math.min(nk - 1, Math.max(0, Math.floor((p[2] - tiles.min[2]) / VOX)))
  return REGIONS[tiles.data[i + ni * (j + nj * k)]!]!
}

// ── skin ────────────────────────────────────────────────────────────────────
/** the softmax's temperature over the part groups' distances */
const SKIN_TAU = 0.012

type Weights = Map<number, number>
const addW = (w: Weights, bone: number, v: number) => v > 0 && w.set(bone, (w.get(bone) ?? 0) + v)
function top4(w: Weights): [number[], number[]] {
  const list = [...w.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4)
  const sum = list.reduce((a, [, v]) => a + v, 0) || 1
  const idx = list.map(([b]) => b)
  const wt = list.map(([, v]) => v / sum)
  while (idx.length < 4) {
    idx.push(0)
    wt.push(0)
  }
  return [idx, wt]
}

/** The body's weights at a rest-pose point: softmax over the part groups (body, head, ears, the nearer leg), the
 * head's share under the slit to the jaw, a leg's split between hip and knee along it. */
function bodyWeights(parts: Part[], face: Face, p: V3): Weights {
  const groups: Record<string, number> = { body: Infinity, head: Infinity, earL: Infinity, earR: Infinity, leg: Infinity }
  const side = p[2] >= 0 ? 1 : -1
  for (const q of parts) {
    if (!near(q, p, 0.12)) continue
    const n = q.name
    const g = n === 'body' || n === 'chest' ? 'body' : HEAD_PARTS.has(n) ? 'head' : n === 'earL' || n === 'earR' ? n : n === (side === 1 ? 'legL' : 'legR') ? 'leg' : null
    if (!g) continue
    groups[g] = Math.min(groups[g]!, q.dist(...p))
  }
  const dmin = Math.min(...Object.values(groups))
  const w: Weights = new Map()
  const soft = (d: number) => (Number.isFinite(d) ? Math.exp(-(d - dmin) / SKIN_TAU) : 0)
  addW(w, 0, soft(groups.body!))
  const head = soft(groups.head!)
  const jaw = head * face.jawShare(p)
  addW(w, HEAD_BONE, head - jaw)
  addW(w, JAW_BONE, jaw)
  addW(w, EAR_BONES[0], soft(groups.earL!))
  addW(w, EAR_BONES[1], soft(groups.earR!))
  const leg = soft(groups.leg!)
  if (leg > 0) {
    const hip: V3 = [HIP[0], HIP[1], HIP[2] * side]
    const ank: V3 = [ANKLE[0], ANKLE[1], ANKLE[2] * side]
    const u = dot(sub(p, hip), sub(ank, hip)) / dot(sub(ank, hip), sub(ank, hip))
    const knee = smooth(0.35, 0.6, u)
    const [hb, kb] = LEG_BONES[side === 1 ? 0 : 1]!
    addW(w, hb!, leg * (1 - knee))
    addW(w, kb!, leg * knee)
  }
  return w
}

/** angle round the wrist (atan2 of x over s) */
const wristAngle = (x: number, s: number) => Math.atan2(x - J_W[0], s - J_W[1])
const TH3 = wristAngle(...T3)
const TH4 = wristAngle(...T4)
const TH5 = wristAngle(...T5)

/** A left-wing vertex's weights (bone ids of the left wing, the root and the left knee). */
function wingWeights(m: WingMap, x: number, s: number, thumb: boolean): Weights {
  const [sh, el, wr, f4, f5] = WING_BONES[0]!
  const w: Weights = new Map()
  if (thumb) {
    w.set(wr!, 1)
    return w
  }
  const [dA, tA] = polyline(ARM, x, s)
  /** the arm's own weights by where along it */
  const arm = (k: number) => {
    const a = smooth(0.8, 1.15, tA)
    const b = smooth(1.85, 2.15, tA)
    addW(w, sh!, k * (1 - a))
    addW(w, el!, k * a * (1 - b))
    addW(w, wr!, k * b)
  }
  const tubeShare = 1 - smooth(armRadius(tA) + 0.002, armRadius(tA) + 0.02, dA)
  arm(tubeShare)
  const mem = 1 - tubeShare
  if (mem <= 0) return w
  const th = wristAngle(x, s)
  const r = Math.hypot(x - J_W[0], s - J_W[1])
  if (th <= TH3 && th >= TH5) {
    // the hand: between neighbouring fingers by angle, the wrist holding what's close to it
    const near = 1 - smooth(0.02, 0.09, r)
    let a3 = 0
    let a4 = 0
    let a5 = 0
    if (th >= TH4) {
      const k = smooth(0, 1, (TH3 - th) / (TH3 - TH4))
      a3 = 1 - k
      a4 = k
    } else {
      const k = smooth(0, 1, (TH4 - th) / (TH4 - TH5))
      a4 = 1 - k
      a5 = k
    }
    addW(w, wr!, mem * (near + (1 - near) * a3))
    addW(w, f4!, mem * (1 - near) * a4)
    addW(w, f5!, mem * (1 - near) * a5)
    return w
  }
  if (th > TH3) {
    // in front of the leading edge (only the tube's own skin): the arm
    arm(mem)
    return w
  }
  // the arm membrane: between the bones (finger V, the arm) and the body's flank and the leg, by relative nearness
  const dV = polyline(m.finger5, x, s)[0]
  const dI = polyline(INNER, x, s)[0]
  const chain = Math.min(dA, dV)
  const toBody = dI < 1e-6 ? 1 : chain / (chain + dI)
  const vShare = dA / (dA + dV + 1e-9)
  const bones = mem * (1 - toBody)
  addW(w, f5!, bones * vShare)
  arm(bones * (1 - vShare))
  // (r3: the flank bone all the way to the ankle, none on the knee: the hang's folded legs dragged B's wrapped membrane)
  addW(w, FLANK_BONES[0], mem * toBody)
  return w
}

// ── flaps ───────────────────────────────────────────────────────────────────
/** the share of sampled flaps kept (sparse: the belly's edge and the rump, r3: none on the head nor along the spine) */
const FLAP_KEEP = 0.5
/** flaps only behind this x and below this y (the lower outline: r2's crest along the spine, the tuft between the ears
 * and the flaps under the chin and at the jaw's hinge are gone; r4: none at the lower chest, only the rump's) */
const FLAP_ZONE = { x: -0.09, y: 0 }
/** flaps only where one bone holds at least this share of the skin (they ride it rigidly) */
const FLAP_SHARED = 0.95

function bodyFlaps(mesh: THREE.BufferGeometry, s: OutlineFlapSettings, tiles: Tiles, weightsAt: (p: V3) => Weights, avoid: { p: V3; r: number }[]): Flap[][] {
  const flaps = outlineFlaps(
    mesh,
    s,
    (p) => {
      const w = weightsAt(p)
      let bone = -1
      for (const [b, x] of w) if (x >= FLAP_SHARED) bone = b
      if (bone !== 0) return null
      if (p[0] > FLAP_ZONE.x || p[1] > FLAP_ZONE.y) return null
      for (const a of avoid) if (Math.hypot(...sub(p, a.p)) < a.r) return null
      const region = regionAt(tiles, p)
      if (region === 'pink' || region === 'claw' || region === 'plum') return null
      // not along the wings' roots
      if (Math.abs(p[1] - WING_Y) < 0.035 && Math.abs(p[2]) > 0.06) return null
      const h = hash(Math.round(p[0] * 997), Math.round(p[1] * 997), Math.round(p[2] * 997), 5)
      if (h > FLAP_KEEP) return null
      return PALETTE[region]
    },
    // lying back along the body
    (p) => norm([-1, p[1] < -0.04 ? -0.4 : 0.05, 0]),
    17,
  )
  const out: Flap[][] = BONES.map(() => [])
  for (const fl of flaps) {
    const w = weightsAt(fl.p)
    let bone = 0
    for (const [b, x] of w) if (x >= FLAP_SHARED) bone = b
    out[bone]!.push(fl)
  }
  return out
}

// ── the hang's folded wings ─────────────────────────────────────────────────
/** the torso the folded wings lie on: the body egg and the chest */
const torsoParts = (v: HeadSpec): Part[] => [ellipsoid('body', BODY_C, v.body, 0), ellipsoid('chest', CHEST_C, CHEST_R, 0.06)]

/** (r4) Hanging, the body is drawn in by its wrapped wings: across (z) it's scaled by `squeeze(x)`, most at the chest so
 * the cloak tapers toward the neck, so the wrapped bat is about as wide as its head (r3's cloak on the full torso
 * bulged into an egg 1.6× the head's width). A morph on the body (`hangPos`), weighed by how much of each vertex rides
 * the root and the legs (none of the head, so the neck blends). */
const HANG_SQUEEZE = { rump: 0.8, chest: 0.66, from: -0.15, to: 0.02 }
const squeeze = (x: number) => HANG_SQUEEZE.rump + (HANG_SQUEEZE.chest - HANG_SQUEEZE.rump) * smooth(HANG_SQUEEZE.from, HANG_SQUEEZE.to, x)

/** the drawn-in torso as a distance field: the torso's at (x, y, z / squeeze), divided by its gradient's length */
function squeezedTorso(torso: Field): Field {
  const f: Field = (x, y, z) => torso(x, y, z / squeeze(x))
  const e = 0.0008
  return (x, y, z) => {
    const d = f(x, y, z)
    if (Math.abs(d) > 0.06) return d * HANG_SQUEEZE.chest
    const gx = f(x + e, y, z) - f(x - e, y, z)
    const gy = f(x, y + e, z) - f(x, y - e, z)
    const gz = f(x, y, z + e) - f(x, y, z - e)
    return (d * 2 * e) / (Math.hypot(gx, gy, gz) || 2 * e)
  }
}

/** The body's hang shape: each vertex's z drawn in by the squeeze, as much as it rides the root and the legs. */
function setHangBody(g: THREE.BufferGeometry) {
  const pos = g.attributes.position as THREE.BufferAttribute
  const nrm = g.attributes.normal as THREE.BufferAttribute
  const si = g.attributes.skinIndex as THREE.BufferAttribute
  const sw = g.attributes.skinWeight as THREE.BufferAttribute
  const torsoBones = new Set([0, ...LEG_BONES[0]!, ...LEG_BONES[1]!])
  const hp = new Float32Array(pos.count * 3)
  const hn = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    let w = 0
    for (let k = 0; k < 4; k++) if (torsoBones.has(si.getComponent(i, k))) w += sw.getComponent(i, k)
    const x = pos.getX(i)
    const s = 1 - (1 - squeeze(x)) * w
    hp.set([x, pos.getY(i), pos.getZ(i) * s], i * 3)
    const n = norm([nrm.getX(i), nrm.getY(i), nrm.getZ(i) / s])
    hn.set(n, i * 3)
  }
  g.setAttribute('hangPos', new THREE.BufferAttribute(hp, 3))
  g.setAttribute('hangNormal', new THREE.BufferAttribute(hn, 3))
}

/** Around the body's long axis (x): the angle from the spine (+y) toward the left side (+z), on to the belly (π), and
 * past it toward the right; `RN` turns it into a nominal arc length, a = angle × RN, so outlines are drawn in (x, a). */
const RN = 0.115
/** the point at `off` from the torso's surface (+ out), at x, angle `phi` round the axis (bisection along the ray) */
function onTorso(torso: Field, x: number, phi: number, off: number): V3 {
  const c = Math.cos(phi)
  const s = Math.sin(phi)
  let lo = 0
  let hi = 0.4
  for (let i = 0; i < 28; i++) {
    const r = (lo + hi) / 2
    if (torso(x, r * c, r * s) < off) lo = r
    else hi = r
  }
  return [x, lo * c, lo * s]
}

/** a scalloped hem through the finger points, each scallop bowed `depth` toward smaller a (toward the forearm) */
function hemThrough(pts: P2[], depth: number): P2[] {
  const out: P2[] = [pts[0]!]
  for (let i = 1; i < pts.length; i++) {
    const P = pts[i - 1]!
    const Q = pts[i]!
    const m = lerp2(P, Q, 0.5)
    out.push(...scallop(P, Q, [m[0], m[1] - 1], depth, 10).slice(1))
  }
  return out
}

/**
 * The cloak (the left piece, drawn in (x, a); the right is its mirror): a membrane shell hugging the drawn-in torso
 * (its mid-surface `gap` off the fur, `half` thick either side: its inner face just on the fur, so it never stands
 * off), sunk into the fur along its root edge on the back and at its rump end (so it grows out of the flank and ends
 * cleanly short of the legs, r3's corner tore into shards against the thighs), cut to `outline` with a rounded rim.
 * The forearm is a ridge down the side, elbow by the neck, wrist by the rump with the thumb claw; the fingers are inked
 * from the wrist to a scalloped turquoise hem (ink too, so it follows the scallops: r3's tiled hem stepped along the
 * rows) that meets its mirror over the chest, a V opening showing the belly. It stops short of the shoulders, so the
 * marigold collar shows round the neck (r3's reached the neck and hid it).
 */
const CLOAK_HEM_POINTS: P2[] = [
  [-0.11, 0.316],
  [-0.06, 0.34],
  [-0.012, 0.355],
]
const CLOAK_HEM = hemThrough([[-0.168, 0.265], ...CLOAK_HEM_POINTS], 0.008)
const CLOAK = {
  // from the wrist's tip by the feet up the root edge (the back of the flank) to the elbow's by the shoulder, down
  // round the chest to where the hems meet, back up the hem
  outline: [
    [-0.176, 0.215],
    [-0.168, 0.16],
    [-0.145, 0.121],
    [-0.1, 0.116],
    [-0.02, 0.118],
    [0.004, 0.14],
    [0.014, 0.185],
    [0.008, 0.23],
    [-0.006, 0.29],
    [-0.012, 0.33],
    ...[...CLOAK_HEM].reverse(),
    [-0.178, 0.245],
  ] as P2[],
  hem: CLOAK_HEM,
  /** the hem's turquoise width, growing from nothing at the rump end */
  teal: 0.017,
  root: 0.128,
  /** the wrist's tip: sunk into the fur behind `rump[1]`, wholly under it by `rump[0]` (by the thighs); and the elbow's
   * end thinning into the fur past `neck[0]`, under it by `neck[1]` (so the cloak tapers into the collar, not a box) */
  rump: [-0.2, -0.13] as P2,
  neck: [-0.035, 0.016] as P2,
  gap: 0.0105,
  half: 0.0095,
  /** the forearm, elbow (by the neck) to wrist (by the rump) */
  arm: [
    [-0.03, 0.196],
    [-0.152, 0.2],
  ] as [P2, P2],
  armR: 0.0085,
  thumb: [
    [-0.152, 0.2],
    [-0.172, 0.224],
  ] as [P2, P2],
}
/** the cloak's finger ink half-width */
const CLOAK_BONE_W = 0.0042
/** the cloak's ink: the charcoal finger bones (a line, see cloakField's `line`), the turquoise hem below -0.02 (`ink`,
 * its edge steep, so the charcoal between the bands is a hairline; unclamped near the bands: a clamped value blended
 * with another across a triangle moved the edge triangle by triangle, a sawtooth) */
export const CLOAK_INK: Ink = [
  { below: 0, color: [0x2a, 0x1c, 0x2c] },
  { below: -0.02, color: PALETTE.teal },
]
const HEM_STEEP = 40

interface CloakField {
  part: Part
  /** at a point (left side): the region, the ink (the hem), the line (the fingers), and whether the simplifier keeps it */
  region: (p: V3) => Region
  ink: (p: V3) => number
  line: (p: V3) => [number, number, number, number]
  lock: (p: V3) => boolean
}

function cloakField(torso: Field): CloakField {
  const c = CLOAK
  const lift = (q: P2, off: number) => onTorso(torso, q[0], q[1] / RN, off)
  const armT = tube('cloakArm', [0, 0.25, 0.5, 0.75, 1].map((t) => lift(lerp2(c.arm[0], c.arm[1], t), c.gap + c.half * 0.2)), [c.armR * 0.55, c.armR * 0.85, c.armR * 0.75, c.armR * 0.7, c.armR * 0.8], 0)
  const thumbT = tube('cloakThumb', [lift(c.thumb[0], c.gap + c.half * 0.4), lift(lerp2(c.thumb[0], c.thumb[1], 0.6), c.gap + c.half * 0.8), lift(c.thumb[1], c.gap + c.half * 0.3)], [0.0075, 0.0055, 0.0028], 0)
  const coords = (x: number, y: number, z: number): P2 => [x, Math.atan2(z, y) * RN]
  // (the finger tips on the hem, past the rump end's)
  const fingers: P2[][] = CLOAK_HEM_POINTS.map((q) => [c.arm[1], q])
  const part: Part = {
    name: 'cloak',
    k: 0,
    bc: [-0.07, 0, 0.1],
    br: 0.24,
    dist(x, y, z) {
      const [, a] = coords(x, y, z)
      const dO = polygonSdf(c.outline, x, a)
      if (dO > 0.05) return dO
      const att = Math.min(smooth(c.root, c.root + 0.035, a), smooth(c.rump[0], c.rump[1], x), 1 - smooth(c.neck[0], c.neck[1], x))
      const e = torso(x, y, z) - (c.gap * att - 0.014 * (1 - att))
      // the shell, cut to the outline with a rounded rim
      const rr = c.half * 0.9
      const w0 = dO + rr
      const w1 = Math.abs(e) - c.half + rr
      let d = Math.min(Math.max(w0, w1), 0) + Math.hypot(Math.max(w0, 0), Math.max(w1, 0)) - rr
      d = smin(d, armT.dist(x, y, z), 0.01)
      d = smin(d, thumbT.dist(x, y, z), 0.005)
      return d
    },
    info(_x, _y, _z, out) {
      out.t = 0
      out.a = 0
      out.r = 0
    },
  }
  const region = (p: V3): Region => {
    if (thumbT.dist(...p) < 0.004) return 'claw'
    const [, a] = coords(...p)
    if (a < c.root + 0.028) return 'plum'
    if (armT.dist(...p) < 0.008) return 'plum'
    return 'wing'
  }
  const hemD = (x: number, a: number) => {
    const [d, t] = polyline(c.hem, x, a)
    return d - c.teal * smooth(0, (c.hem.length - 1) * 0.3, t)
  }
  const fingerD = (x: number, a: number) => {
    let d = Infinity
    for (const f of fingers) d = Math.min(d, polyline(f, x, a)[0] - CLOAK_BONE_W)
    return d
  }
  const ink = (p: V3) => {
    const [x, a] = coords(...p)
    return Math.max(-2, Math.min(2, hemD(x, a) * HEM_STEEP - 0.021))
  }
  /** the offset to the nearest finger's line, found in (x, a) and lifted back round the axis at p's radius (the caller
   * keeps its part along the surface: the drawn-in torso isn't round, so the radius alone leaves a radial error) */
  const line = (p: V3): [number, number, number, number] => {
    const [x, a] = coords(...p)
    let bd = Infinity
    let d2 = Infinity
    let q: P2 = [x, a]
    for (const f of fingers) {
      const [d, t] = polyline(f, x, a)
      if (d >= bd) {
        d2 = Math.min(d2, d)
        continue
      }
      d2 = bd
      bd = d
      const i = Math.min(f.length - 2, Math.floor(t))
      q = lerp2(f[i]!, f[i + 1]!, t - i)
    }
    const r = Math.hypot(p[1], p[2])
    const phi = q[1] / RN
    // no ink midway between two fingers: there the offsets to each point opposite ways and, blended across a
    // triangle, shrink to nothing (a zigzag of ink along the gap)
    const clear = smooth(0.003, 0.009, d2 - bd)
    return [q[0] - p[0], r * Math.cos(phi) - p[1], r * Math.sin(phi) - p[2], -CLOAK_BONE_W * clear + 0.006 * (1 - clear)]
  }
  const lock = (p: V3) => {
    const [x, a] = coords(...p)
    return fingerD(x, a) < 0.009 || Math.abs(hemD(x, a)) < 0.012
  }
  return { part, region, ink, line, lock }
}

/** A geometry mirrored across z (winding reversed). */
function mirrorZ(g: THREE.BufferGeometry) {
  const out = g.clone()
  for (const name of ['position', 'normal', 'inkLine']) {
    const a = out.attributes[name] as THREE.BufferAttribute
    for (let i = 0; i < a.count; i++) a.setZ(i, -a.getZ(i))
  }
  const index = out.index!
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1)
    index.setX(i + 1, index.getX(i + 2))
    index.setX(i + 2, b)
  }
  return out
}

/** The cloak (both pieces in one geometry, rest space, riding the root) with its own paper grid. */
function buildCloak(torso: Field, simplify: SimplifySettings | null): { geometry: THREE.BufferGeometry; tiles: Tiles } {
  const cf = cloakField(torso)
  const fine = surfaceNets(fieldOf([cf.part]), [-0.24, -0.16, -0.02], [0.08, 0.16, 0.16], WING_MESH_H)
  const pos = fine.attributes.position as THREE.BufferAttribute
  const nrm = fine.attributes.normal as THREE.BufferAttribute
  const ink = new Float32Array(pos.count)
  const line = new Float32Array(pos.count * 4)
  const lock = new Uint8Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    ink[i] = cf.ink(p)
    const l = cf.line(p)
    const n: V3 = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
    line.set([...tangent([l[0], l[1], l[2]], n), l[3]], i * 4)
    lock[i] = cf.lock(p) ? 1 : 0
  }
  fine.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
  fine.setAttribute('inkLine', new THREE.BufferAttribute(line, 4))
  fine.setAttribute('planeBias', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3))
  const left = simplify ? simplifyMesh(fine, WING_SIMPLIFY, lock) : fine
  const right = mirrorZ(left)
  // both pieces in one geometry
  const merged = new THREE.BufferGeometry()
  const n = left.attributes.position!.count
  for (const name of ['position', 'normal', 'ink', 'inkLine', 'planeBias']) {
    const a = left.attributes[name] as THREE.BufferAttribute
    const b = right.attributes[name] as THREE.BufferAttribute
    const arr = new Float32Array(a.array.length * 2)
    arr.set(a.array as Float32Array)
    arr.set(b.array as Float32Array, a.array.length)
    merged.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize))
  }
  const li = left.index!.array
  const ri = right.index!.array
  const idx = new Uint32Array(li.length + ri.length)
  idx.set(li)
  for (let i = 0; i < ri.length; i++) idx[li.length + i] = ri[i]! + n
  merged.setIndex(new THREE.BufferAttribute(idx, 1))
  // its paper: a grid of its own round it
  const min: V3 = [-0.26, -0.18, -0.18]
  const dims: V3 = [Math.ceil(0.36 / VOX) + 1, Math.ceil(0.36 / VOX) + 1, Math.ceil(0.36 / VOX) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const p: V3 = [min[0] + (i + 0.5) * VOX, min[1] + (j + 0.5) * VOX, Math.abs(min[2] + (k + 0.5) * VOX)]
        if (Math.abs(cf.part.dist(...p)) > VOX * 3) continue
        data[i + dims[0] * (j + dims[1] * k)] = REGIONS.indexOf(cf.region(p))
      }
  return { geometry: merged, tiles: { data, min, dims } }
}

// ── assemble ────────────────────────────────────────────────────────────────
export interface Murcielago {
  /** the body: skinned to BONES; carries `ink` (the mouth's walls, nostrils), `inkLine` (the mouth), `planeBias`, and
   * the hang's drawn-in shape `hangPos` / `hangNormal` (a morph target in the stage) */
  body: THREE.BufferGeometry
  /** the wings (left, right), skinned to the same bones; `inkLine` (the finger bones; `ink` their scalar distance, for
   * the simplifier), `planeBias` */
  wings: [THREE.BufferGeometry, THREE.BufferGeometry]
  tiles: Tiles
  eyes: EyeSpec[]
  /** silhouette flaps per bone */
  flaps: Flap[][]
  /** each bone's rest pivot (BONES order) */
  pivots: V3[]
  /** the jaw's rest turn that presses the lips shut (see SLIT) */
  jawShut: number
  /** the front of the mouth (rest pose), and the mouth's inside pieces */
  lips: V3
  tongue: { c: V3; r: V3 }
  canines: { p: V3; len: number; r: number }[]
  /** the hang's cloak (rest space, riding the root) and its own paper grid */
  cloak: { geometry: THREE.BufferGeometry; tiles: Tiles }
}

function bounds(parts: Part[], pad: number): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of parts)
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, p.bc[i]! - p.br - pad)
      max[i] = Math.max(max[i]!, p.bc[i]! + p.br + pad)
    }
  return { min, max }
}

/** The left wing mirrored into the right (z flipped, winding reversed, its bones swapped for the right's). */
function mirrorWing(g: THREE.BufferGeometry) {
  const out = g.clone()
  for (const name of ['position', 'normal', 'inkLine']) {
    const a = out.attributes[name] as THREE.BufferAttribute
    for (let i = 0; i < a.count; i++) a.setZ(i, -a.getZ(i))
  }
  const index = out.index!
  for (let i = 0; i < index.count; i += 3) {
    const b = index.getX(i + 1)
    index.setX(i + 1, index.getX(i + 2))
    index.setX(i + 2, b)
  }
  const swap = new Map<number, number>()
  WING_BONES[0]!.forEach((b, i) => swap.set(b, WING_BONES[1]![i]!))
  LEG_BONES[0]!.forEach((b, i) => swap.set(b, LEG_BONES[1]![i]!))
  swap.set(FLANK_BONES[0], FLANK_BONES[1])
  const si = out.attributes.skinIndex as THREE.BufferAttribute
  for (let i = 0; i < si.array.length; i++) si.array[i] = swap.get(si.array[i]!) ?? si.array[i]!
  out.computeBoundingSphere()
  return out
}

export function buildMurcielago(eyeScale: number, flapSettings: OutlineFlapSettings, simplify: SimplifySettings | null): Murcielago {
  const v = HEAD
  const wm = wingMap()
  const base = baseParts(v)
  const { ears, tragi } = earParts(v, fieldOf(base))
  const parts = [...base, ...ears.map((e) => e.solid), legPart(1), legPart(-1)]
  const plain = fieldOf(parts)
  const fc = face(plain, v, eyeScale, ears, tragi)
  const b = bounds(parts, 0.025)
  const mesh = surfaceNets(fc.carve(plain), b.min, b.max, MESH_H)

  // attributes on the fine mesh: ink (the mouth's walls, nostrils), the mouth's line, the plane bias
  const setPaper = (g: THREE.BufferGeometry) => {
    const pos = g.attributes.position as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const line = new Float32Array(pos.count * 4)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      ink[i] = fc.inkAt(p)
      line.set(fc.lineAt(p), i * 4)
    }
    g.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    g.setAttribute('inkLine', new THREE.BufferAttribute(line, 4))
    // the ears' fronts, and above all their hollows, lay their tiles on the forward plane (see EAR_HOLLOW_BIAS); only
    // out along the ear, not at its root on the skull, and only where the skin faces forward at all
    const nrm = g.attributes.normal as THREE.BufferAttribute
    const bias = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      for (const e of ears) {
        if (!near(e.solid, p, 0.02)) continue
        const on = smooth(0.012, 0.003, e.solid.dist(...p))
        if (on <= 0) continue
        const along = smooth(0.1, 0.3, dot(sub(p, e.root), e.up) / v.ear.len)
        const nx = nrm.getX(i)
        bias[i * 3] = on * along * (EAR_FRONT_BIAS * smooth(-0.1, 0.3, nx) + EAR_HOLLOW_BIAS * smooth(0.03, 0.006, e.cup.dist(...p)) * smooth(0.25, 0.6, nx))
      }
    }
    g.setAttribute('planeBias', new THREE.BufferAttribute(bias, 3))
  }
  setPaper(mesh)
  // the fine mesh is kept round the mouth (its slit's walls and lips) and the nostrils
  const mpos = mesh.attributes.position as THREE.BufferAttribute
  const lock = new Uint8Array(mpos.count)
  // (and round the ear cups' ink, so its edge keeps the fine mesh's vertices)
  const minkA = mesh.attributes.ink as THREE.BufferAttribute
  for (let i = 0; i < mpos.count; i++) lock[i] = fc.inMouth([mpos.getX(i), mpos.getY(i), mpos.getZ(i)]) || minkA.getX(i) < 0.01 ? 1 : 0
  const body = simplify ? simplifyMesh(mesh, simplify, lock) : mesh
  const weightsAt = (p: V3) => bodyWeights(parts, fc, p)
  {
    const pos = body.attributes.position as THREE.BufferAttribute
    const idx = new Uint16Array(pos.count * 4)
    const wt = new Float32Array(pos.count * 4)
    for (let i = 0; i < pos.count; i++) {
      const [bi, bw] = top4(weightsAt([pos.getX(i), pos.getY(i), pos.getZ(i)]))
      idx.set(bi, i * 4)
      wt.set(bw, i * 4)
    }
    body.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
    body.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
  }
  setHangBody(body)

  // the left wing, meshed apart; ink, weights; the right is its mirror
  const wl = wingPart(wm, 1)
  const wingFine = surfaceNets(fieldOf([wl]), [-0.42, WING_Y - 0.06, 0.03], [0.14, WING_Y + 0.1, 0.9], WING_MESH_H)
  {
    const pos = wingFine.attributes.position as THREE.BufferAttribute
    const ink = new Float32Array(pos.count)
    const line = new Float32Array(pos.count * 4)
    const nrm = wingFine.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const face = smooth(INK_FACE.lo, INK_FACE.hi, Math.abs(nrm.getY(i)))
      ink[i] = INK_CLAMP + (wingInk(wm, pos.getX(i), pos.getZ(i)) - INK_CLAMP) * face
      const l = wingLine(wm, pos.getX(i), pos.getZ(i))
      // off the faces (the rim) the line's width goes negative: no ink
      l[3] = l[3] * face + INK_CLAMP * (1 - face)
      line.set(l, i * 4)
    }
    wingFine.setAttribute('ink', new THREE.BufferAttribute(ink, 1))
    wingFine.setAttribute('inkLine', new THREE.BufferAttribute(line, 4))
    wingFine.setAttribute('planeBias', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3))
  }
  // the fine mesh is kept along the bones' ink (simplified, a line over the leading edge's round tube broke into dashes)
  const wlock = new Uint8Array((wingFine.attributes.ink as THREE.BufferAttribute).array.map((k) => (k < 0.008 ? 1 : 0)))
  const left = simplify ? simplifyMesh(wingFine, WING_SIMPLIFY, wlock) : wingFine
  {
    const pos = left.attributes.position as THREE.BufferAttribute
    const bias = left.attributes.planeBias as THREE.BufferAttribute
    const idx = new Uint16Array(pos.count * 4)
    const wt = new Float32Array(pos.count * 4)
    const thumb = thumbPart(wm, 1)
    for (let i = 0; i < pos.count; i++) {
      const p: V3 = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      const [bi, bw] = top4(wingWeights(wm, p[0], p[2], thumb.dist(...p) < 0.004))
      idx.set(bi, i * 4)
      wt.set(bw, i * 4)
      bias.setY(i, WING_PLANE_BIAS)
    }
    left.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4))
    left.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4))
  }
  const wings: [THREE.BufferGeometry, THREE.BufferGeometry] = [left, mirrorWing(left)]
  // the hang's folded wings, on the drawn-in torso
  const cloak = buildCloak(squeezedTorso(fieldOf(torsoParts(v))), simplify)

  // the region grid: body and both wings at rest
  const wingParts = [wl, wingPart(wm, -1), thumbPart(wm, 1), thumbPart(wm, -1)]
  const pb = bounds(parts, 0.05)
  pb.min = [Math.min(pb.min[0], -0.46), Math.min(pb.min[1], -0.1), -0.95]
  pb.max = [Math.max(pb.max[0], 0.2), Math.max(pb.max[1], 0.16), 0.95]
  const dims: V3 = [0, 1, 2].map((i) => Math.ceil((pb.max[i]! - pb.min[i]!) / VOX) + 1) as V3
  const tiles = paint({ v, m: wm, ears }, [...parts, ...tragi], wingParts, plain, pb.min, dims)

  // on the full mesh, so they sit the same with or without simplification
  const avoid = [...fc.eyes.map((e) => ({ p: e.p, r: 0.075 * eyeScale })), { p: fc.lips, r: 0.07 }]
  const flaps = bodyFlaps(mesh, flapSettings, tiles, weightsAt, avoid)
  return {
    body,
    wings,
    tiles,
    eyes: fc.eyes,
    flaps,
    pivots: bonePivots(wm, ears.map((e) => e.root), fc.hinge),
    jawShut: fc.jawShut,
    lips: fc.lips,
    tongue: fc.tongue,
    canines: fc.canines,
    cloak,
  }
}

// ── pose ────────────────────────────────────────────────────────────────────
export interface BatPose {
  /** the whole bat: turned (pitch about z, + = nose up; roll about x; yaw about y) about `pivot`, then moved by `offset` */
  offset: V3
  pivot: V3
  pitch: number
  roll: number
  yaw: number
  /** head: pitch (+ up), yaw (+ toward the bat's left), roll */
  headPitch: number
  headYaw: number
  headRoll: number
  /** the head moved off its pivot (root space): the hang's head stands clear of the chest */
  headShift: V3
  /** the jaw's opening (rad) from shut, and the tongue drawn back into the mouth (0 at rest … 1: the attack's hiss) */
  jaw: number
  tongueBack: number
  /** ears: tipped back, spread out (clamped, see EAR_RANGE), and each one's own twitch back */
  earBack: number
  earOut: number
  twitch: [number, number]
  /** each wing (mirrored): raised (+ up), swept forward, twisted (+ leading edge up), the elbow folded and the forearm
   * turned about its own length (wrap: out of the wing's plane, round the body), the wrist folded, the hand's fan
   * closed (0 spread … 1 fingers together), and the hand's size (the hang's folded hand is drawn smaller, tucked) */
  elev: number
  sweep: number
  twist: number
  elbow: number
  wrap: number
  wrist: number
  fan: number
  hand: number
  /** the arm membrane by the body folded down against the flank (the hang) */
  flank: number
  /** legs: swung down at the hips, knees bent, spread out */
  hip: number
  knee: number
  spread: number
  /** 0 open … 1 shut */
  blink: number
}

const REST: BatPose = {
  offset: [0, 0, 0],
  pivot: [0, 0, 0],
  pitch: 0,
  roll: 0,
  yaw: 0,
  headPitch: 0,
  headYaw: 0,
  headRoll: 0,
  headShift: [0, 0, 0],
  jaw: 0,
  tongueBack: 0,
  earBack: 0,
  earOut: 0,
  twitch: [0, 0],
  elev: 0,
  sweep: 0,
  twist: 0,
  elbow: 0,
  wrap: 0,
  wrist: 0,
  fan: 0,
  hand: 1,
  flank: 0,
  hip: 0,
  knee: 0,
  spread: 0,
  blink: 0,
}

/** the frozen pose: flying, mid-downstroke, the wings and hands fully spread, the head a touch up */
export const FROZEN: BatPose = { ...REST, pitch: 0.05, headPitch: 0.04, elev: 0.22, twist: -0.04, earBack: 0.12, hip: 0.05, knee: 0.1 }

/** How much of each motion (1 = as designed) and the clip's rate. */
export interface BatAmount {
  flap: number
  head: number
  ears: number
  legs: number
  bob: number
  rate: number
}
export const BAT_AMOUNT: BatAmount = { flap: 1, head: 1, ears: 1, legs: 1, bob: 1, rate: 1 }

/** one wingbeat (s) */
export const FLAP_T = 0.45
/** the ears never swing further than this (rad: back, out), so they stay clear of the eyes */
const EAR_RANGE = { back: [-0.15, 0.55], out: [-0.15, 0.4] }
const clamp = (v: number, [a, b]: number[]) => Math.max(a!, Math.min(b!, v))

/** the wingbeat: elevation, the fold on the upstroke; `amp` scales it */
function wingbeat(tt: number, period: number, amp: number) {
  const w = (2 * Math.PI * tt) / period
  // a quicker downstroke
  const wd = w + 0.35 * Math.sin(w)
  const c = Math.cos(wd)
  // the upstroke (elevation rising): the wrist and fan fold
  const up = Math.max(0, -Math.sin(wd)) ** 1.2
  return {
    wd,
    c,
    elev: 0.22 + 0.78 * c * amp,
    wrist: 0.75 * up * amp,
    fan: 0.45 * up * amp,
    elbow: 0.3 * up * amp,
    twist: -0.14 * Math.sin(wd) * amp,
    sweep: 0.08 * Math.sin(wd) * amp,
  }
}

/** Flying on the spot: a ≈0.45 s wingbeat, the hand spread on the downstroke and half folded at the wrist on the
 * upstroke, the body bobbing against the wings, ears tipped back, legs trailing. */
export function flyPose(t: number, a: BatAmount = BAT_AMOUNT): BatPose {
  const tt = t * a.rate
  const b = wingbeat(tt, FLAP_T, a.flap)
  return {
    ...REST,
    offset: [0, -0.028 * b.c * a.bob, 0],
    pitch: 0.06 + 0.03 * Math.sin(b.wd - 0.6) * a.bob,
    headPitch: (-0.02 + 0.035 * Math.sin(b.wd - 1.4)) * a.head,
    headYaw: 0.08 * Math.sin((2 * Math.PI * tt) / 3.1) * a.head,
    earBack: (0.26 + 0.07 * Math.sin(b.wd - 1.2)) * a.ears,
    elev: b.elev,
    sweep: b.sweep,
    twist: b.twist,
    elbow: b.elbow,
    wrist: b.wrist,
    fan: b.fan,
    hip: (0.06 + 0.05 * Math.sin(b.wd + 0.8)) * a.legs,
    knee: (0.12 + 0.05 * Math.sin(b.wd + 0.3)) * a.legs,
  }
}

/** Gliding: wings held out still, a slow banking swoop with a gentle dip and rise. */
export function glidePose(t: number, a: BatAmount = BAT_AMOUNT): BatPose {
  const tt = t * a.rate
  const ph = (2 * Math.PI * tt) / 4.6
  return {
    ...REST,
    offset: [0, -0.06 * Math.sin(2 * ph) * a.bob, 0],
    roll: 0.32 * Math.sin(ph) * a.bob,
    yaw: 0.15 * Math.sin(ph) * a.bob,
    pitch: 0.04 + 0.1 * Math.cos(2 * ph) * a.bob,
    headYaw: 0.25 * Math.sin(ph - 0.6) * a.head,
    headRoll: -0.12 * Math.sin(ph) * a.head,
    earBack: 0.38 * a.ears,
    elev: 0.1 + 0.03 * Math.sin(3 * ph) * a.flap,
    twist: -0.04 + 0.03 * Math.sin(2 * ph) * a.flap,
    wrist: 0.05 * a.flap,
    hip: 0.04 * a.legs,
    knee: 0.08 * a.legs,
  }
}

/** the hanging legs: the thighs swung up toward the back and the knees bent hard, so the feet grip just past the rump
 * (r1's hung straight down from the branch, as long as the body, with the membrane strung along them) */
const HANG_LEGS = { hip: -1.0, knee: 2.2, spread: -0.2 }
/** where the hanging bat's feet grip the branch (model space, before the stage's hover offset) */
export const HANG_GRIP: V3 = [0, 0.27, 0]
/** the middle toe's tip (left), the grip at rest */
const TOE: V3 = [-0.334, 0.003, 0.095]

/** the feet's grip, midway between the two feet, with the legs posed (the hang's pivot): the hip's and the knee's
 * turns as applyPose sets them */
function feetAt(hip: number, knee: number, spread: number): V3 {
  const kq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, knee))
  const hq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, spread, hip))
  const toe = new THREE.Vector3(...sub(TOE, KNEE)).applyQuaternion(kq).add(new THREE.Vector3(...sub(KNEE, HIP))).applyQuaternion(hq).add(new THREE.Vector3(...HIP))
  return [toe.x, toe.y, 0]
}

/** the hanging head (r3): bent back so the face looks straight out from the belly side (r2's -1.3 looked a little
 * down, the camera saw the mouth side), moved off the chest (turned about the neck's pivot it sank into it) */
const HANG_HEAD = { pitch: -1.45, shift: [0.07, -0.02, 0] as V3 }

/** Hanging (the idle): upside down by the feet from a branch, a slow sway, the head turning to look about, an ear
 * twitch now and then, a blink. The wings keep their rest pose here: the stage swaps in the cloak (the folded wings)
 * and draws the body in. */
export function hangPose(t: number, a: BatAmount = BAT_AMOUNT): BatPose {
  const tt = t * a.rate
  const sway = Math.sin((2 * Math.PI * tt) / 3.4)
  // looking about: hold, turn one way, hold, the other way, back (a 7 s loop)
  const lp = (tt % 7) / 7
  const look = smooth(0.1, 0.22, lp) * (1 - smooth(0.42, 0.54, lp)) - smooth(0.58, 0.7, lp) * (1 - smooth(0.86, 0.98, lp))
  const tw = (tt % 2.9) / 2.9
  const twitch = Math.exp(-(((tw - 0.3) / 0.03) ** 2)) - 0.4 * Math.exp(-(((tw - 0.38) / 0.04) ** 2))
  const bl = (tt % 3.7) / 3.7
  const blink = Math.exp(-(((bl - 0.62) / 0.018) ** 2))
  const hip = HANG_LEGS.hip * a.legs
  const knee = HANG_LEGS.knee * a.legs
  const spread = HANG_LEGS.spread * a.legs
  const feet = feetAt(hip, knee, spread)
  return {
    ...REST,
    offset: sub(HANG_GRIP, feet),
    pivot: feet,
    pitch: -Math.PI / 2 + 0.07 * sway * a.bob,
    roll: 0.05 * Math.sin((2 * Math.PI * tt) / 5.1) * a.bob,
    // (r2: the head bent back to face forward, so the face looks at you; r1's looked at the ground)
    headPitch: HANG_HEAD.pitch * a.head,
    headShift: mul(HANG_HEAD.shift, a.head),
    headYaw: 0.5 * look * a.head,
    earBack: 0.05 * a.ears,
    earOut: 0.05 * a.ears,
    twitch: [0.35 * twitch * a.ears, 0.35 * Math.exp(-(((tw - 0.8) / 0.03) ** 2)) * a.ears],
    hip,
    knee,
    spread,
    blink,
  }
}

/** the eat clip's length (s), the bites' starts, how wide a bite and a chew open the jaw */
export const EAT_T = 4.6
const BITES = [0.95, 1.55, 2.15]
const JAW_OPEN = { bite: 0.42, chew: 0.1 }
/** a bite: the jaw opens over `open`, snaps shut by `shut` (s from its start) */
const BITE = { open: 0.22, shut: 0.34 }
/** the moment the fruit's placed for: the first bite wide open (the front of the mouth on the fruit) */
export const EAT_TOUCH = BITES[0]! + BITE.open
/** how far the bat drifts forward to the fruit */
const EAT_REACH = 0.05

/** Eating a hanging pitaya on the wing: hovering, it tips its head forward so the front of the mouth meets the
 * fruit, three bites (the jaw wide open, snapped shut, a little push in), a few chews head up, then back off. */
export function eatPose(t: number, a: BatAmount = BAT_AMOUNT): BatPose {
  const tt = (t * a.rate) % EAT_T
  const b = wingbeat(t * a.rate, 0.42, 0.72 * a.flap)
  const reach = smooth(0.0, 0.75, tt) * (1 - smooth(3.7, 4.4, tt))
  let bite = 0
  for (const s of BITES) {
    const u = tt - s
    if (u < 0 || u > BITE.shut) continue
    bite = Math.max(bite, u < BITE.open ? smooth(0, BITE.open, u) : 1 - smooth(BITE.open, BITE.shut, u))
  }
  const chewing = smooth(2.55, 2.7, tt) * (1 - smooth(3.45, 3.6, tt))
  const chew = chewing * (0.5 - 0.5 * Math.cos(2 * Math.PI * 3.2 * (tt - 2.55)))
  const up = chewing * 0.16
  return {
    ...REST,
    offset: [EAT_REACH * reach + 0.012 * bite, -0.025 * b.c * a.bob, 0],
    pitch: 0.06 - 0.1 * reach,
    headPitch: (-0.36 * reach + up) * a.head,
    headYaw: 0,
    jaw: (JAW_OPEN.bite * bite + JAW_OPEN.chew * chew) * a.head,
    earBack: (0.18 + 0.05 * Math.sin(b.wd - 1.2)) * a.ears,
    elev: b.elev,
    sweep: b.sweep,
    twist: b.twist,
    elbow: b.elbow,
    wrist: b.wrist,
    fan: b.fan,
    hip: 0.1 * a.legs,
    knee: 0.12 * a.legs,
  }
}

/** the attack's length (s); its beats (s): the threat (rear back, hiss), the lunge, the bite snapping shut, back */
export const ATTACK_T = 3.2
const ATK = { rear: [0.1, 0.55], hiss: [0.35, 0.6], lunge: [0.95, 1.18], snap: [1.2, 1.28], back: [1.5, 2.2], calm: [2.2, 2.5] }
/** the hiss's gape and the lunge's (rad), how far it rears back and lunges (x) */
const ATTACK_JAW = { hiss: 0.46, lunge: 0.52 }
const ATTACK_REACH = { rear: -0.07, lunge: 0.2 }
/** the moment ?view=attack freezes at: the lunge, jaws wide */
export const ATTACK_KEY = 1.12

/** Attacking on the wing: rears back with fast shallow wingbeats, wings flared high, ears pinned, a wide hissing gape
 * with the canines bared; then a lunge forward and down on one big downstroke, the jaws snap shut on the bite with a
 * short shake, and it pulls back to hover, the hiss fading. */
export function attackPose(t: number, a: BatAmount = BAT_AMOUNT): BatPose {
  const tt = (t * a.rate) % ATTACK_T
  const on = (k: number[], x: number) => smooth(k[0]!, k[1]!, x)
  const threat = on(ATK.rear, tt) * (1 - on(ATK.back, tt))
  const hiss = on(ATK.hiss, tt) * (1 - on(ATK.lunge, tt))
  const lunge = on(ATK.lunge, tt) * (1 - on(ATK.back, tt))
  const snap = on(ATK.snap, tt)
  // the jaw: wide in the hiss, wider through the lunge, snapped shut, a smaller hiss as it backs off, shut by the calm
  const regape = on([1.55, 1.75], tt) * (1 - on(ATK.calm, tt))
  const gape = (ATTACK_JAW.hiss * hiss + ATTACK_JAW.lunge * on(ATK.lunge, tt) * (1 - snap)) * (1 - regape) + 0.22 * regape
  // a short shake of the head after the bite, and a tremble in the hiss
  const shake = Math.exp(-(((tt - 1.34) / 0.1) ** 2)) * Math.sin(2 * Math.PI * 7 * tt)
  const tremble = hiss * 0.02 * Math.sin(2 * Math.PI * 11 * tt)
  // quick shallow beats in the threat, wings held high; the lunge is one long downstroke, the hand fully spread
  const b = wingbeat(t * a.rate, FLAP_T * (1 - 0.3 * threat), (1 - 0.45 * threat) * a.flap)
  // the wings swept down through the lunge and held there through the bite, then back into the beat
  const down = on(ATK.lunge, tt) * (1 - on([1.3, 1.55], tt))
  const flare = threat * (1 - lunge)
  const w = 1 - down
  return {
    ...REST,
    offset: [
      (ATTACK_REACH.rear * threat * (1 - lunge) + ATTACK_REACH.lunge * lunge) * a.bob,
      (-0.025 * b.c * w + 0.05 * flare - 0.06 * lunge) * a.bob,
      0,
    ],
    pitch: 0.06 + (0.2 * flare - 0.22 * lunge) * a.bob,
    headPitch: (-0.2 * flare - 0.12 * lunge + tremble) * a.head,
    headYaw: 0.14 * shake * a.head,
    headRoll: 0.1 * shake * a.head,
    jaw: gape * a.head,
    // the tongue kept in: lolling out past the lip it read as a playful blep, not a hiss
    tongueBack: 1,
    earBack: (0.18 + 0.37 * threat) * a.ears,
    earOut: 0.12 * threat * a.ears,
    elev: (b.elev + 0.35 * flare) * w - 0.5 * down * a.flap,
    sweep: b.sweep * w + 0.25 * down * a.flap,
    twist: b.twist * w - 0.1 * down * a.flap,
    elbow: b.elbow * w,
    wrist: b.wrist * w,
    fan: b.fan * w,
    hip: (0.06 + 0.25 * lunge) * a.legs,
    knee: (0.12 + 0.2 * threat) * a.legs,
    spread: 0.15 * lunge * a.legs,
    // eyes narrowed in the threat
    blink: 0.32 * threat * (1 - lunge * 0.5),
  }
}

const _q = new THREE.Quaternion()
const _q2 = new THREE.Quaternion()
const _e = new THREE.Euler()
const _v = new THREE.Vector3()
const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)
const Z = new THREE.Vector3(0, 0, 1)

/** Pose the bones (BONES order, each at its pivot relative to its parent, see the stage). */
export function applyPose(bones: THREE.Bone[], pivots: V3[], pose: BatPose, jawShut: number) {
  const root = bones[0]!
  root.quaternion.setFromEuler(_e.set(pose.roll, pose.yaw, pose.pitch, 'YZX'))
  _v.set(...pose.pivot).applyQuaternion(root.quaternion)
  root.position.set(pose.offset[0] + pose.pivot[0] - _v.x, pose.offset[1] + pose.pivot[1] - _v.y, pose.offset[2] + pose.pivot[2] - _v.z)
  bones[HEAD_BONE]!.quaternion.setFromEuler(_e.set(pose.headRoll, -pose.headYaw, pose.headPitch, 'YZX'))
  const hp = pivots[HEAD_BONE]!
  bones[HEAD_BONE]!.position.set(hp[0] + pose.headShift[0], hp[1] + pose.headShift[1], hp[2] + pose.headShift[2])
  bones[JAW_BONE]!.rotation.set(0, 0, jawShut - pose.jaw)
  EAR_BONES.forEach((b, i) => {
    const side = i === 0 ? 1 : -1
    const back = clamp(pose.earBack + pose.twitch[i]!, EAR_RANGE.back)
    const out = clamp(pose.earOut, EAR_RANGE.out)
    bones[b]!.rotation.set(out * side, 0, back)
  })
  WING_BONES.forEach((ids, i) => {
    const side = i === 0 ? 1 : -1
    const [sh, el, wr, f4, f5] = ids.map((b) => bones[b]!)
    // sweep (about y), raise (about x), twist about the wing's long axis (z); mirrored: x and y turns flip
    sh!.quaternion.setFromAxisAngle(Y, pose.sweep * side).multiply(_q.setFromAxisAngle(X, -pose.elev * side)).multiply(_q2.setFromAxisAngle(Z, pose.twist))
    el!.quaternion.setFromAxisAngle(Y, -pose.elbow * side).multiply(_q.setFromAxisAngle(Z, pose.wrap))
    wr!.quaternion.setFromAxisAngle(Y, -pose.wrist * side)
    wr!.scale.setScalar(pose.hand)
    // the fan closes finger IV and V onto III
    f4!.quaternion.setFromAxisAngle(Y, (TH3 - TH4) * pose.fan * 0.92 * side)
    f5!.quaternion.setFromAxisAngle(Y, (TH3 - TH5) * pose.fan * 0.9 * side)
  })
  FLANK_BONES.forEach((b, i) => bones[b]!.quaternion.setFromAxisAngle(X, pose.flank * (i === 0 ? 1 : -1)))
  LEG_BONES.forEach(([hip, knee], i) => {
    const side = i === 0 ? 1 : -1
    bones[hip!]!.rotation.set(0, pose.spread * side, pose.hip)
    bones[knee!]!.rotation.set(0, 0, pose.knee)
  })
}
