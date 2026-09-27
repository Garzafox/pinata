// PROTOTYPE — throwaway look test (see ../gente.ts): the Luchadorcito, a kid who plays lucha libre in the garden. His
// mask is the character: a papier-mâché helmet-mask over the whole head, electric blue, gold flames sweeping back from
// the eye openings, white trim round the eyes and the mouth, a gold star on the forehead, white laces up the back, and a
// jagged gold crest on the crown. Through the carved openings: his own face, recessed, with big painted eyes that glance
// and blink (see ./paint.ts) and a painted grin. A short red satin cape with a big gold star (on a bone of its own, so it
// flies in the spin and the dive), a white tee with a mask print, blue shorts with a gold stripe, bare knees, tall laced
// red wrestling boots, gold wristbands. A child is the adult kit scaled on the stage (MOTION.size in ./pose.ts), so the
// mask is built ~1.35× the grown-ups' and hangs low over the neck, the hands and arms are a touch chunkier and the belly
// rounder. Node-safe: baked on the dev server (see ../../paper/bake.ts).
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import {
  type BoneDef,
  type Figure,
  BONES,
  BONE_INDEX,
  CHEST,
  HIPS,
  Kit,
  NO_INFO,
  SIDES,
  TORSO,
  add,
  both,
  cross,
  cut,
  forearmDir,
  grown,
  handParts,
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
  sub,
  unionOf,
} from '../../humano/body'
import { simplifyMesh } from '../../paper/simplify'

/**
 * Thinned harder than Kit's own pass (SIMPLIFY, error 0.003) where a surface is big and smooth: every pattern is
 * painted per pixel, and he's a small kid on the stage (MOTION.size ≈ 0.64), so the shape needs fewer triangles.
 */
export function lean(geo: THREE.BufferGeometry, error = 0.0045, normal = 2) {
  const out = simplifyMesh(geo, { error, weights: { normal } })
  geo.dispose()
  return out
}

// ── the measurements the paint reads too ─────────────────────────────────────────────────────────────────────────
/** the sleeves end part-way down the upper arm (a kid's tee) */
export const SLEEVE_UNTIL = -0.36
/** the shorts' hem and the boots' tops: bare knees between */
export const SHORTS_HEM = 0.515
export const BOOT_TOP = 0.365
/** the tee's hem */
export const TEE_HEM = 0.79
/** how far skin runs on inside a hem (body.ts's COVERED) */
const COVERED = 0.03

/** the helmet: a round cranium over a narrower jaw that comes down over the neck */
export const CRANIUM: { c: V3; r: V3 } = { c: [0.025, 1.548, 0], r: [0.205, 0.205, 0.196] }
export const JAW: { c: V3; r: V3 } = { c: [0.058, 1.415, 0], r: [0.162, 0.138, 0.152] }
/** how far his face sits behind the mask's surface, seen through the openings */
export const RECESS = 0.017

/** a carved opening: centred on the mask's surface, its axes (n out of the mask, up, across) and radii */
export interface Opening {
  c: V3
  n: V3
  up: V3
  across: V3
  /** depth, height, width */
  r: V3
}

export function maskParts(): Part[] {
  return [ellipsoid('cranium', CRANIUM.c, CRANIUM.r, 0), ellipsoid('jaw', JAW.c, JAW.r, 0.085)]
}
export const MASK_FIELD = fieldOf(maskParts())

/** an opening on the mask's front at height y, across z, tilted (outer corner up) by `tilt` */
export function opening(y: number, z: number, r: V3, tilt: number): Opening {
  const hit = hitSurface(MASK_FIELD, [0.7, y, z], [-1, 0, 0], 1)
  const n = hit.n
  const s = z >= 0 ? 1 : -1
  // across: outward along the surface, the outer end lifted
  let a = norm([0, tilt, s])
  a = norm(sub(a, [n[0] * (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]), n[1] * (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]), n[2] * (a[0] * n[0] + a[1] * n[1] + a[2] * n[2])]))
  let up = norm(cross(a, n))
  if (up[1] < 0) up = [-up[0], -up[1], -up[2]]
  return { c: hit.p, n, up, across: a, r }
}

/** the eye openings (right, left): big almond shapes, the outer corners lifted */
export const EYES: Opening[] = SIDES.map((s) => opening(1.533, s * 0.079, [0.06, 0.037, 0.05], 0.3))
/** the mouth opening */
export const MOUTH: Opening = opening(1.384, 0, [0.055, 0.03, 0.064], 0)
/** the nose: a small bump on the mask between them */
export const NOSE: V3 = add(hitSurface(MASK_FIELD, [0.7, 1.462, 0], [-1, 0, 0], 1).p, [-0.006, 0, 0])

export const openingPart = (name: string, o: Opening, grow = 0): Part =>
  ellipsoid(name, o.c, [o.r[0] + grow, o.r[1] + grow, o.r[2] + grow], 0, [o.n, o.up, o.across])

/** the crest: five papier-mâché flames on a ridge along the crown, leaning back */
export function crestParts(): Part[] {
  const [cx, cy] = [CRANIUM.c[0], CRANIUM.c[1]]
  const R = CRANIUM.r[1] - 0.012
  const at = (th: number): V3 => [cx + R * Math.sin(th), cy + R * Math.cos(th), 0]
  const deg = Math.PI / 180
  const parts: Part[] = []
  // the ridge they grow from
  const ridge: V3[] = [20, 0, -20, -40, -58].map((a) => at(a * deg))
  parts.push(squashed(tube('ridge', ridge, [0.02, 0.026, 0.026, 0.024, 0.018], 0), at(-20 * deg), [0, 0, 1], 0.8))
  const flames: [number, number][] = [
    [22, 0.07],
    [4, 0.105],
    [-15, 0.125],
    [-34, 0.11],
    [-52, 0.08],
  ]
  flames.forEach(([a, L], i) => {
    const th = a * deg
    const base = at(th)
    const out: V3 = [Math.sin(th), Math.cos(th), 0]
    const back: V3 = [-Math.cos(th), Math.sin(th), 0]
    // the tips splay a little to each side in turn, so from the front it reads as a tuft of flames, not a horn
    const splay: V3 = [0, 0, (i % 2 ? 1 : -1) * (i === 2 ? 0 : 1) * L * 0.32]
    const pts: V3[] = [base, add(add(add(base, out, L * 0.5), back, L * 0.08), splay, 0.4), add(add(add(base, out, L * 0.86), back, L * 0.42), splay)]
    parts.push(squashed(tube('flame', pts, [0.032, 0.022, 0.005], 0.022), base, [0, 0, 1], 0.72))
  })
  return parts
}

// ── the cape, on a bone of its own off the chest ──────────────────────────────────────────────────────────────────
export const CAPE_PIVOT: V3 = [-0.08, 1.2, 0]
const CAPE_BONE: BoneDef = { name: 'cape', parent: 'chest', pivot: CAPE_PIVOT }
/** the cape's hem at the middle of the back (the corners ride higher) */
export const CAPE_HEM = 0.87
export const capeHem = (z: number) => CAPE_HEM + 0.035 * (z / 0.16) ** 2
/** how far the cape stands off the tee: close at the shoulders, flaring toward the hem */
export const capeOff = (y: number) => 0.004 + 0.05 * Math.min(1, Math.max(0, (1.17 - y) / 0.3)) ** 1.4
export const capeHalfWidth = (y: number) => 0.112 + 0.05 * Math.min(1, Math.max(0, (1.24 - y) / 0.36))

/** the tee's belly: rounder and further forward than the adults' */
const BELLY_KID = (g = 0) => ellipsoid('belly', [0.03, 0.895, 0], [0.138 + g, 0.136 + g, 0.166 + g], 0.07)

/** skin under a hem isn't meshed: keep the part below y (or above, with dir −1) */
const below = (p: Part, y: number) => cut(p, [0, y, 0], [0, 1, 0])
const above = (p: Part, y: number) => cut(p, [0, y, 0], [0, -1, 0])

export function buildLuchador(): Figure<string> {
  const K = new Kit([CAPE_BONE])

  // ── skin only where it shows: the arms below the sleeves (chubby, with chunky hands), the knees, the neck ──
  for (const s of SIDES) {
    const j = joints(s)
    const { at, dir } = sleeveEnd(s, SLEEVE_UNTIL)
    const arm = [tube('upperarm', [j.shoulder, j.elbow], [0.049, 0.041], 0), tube('forearm', [j.elbow, j.wrist], [0.041, 0.031], 0.02), ...handParts(s, 0.0045)]
    K.add('skin', meshOf(arm.map((p) => cut(p, add(at, dir, -COVERED), [-dir[0], -dir[1], -dir[2]])), { h: 0.0055 }), side(s, 'upperarm', 'forearm', 'hand', 'fingers', 'thumb'))
    const leg = [tube('thigh', [j.hip, j.knee], [0.078, 0.057], 0), tube('shin', [j.knee, j.calf, j.ankle], [0.054, 0.056, 0.04], 0.02)]
    K.add('skin', lean(meshOf(leg.map((p) => above(below(p, SHORTS_HEM + COVERED), BOOT_TOP - COVERED)), { h: 0.006 }), 0.005), side(s, 'thigh', 'shin'))
  }
  K.neck()

  // ── tall laced wrestling boots: a padded shaft to below the knee, a round toe, a thick sole ──
  for (const s of SIDES) {
    const j = joints(s)
    const z = s * 0.1
    const boot: Part[] = [
      ellipsoid('heel', [-0.03, 0.04, z], [0.056, 0.046, 0.054], 0),
      ellipsoid('sole', [0.05, 0.034, z + s * 0.002], [0.108, 0.036, 0.062], 0.04),
      ellipsoid('toe', [0.112, 0.038, z + s * 0.004], [0.066, 0.04, 0.062], 0.05),
      tube('instep', [j.ankle, [0.07, 0.062, z]], [0.05, 0.042], 0.04),
      tube('shaft', [[0, 0.07, z], j.calf, [0.0, BOOT_TOP, z]], [0.056, 0.064, 0.062], 0.04),
      ringY('cuff', [0.0, BOOT_TOP - 0.008, z], 0.062, 0.013, 0.012),
      // the sole: a thick rubber slab under it all
      rbox('outsole', [0.04, 0.014, z + s * 0.002], [0.13, 0.014, 0.066], 0.012, 0.012),
    ]
    K.cloth('boot', lean(meshOf(boot, { h: 0.0055, holes: [rbox('ground', [0, -0.5, 0], [1, 0.5, 1], 0, 0), ellipsoid('top', [0, BOOT_TOP + 0.1, z], [0.05, 0.1, 0.05], 0)], holeK: 0.004 }), 0.004), side(s, 'shin', 'foot'))
    // gold wristbands
    const { wrist } = j
    const d = forearmDir(s)
    K.cloth('band', meshOf([tube('band', [add(wrist, d, -0.05), add(wrist, d, -0.008)], [0.043, 0.041], 0)], { h: 0.004 }), side(s, 'forearm', 'hand'))
  }

  // ── blue shorts in one piece, legs loose to above the knee, hollow at the hems ──
  const shorts: Part[] = [HIPS(0.02)]
  const shortsHoles: Part[] = []
  for (const s of SIDES) {
    const j = joints(s)
    const hem = lerp3(j.hip, j.knee, (j.hip[1] - SHORTS_HEM + 0.01) / (j.hip[1] - j.knee[1]))
    shorts.push(cut(tube('leg', [add(j.hip, [0, 0.03, 0]), hem], [0.09, 0.083], 0.02), [0, SHORTS_HEM, 0], [0, -1, 0]))
    shortsHoles.push(tube('inleg', [add(hem, [0, -0.06, 0]), add(hem, [0, 0.08, 0])], [0.07, 0.068], 0))
  }
  K.cloth('shorts', lean(meshOf(shorts, { h: 0.0075, holes: shortsHoles, holeK: 0.004 }), 0.005), ['pelvis', 'spine', ...both('thigh')])

  // ── the tee: round belly, crew collar, hanging over the shorts' waist, open at the hem ──
  const G = 0.016
  const tee: Part[] = [CHEST(G), BELLY_KID(G), HIPS(G + 0.014), ...shoulders(G), ringY('collar', [0.014, 1.238, 0], 0.058, 0.014, 0.012, 0.95)]
  const teeHoles = [neckHole(1.27, 0.062), rbox('hem', [0, TEE_HEM - 0.3, 0], [0.5, 0.3, 0.5], 0, 0), ellipsoid('inside', [0.015, TEE_HEM - 0.02, 0], [0.118, 0.06, 0.152], 0)]
  K.cloth('tee', lean(meshOf(tee, { h: 0.0075, holes: teeHoles, holeK: 0.004 }), 0.005), TORSO)
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, SLEEVE_UNTIL)
    // a ribbed band at the hem, a little proud
    const rib = tube('rib', [add(at, dir, -0.022), add(at, dir, 0.0)], [0.068, 0.067], 0.006)
    K.cloth('sleeve', meshOf([sleeve(s, SLEEVE_UNTIL, [0.067, 0.064, 0.064]), rib], { h: 0.006 }), side(s, 'upperarm', 'forearm'))
  }

  // ── the cape: a shell standing off the tee's back (grown from the same union, shoulders included), flaring toward
  // its hem; tied round the neck with a knot in front ──
  const U = unionOf('teecloth', [CHEST(G), BELLY_KID(G), ...shoulders(G)])
  const cape: Part = {
    name: 'cape',
    k: 0,
    bc: [-0.08, 1.05, 0],
    br: 0.34,
    dist(x, y, z) {
      const shell = Math.abs(U.dist(x, y, z) - capeOff(y) - 0.008) - 0.0055
      // the back only: over the tops of the shoulders at the top, behind the arms below
      const front = x - (y > 1.16 ? 0.0 + (y - 1.16) * 0.5 : -0.03 + (y - 1.1) * 0.5)
      const region = Math.max(front, y - 1.275, capeHem(z) - y, Math.abs(z) - capeHalfWidth(y))
      return Math.max(shell, region)
    },
    info: NO_INFO,
  }
  const capeGeo = K.rigid('cape', lean(meshOf([cape], { h: 0.0045 }), 0.004), 'cape')
  // the cape's top rides the chest, its lower part the cape bone (which flies out in the spin and the dive)
  {
    const pos = capeGeo.attributes.position as THREE.BufferAttribute
    const idx = new Uint16Array(pos.count * 4)
    const w = new Float32Array(pos.count * 4)
    const chest = BONE_INDEX.get('chest')!
    for (let v = 0; v < pos.count; v++) {
      const y = pos.getY(v)
      const t = Math.min(1, Math.max(0, (1.2 - y) / 0.14))
      const k = t * t * (3 - 2 * t)
      idx[v * 4] = BONES.length
      idx[v * 4 + 1] = chest
      w[v * 4] = k
      w[v * 4 + 1] = 1 - k
    }
    capeGeo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4))
    capeGeo.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4))
  }
  // the tie: a cord round the base of the neck, low in front, and a knot with two short tails
  const tiePts: V3[] = []
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const c = Math.cos(a)
    tiePts.push([0.012 + 0.074 * c, 1.244 - 0.03 * Math.max(0, c) + 0.012 * Math.max(0, -c), 0.078 * Math.sin(a)])
  }
  const knotAt: V3 = [0.088, 1.212, 0]
  const tie: Part[] = [
    tube('tie', tiePts, tiePts.map(() => 0.0085), 0),
    ellipsoid('knot', knotAt, [0.016, 0.019, 0.022], 0.008),
    ...SIDES.map((s) => squashed(tube('tail', [add(knotAt, [0.004, -0.004, s * 0.008]), add(knotAt, [0.012, -0.04, s * 0.02]), add(knotAt, [0.014, -0.068, s * 0.03])], [0.011, 0.012, 0.012], 0.006), add(knotAt, [0.012, -0.04, s * 0.02]), [1, 0, 0], 0.45)),
  ]
  K.cloth('tie', lean(meshOf(tie, { h: 0.0045 }), 0.003), ['chest', 'neck'])

  // ── the mask: the helmet with the eyes and mouth carved through, a button nose; his face set behind ──
  const holes = [...EYES.map((o) => openingPart('eye', o)), openingPart('mouth', MOUTH)]
  const mask = [...maskParts(), ellipsoid('nose', NOSE, [0.024, 0.022, 0.028], 0.03)]
  K.rigid('mask', meshOf(mask, { h: 0.0048, holes, holeK: 0.006 }))
  // the face: the mask's own surface, recessed, only behind each opening
  const inner = grown(unionOf('inner', maskParts()), -RECESS)
  const face = [...EYES, MOUTH].map((o) => {
    const reach = openingPart('reach', o, 0.018)
    return { ...inner, name: 'face', bc: o.c, br: Math.max(...o.r) + 0.04, dist: (x: number, y: number, z: number) => Math.max(inner.dist(x, y, z), reach.dist(x, y, z)) } as Part
  })
  K.rigid('face', lean(meshOf(face, { h: 0.0036 }), 0.004))
  K.rigid('crest', lean(meshOf(crestParts(), { h: 0.004 }), 0.004))
  return K.done('luchador')
}
