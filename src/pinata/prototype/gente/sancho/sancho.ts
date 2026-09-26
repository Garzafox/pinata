// PROTOTYPE — throwaway look test (see ../gente.ts): Sancho Panza, the squire; in the garden, the cheerful helper who
// never says no to a snack. Short and round next to the Quijote (the stage scales the one adult kit, see ./pose.ts
// MOTION.size), and round in the build too: a big belly grown into his shirt and jerkin. The mask is the character: a
// round jolly face in painted papier-mâché, satin, with ruddy cheeks, a button nose, small twinkly eyes (eyeballs that
// glance and blink, see ./paint.ts), a big open smile under a sculpted black moustache, and a short bushy black beard
// round the jaw. A round straw hat with a battered, upturned brim and a spring onion tucked in its band (the topper). A
// loose cream shirt with rolled sleeves, a brown leather jerkin open over the belly, a wide red sash knotted at the hip
// with fringed tails, baggy olive breeches gathered below the knee, huaraches; a leather alforja on a strap across
// the chest, at the left hip; and a big bolillo, already bitten, in his right fist. Built on the humans' body kit
// (../../humano/body.ts, docs/pinata-humans.md). Node-safe: baked on the dev server (see ../../paper/bake.ts).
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
  add,
  both,
  cross,
  cut,
  fieldWith,
  grown,
  handFrame,
  hangingFringe,
  hex,
  joints,
  legSkin,
  meshOf,
  mergeGeos,
  neckHole,
  norm,
  rbox,
  rcyl,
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

// ── numbers the paint reads (./paint.ts) ─────────────────────────────────────────────────────────────────────────
export const HEAD_C: V3 = [0.035, 1.555, 0]
/**
 * The mask is built at an adult's size, then scaled up about MASK_PIVOT (under the jaw): an oversized head on a short
 * round body. The paint undoes the scale (./paint.ts), so every number here stays in the unscaled mask's frame.
 */
export const MASK_PIVOT: V3 = [0.03, 1.37, 0]
export const MASK_SCALE = 1.18
/** and set down a little onto the shoulders (a short neck) */
export const MASK_DROP = 0.02
/** a point of the unscaled mask where it ends up */
export const onMask = (p: V3): V3 => [MASK_PIVOT[0] + (p[0] - MASK_PIVOT[0]) * MASK_SCALE, MASK_PIVOT[1] - MASK_DROP + (p[1] - MASK_PIVOT[1]) * MASK_SCALE, MASK_PIVOT[2] + (p[2] - MASK_PIVOT[2]) * MASK_SCALE]
/**
 * Thinned harder than Kit does (~30k triangles a figure): the carved hair (rigid, so its weights don't need the fine
 * mesh; dark, its grooves painted per pixel) and the cloth riding the torso alone (jerkin, sash: gentle bends)
 */
const thin = (geo: THREE.BufferGeometry, error = 0.0042, normal = 1.2) => {
  const out = simplifyMesh(geo, { error, weights: { normal } })
  geo.dispose()
  return out
}
function big(geo: THREE.BufferGeometry) {
  geo.translate(-MASK_PIVOT[0], -MASK_PIVOT[1], -MASK_PIVOT[2])
  geo.scale(MASK_SCALE, MASK_SCALE, MASK_SCALE)
  geo.translate(MASK_PIVOT[0], MASK_PIVOT[1] - MASK_DROP, MASK_PIVOT[2])
  return geo
}
/** the smile: its upper edge y = U0 + U2·z², its lower edge y = L0 + L2·z² (they meet at the corners) */
export const GRIN = { U0: 1.43, U2: 1.3, L0: 1.374, L2: 7.4 }
/** the mouth's floor: x = F0 − F2·z² */
export const GRIN_FLOOR = { F0: 0.158, F2: 1.4 }
export const EYE_Y = 1.582
export const EYE_Z = 0.06
export const EYE_R = 0.024
/** the cheeks' centres (rosy) and the nose's bulb */
export const CHEEK: V3 = [0.16, 1.478, 0.09]
export const NOSE: V3 = [0.232, 1.516, 0]
/** the morsel of bread he chews, where it shows in the mouth (unscaled); its bone turns it up into the head by MORSEL_HIDE */
const MORSEL_SHOW: V3 = [0.174, 1.404, 0.016]
const MORSEL_PIVOT: V3 = [0.08, 1.4, 0]
export const MORSEL_HIDE = 0.9
const MORSEL_AT: V3 = (() => {
  const dx = MORSEL_SHOW[0] - MORSEL_PIVOT[0]
  const dy = MORSEL_SHOW[1] - MORSEL_PIVOT[1]
  const c = Math.cos(MORSEL_HIDE)
  const sn = Math.sin(MORSEL_HIDE)
  return [MORSEL_PIVOT[0] + dx * c - dy * sn, MORSEL_PIVOT[1] + dx * sn + dy * c, MORSEL_SHOW[2]]
})()
/** the head's own bones: the tongue (pivoting at its root) and the morsel */
export const MOUTH_BONES: BoneDef[] = [
  { name: 'tongue', parent: 'head', pivot: onMask([0.13, 1.384, 0]) },
  { name: 'morsel', parent: 'head', pivot: onMask(MORSEL_PIVOT) },
]
/** the hat: the brim's underside at HAT (the crown's axis) */
export const HAT: V3 = [0.035, 1.665, 0]
export const BRIM_R = 0.29
/** the sash: a band round the belly, |dot(p − c, n)| < w, lower in front, under the paunch */
export const SASH = { c: [0, 0.815, 0] as V3, n: norm([0.24, 1, 0]), w: 0.046 }
/** the jerkin: open in front, |z| < OPEN0 + OPEN1·(OPEN_Y − y), from x > OPEN_X */
export const VEST = { OPEN0: 0.03, OPEN1: 0.26, OPEN_Y: 1.22, OPEN_X: 0.03 }
/** the breeches' hem (gathered below the knee) */
export const HEM_Y = 0.35
/** the sleeves are rolled to here (0…1 of the forearm) */
export const SLEEVE_UNTIL = 0.26
/** the alforja's strap: a band over the right shoulder to the left hip */
export const SLING = { c: [0, 1.0, 0] as V3, n: norm([0, 0.58, -0.81]), w: 0.021 }
/** the alforja (the bag), at the left hip toward the back */
export const BAG = { c: [-0.035, 0.655, -0.228] as V3, half: [0.078, 0.066, 0.024] as V3 }

// ── the belly ────────────────────────────────────────────────────────────────────────────────────────────────────
/** the paunch: a big round belly forward of the kit's own, grown into every layer over it */
export const PAUNCH = (g = 0) => ellipsoid('paunch', [0.058, 0.88, 0], [0.165 + g, 0.175 + g, 0.185 + g], 0.08)
/** the shirt's cloth thickness */
const GS = 0.016
/** the torso under the jerkin and everything lying on it (shoulders included) */
const torsoParts = (g: number): Part[] => [CHEST(g + 0.008), BELLY(g + 0.02), PAUNCH(g), ...shoulders(g)]

// ── the bolillo in the right fist ───────────────────────────────────────────────────────────────────────────────
const HR = handFrame(1)
/** where the fist closes round it */
export const BREAD_GRIP: V3 = add(add(HR.c, HR.e1, 0.045), HR.e3, 0.056)
/** the way it runs (forward out of the fist, level, angled out from the body) */
export const BREAD_AXIS: V3 = norm(add(add(HR.e2, HR.e1, 0.3), HR.e3, -0.4))
/** its crust's top (the split), away from the body */
export const BREAD_UP: V3 = norm(sub([-HR.e3[0], -HR.e3[1], -HR.e3[2]], BREAD_AXIS.map((v) => v * -(HR.e3[0] * BREAD_AXIS[0] + HR.e3[1] * BREAD_AXIS[1] + HR.e3[2] * BREAD_AXIS[2])) as V3))
export const BREAD_HALF = 0.125
/** the middle of the loaf: gripped a third of the way from its back end */
export const BREAD_C: V3 = add(BREAD_GRIP, BREAD_AXIS, 0.04)
/** the bitten front end (where it goes to the mouth), and the bite's scallops */
export const BREAD_TIP: V3 = add(BREAD_C, BREAD_AXIS, BREAD_HALF - 0.012)
const breadSide = norm(cross(BREAD_AXIS, BREAD_UP))
export const BITES: V3[] = [
  add(add(BREAD_C, BREAD_AXIS, BREAD_HALF + 0.004), BREAD_UP, 0.022),
  add(add(add(BREAD_C, BREAD_AXIS, BREAD_HALF - 0.004), BREAD_UP, 0.012), breadSide, 0.026),
  add(add(add(BREAD_C, BREAD_AXIS, BREAD_HALF - 0.002), BREAD_UP, 0.008), breadSide, -0.024),
]
export const BITE_R = 0.03

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** a custom part from a distance function (a hole, a region) */
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number): Part {
  return { name, k: 0, bc, br, dist, info: NO_INFO }
}
/** `part` where it's also inside `region`, the edge rounded over k */
function softWithin(part: Part, reg: Part, k: number): Part {
  return { ...part, dist: (x, y, z) => smax(part.dist(x, y, z), reg.dist(x, y, z), k) }
}
const band = (b: { c: V3; n: V3; w: number }, off = 0) =>
  region('band', b.c, 0.7, (x, y, z) => Math.abs((x - b.c[0]) * b.n[0] + (y - b.c[1]) * b.n[1] + (z - b.c[2]) * b.n[2] - off) - b.w)
/** signed height above the sash's middle */
const aboveSash = (x: number, y: number, z: number) => (x - SASH.c[0]) * SASH.n[0] + (y - SASH.c[1]) * SASH.n[1] + (z - SASH.c[2]) * SASH.n[2]

/** give `geo` the skin weights of the nearest vertex of the meshes under it */
function weightLike(geo: THREE.BufferGeometry, under: THREE.BufferGeometry[]) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  const si = geo.attributes.skinIndex as THREE.BufferAttribute
  const sw = geo.attributes.skinWeight as THREE.BufferAttribute
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v)
    const y = pos.getY(v)
    const z = pos.getZ(v)
    let best = Infinity
    let from: THREE.BufferGeometry | null = null
    let at = 0
    for (const g of under) {
      const p = g.attributes.position as THREE.BufferAttribute
      for (let u = 0; u < p.count; u++) {
        const d = (p.getX(u) - x) ** 2 + (p.getY(u) - y) ** 2 + (p.getZ(u) - z) ** 2
        if (d < best) {
          best = d
          from = g
          at = u
        }
      }
    }
    if (!from) continue
    const fi = from.attributes.skinIndex as THREE.BufferAttribute
    const fw = from.attributes.skinWeight as THREE.BufferAttribute
    for (let k = 0; k < 4; k++) {
      si.setComponent(v, k, fi.getComponent(at, k))
      sw.setComponent(v, k, fw.getComponent(at, k))
    }
  }
}

// ── the body and clothes ─────────────────────────────────────────────────────────────────────────────────────────
function clothes(K: Kit) {
  // skin only where it shows: below the rolled sleeves and the breeches' gathered hems
  K.bareArms(SLEEVE_UNTIL)
  K.bareLegs(HEM_Y)
  K.neck()

  // the shirt: loose over the big belly, a soft rolled collar; tucked into the breeches under the sash
  const shirt: Part[] = [...torsoParts(GS), ringY('collar', [0.016, 1.242, 0], 0.062, 0.016, 0.012, 0.95)]
  const shirtCut = region('tuck', [0, 0.8, 0], 0.7, (x, y, z) => -aboveSash(x, y, z) - 0.03)
  const shirtGeo = K.cloth('shirt', meshOf([within(unionOf('shirtU', shirt), shirtCut)], { h: 0.0095, holes: [neckHole(1.27, 0.066)] }), TORSO)
  // sleeves on their own, loose, rolled up below the elbow into a thick cuff
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, SLEEVE_UNTIL)
    const roll = tube('roll', [add(at, dir, -0.036), add(at, dir, 0.006)], [0.066, 0.064], 0.01)
    K.cloth('sleeve', meshOf([sleeve(s, SLEEVE_UNTIL, [0.06, 0.064, 0.058]), roll], { h: 0.006 }), side(s, 'upperarm', 'forearm'))
  }

  // the jerkin: brown leather grown from the shirt's own union (shoulders included), open in front over the belly,
  // its hem tucked under the sash
  const vestU = unionOf('vestU', torsoParts(GS + 0.014))
  const { OPEN0, OPEN1, OPEN_Y, OPEN_X } = VEST
  // (and cut round the armholes, just outside the shoulder joints, so the sleeves come out of a clean edge)
  const vestRegion = region('vest', [0, 1.0, 0], 0.7, (x, y, z) =>
    Math.max(-aboveSash(x, y, z) + 0.004, Math.min(OPEN0 + OPEN1 * Math.max(0, OPEN_Y - y) - Math.abs(z), x - OPEN_X), (Math.abs(z) - 0.2) * 0.97 + (y - 1.2) * 0.24),
  )
  const vest = softWithin(vestU, vestRegion, 0.008)
  const vestGeo = K.cloth('vest', thin(meshOf([vest], { h: 0.0095, holes: [neckHole(1.27, 0.078)] }), 0.004, 1.8), TORSO)

  // baggy breeches in one piece: the hips and the belly's underside, each leg full and gathered below the knee; the
  // legs parted below the crotch (a small blend, squashed across so they don't touch)
  const breeches: Part[] = [HIPS(0.032), within(PAUNCH(GS + 0.01), region('under', [0, 0.8, 0], 0.7, (x, y, z) => aboveSash(x, y, z) - 0.02))]
  for (const s of SIDES) {
    const j = joints(s)
    const legC: V3 = [0, 0.56, s * 0.093]
    breeches.push(squashed(cut(tube('leg', [j.hip, j.knee, [0.004, HEM_Y - 0.01, s * 0.1]], [0.098, 0.09, 0.074], 0.02), [0, HEM_Y, 0], [0, -1, 0]), legC, [0, 0, 1], 0.84))
    breeches.push(ringY('cuff', [0.004, HEM_Y + 0.014, s * 0.1], 0.063, 0.015, 0.014))
  }
  K.cloth('pants', meshOf(breeches, { h: 0.0095 }), ['pelvis', 'spine', ...both('thigh', 'shin')])

  // the sash: wide, red, standing clear of the jerkin and the breeches, under the paunch in front
  const under = unionOf('under', [...torsoParts(GS + 0.014), HIPS(0.032)])
  const sashBand = within(grown(under, 0.02), band(SASH))
  const sashField = fieldWith([sashBand])
  // knotted at the front of the left hip, two tails hanging (clear of the hand)
  const kd = norm([0.78, 0, -0.62])
  const kY = SASH.c[1] - SASH.n[0] * kd[0] * 0.2
  const k0 = hitSurface(sashField, [kd[0] * 0.6, kY, kd[2] * 0.6], [-kd[0], 0, -kd[2]])
  const knotC = add(k0.p, k0.n, 0.014)
  const across = norm([kd[2], 0, -kd[0]])
  const sash: Part[] = [sashBand, ellipsoid('knot', knotC, [0.034, 0.04, 0.03], 0.016, [across, [0, 1, 0], kd])]
  const down = (p: V3, dy: number, out: number, sideways: number): V3 => add(add(add(p, [0, -dy, 0]), kd, out), across, sideways)
  const tails: [V3, V3, V3][] = [
    [add(knotC, across, 0.012), down(knotC, 0.1, 0.02, 0.028), down(knotC, 0.2, 0.032, 0.04)],
    [add(knotC, across, -0.012), down(knotC, 0.09, 0.018, -0.022), down(knotC, 0.165, 0.028, -0.032)],
  ]
  for (const [i, t] of tails.entries()) sash.push(squashed(tube(`tail${i}`, t, [0.028, 0.034, 0.038], 0.014), t[1], kd, 0.34))
  const sashGeo = K.cloth('sash', thin(meshOf(sash, { h: 0.0105 }), 0.004, 1.8), [...TORSO])
  // a woollen fringe at the tails' ends, red and gold
  const FR = ['#c8242c', '#f0b52a', '#c8242c', '#1d1a18'].map(hex)
  let fi = 0
  K.fringe(
    'sashEnds',
    'pelvis',
    { width: 0.008, length: 0.055, curl: 0.05, silhouette: null },
    hangingFringe(sashGeo, 20000, (p) => (tails.some((t) => Math.hypot(p[0] - t[2][0], p[2] - t[2][2]) < 0.06 && p[1] < t[2][1] + 0.03 && p[1] > t[2][1] - 0.02) ? FR[fi++ % FR.length]! : null), 0.05, 17),
  )

  // the alforja's strap: over the right shoulder, across the chest and the belly to the left hip; lying on whatever is
  // on top there (the jerkin, the shirt where it's open, the sash)
  const top = unionOf('top', [...torsoParts(GS + 0.014), sashBand, HIPS(0.032)])
  const strap = within(grown(top, 0.009), band(SLING))
  // weighted like the cloth right under it, vertex by vertex, so it moves as one with the jerkin, shirt and sash
  // (weighted from the body on its own, it bent differently over the belly when he walked)
  weightLike(K.cloth('sling', meshOf([strap], { h: 0.0105 }), [...TORSO]), [vestGeo, shirtGeo, sashGeo])
  // the bag: a stitched leather pouch with a flap and a buckle, hanging at the left hip toward the back
  const bag = rbox('bag', BAG.c, BAG.half, 0.02, 0)
  const flap = within(grown(bag, 0.005), region('flap', BAG.c, 0.2, (x, y, z) => Math.max(BAG.c[1] - 0.02 - y + 0.03 * Math.abs(x - BAG.c[0]) / BAG.half[0], z - BAG.c[2] + 0.004)))
  const buckle = rbox('buckle', [BAG.c[0], BAG.c[1] - 0.012, BAG.c[2] - BAG.half[2] - 0.006], [0.013, 0.014, 0.004], 0.003, 0)
  // the strap's ends run down into the bag's top corners
  const ends = [-1, 1].map((k) => tube('end', [[BAG.c[0] + k * 0.055, BAG.c[1] + BAG.half[1] - 0.01, BAG.c[2]], [BAG.c[0] + k * 0.03, BAG.c[1] + BAG.half[1] + 0.06, BAG.c[2] + 0.018]], [0.011, 0.011], 0.01))
  K.rigid('bag', meshOf([bag, flap, ...ends.map((e) => squashed(e, BAG.c, [0, 0, 1], 0.4))], { h: 0.006 }), 'pelvis')
  K.rigid('buckle', meshOf([buckle], { h: 0.003 }), 'pelvis')

  // huaraches: a leather sole following the foot's outline, woven straps lying on the foot
  for (const s of SIDES) {
    const z = s * 0.1
    const foot = unionOf('foot', legSkin(s))
    const strapOn = (name: string, c: V3, half: V3) => within(grown(foot, 0.004), rbox(name, c, half, 0.002, 0))
    const sole = within(grown(foot, 0.013), rbox('slab', [0.04, 0.003, z], [0.3, 0.011, 0.2], 0.004, 0))
    K.cloth('sole', meshOf([sole], { h: 0.005 }), side(s, 'foot', 'toes'))
    const straps: Part[] = [
      strapOn('toeStrap', [0.1, 0.05, z], [0.008, 0.045, 0.08]),
      strapOn('instep', [0.035, 0.055, z], [0.009, 0.05, 0.08]),
      strapOn('ankleStrap', [-0.01, 0.08, z], [0.08, 0.007, 0.08]),
    ]
    K.cloth('strap', meshOf(straps, { h: 0.0085 }), side(s, 'foot', 'toes'))
  }
}

// ── the mask ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** the beard reaches round to here, either side of the front (just in front of the ears) */
const BEARD_TH = (82 * Math.PI) / 180
const grinU = (z: number) => GRIN.U0 + GRIN.U2 * z * z
const grinL = (z: number) => GRIN.L0 + GRIN.L2 * z * z

/** a three.js primitive laid in place: axis y of the primitive → dir, centred at c */
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}

function mask(K: Kit) {
  const core: Part[] = [
    ellipsoid('head', HEAD_C, [0.165, 0.185, 0.165], 0),
    // the top squared off where the hat sits, so the crown meets the head all round
    rcyl('crown', [HEAD_C[0], HAT[1] - 0.015, 0], 0.148, 0.035, 0.025, 0.04),
    // a full round jaw, and the muzzle round the mouth
    ellipsoid('jaw', [0.06, 1.425, 0], [0.14, 0.088, 0.146], 0.05),
    ellipsoid('muzzle', [0.13, 1.44, 0], [0.084, 0.064, 0.11], 0.04),
    // round apple cheeks
    ...SIDES.map((s) => ellipsoid('cheek', [CHEEK[0] - 0.012, CHEEK[1], s * CHEEK[2]], [0.058, 0.052, 0.056], 0.035)),
    ellipsoid('chin', [0.13, 1.37, 0], [0.066, 0.046, 0.085], 0.04),
  ]
  const plain = fieldOf(core)
  // a button nose: a short bridge and a round bulb
  core.push(tube('bridge', [[0.192, 1.595, 0], [0.214, 1.535, 0]], [0.016, 0.024], 0.02))
  core.push(ellipsoid('bulb', NOSE, [0.033, 0.031, 0.036], 0.016))
  // thick cupped ears, low at the sides
  const ears: Part[] = []
  const cups: Part[] = []
  for (const s of SIDES) {
    const c: V3 = [-0.008, 1.522, s * 0.158]
    const ax: V3 = norm([0.25, 0, s])
    ears.push(squashed(ellipsoid('ear', c, [0.032, 0.05, 0.03], 0.02), c, ax, 0.62))
    cups.push(ellipsoid('cup', add(c, ax, 0.026), [0.02, 0.032, 0.016], 0, [[1, 0, 0], [0, 1, 0], ax]))
  }
  core.push(...ears)

  // the smile: a wide crescent carved in, corners up, its floor set back
  const mouth = region('mouth', [0.2, 1.42, 0], 0.18, (x, y, z) => Math.max((grinL(z) - y) * 0.8, (y - grinU(z)) * 0.8, GRIN_FLOOR.F0 - GRIN_FLOOR.F2 * z * z - x))
  // sockets for the eyes
  const eyes = SIDES.map((s) => hitSurface(plain, [0.6, EYE_Y, s * EYE_Z], [-1, 0, 0]))
  const sockets = eyes.map((e) => {
    const a2 = norm(sub([0, 1, 0], [e.n[0] * e.n[1], e.n[1] * e.n[1], e.n[2] * e.n[1]]))
    return ellipsoid('socket', e.p, [0.03, 0.024, 0.033], 0, [e.n, a2, cross(e.n, a2)])
  })
  K.rigid('mask', big(meshOf(core, { h: 0.0055, holes: [mouth, ...sockets, ...cups], holeK: 0.006 })))

  // small eyeballs set in the sockets (the paint glances, blinks and squints them)
  for (const e of eyes) K.rigid('eye', big(placed(new THREE.SphereGeometry(EYE_R, 18, 12), add(e.p, e.n, -0.018))))

  // a row of teeth under the upper lip, and a tongue low in the mouth
  const teeth: Part[] = []
  for (let i = 0; i < 6; i++) {
    const z = (i - 2.5) * 0.021
    const top = grinU(z) + 0.004
    const hgt = 0.019 - 0.006 * (Math.abs(i - 2.5) / 2.5) ** 2
    const x = GRIN_FLOOR.F0 + 0.024 - 1.6 * z * z
    teeth.push(rbox('tooth', [x, top - hgt / 2, z], [0.011, hgt / 2, 0.0096], 0.005, 0))
  }
  K.rigid('tooth', big(meshOf(teeth, { h: 0.0036 })))
  // the tongue, on a bone of its own: it works as he chews (the mask's mouth itself never moves)
  K.rigid('tongue', big(meshOf([ellipsoid('tongue', [GRIN_FLOOR.F0 + 0.006, GRIN.L0 + 0.01, 0], [0.03, 0.014, 0.046], 0)], { h: 0.003 })), 'tongue')
  // a bitten-off morsel of bread, on its own bone: at rest it's turned up inside the head, out of sight; chewing
  // swings it down into the mouth, on the tongue, where it rolls about
  K.rigid('morsel', big(meshOf([ellipsoid('morsel', MORSEL_AT, [0.02, 0.016, 0.022], 0), ellipsoid('crumb', add(MORSEL_AT, [0.006, 0.01, -0.012]), [0.011, 0.01, 0.012], 0.008)], { h: 0.0026 })), 'morsel')

  // the hair on him, sculpted solid in black: a moustache curling up at the ends, bushy brows, a short beard round
  // the jaw from ear to ear, fuller at the chin
  const hair: Part[] = []
  const onFace = (y: number, z: number, lift: number) => {
    const { p, n } = hitSurface(plain, [0.6, y, z], [-1, 0, 0])
    return { p: add(p, n, lift), n }
  }
  for (const s of SIDES) {
    // the moustache: from under the nose out over the smile's corner, the tip turned up
    const pts = ([[1.46, 0.004, 0.012], [1.452, 0.036, 0.014], [1.446, 0.07, 0.012], [1.458, 0.098, 0.008], [1.478, 0.11, 0.005]] as [number, number, number][]).map(([y, z, l]) => onFace(y, s * z, l))
    hair.push(squashed(tube('stache', pts.map((q) => q.p), [0.014, 0.021, 0.019, 0.013, 0.006], 0.012), pts[1]!.p, pts[1]!.n, 0.7))
    // the brows: short thick arches
    const bp = ([[1.63, 0.03, 0.005], [1.646, 0.054, 0.007], [1.645, 0.08, 0.006], [1.628, 0.103, 0.004]] as [number, number, number][]).map(([y, z, l]) => onFace(y, s * z, l))
    hair.push(squashed(tube('brow', bp.map((q) => q.p), [0.008, 0.012, 0.011, 0.006], 0.008), bp[1]!.p, bp[1]!.n, 0.62))
  }
  K.rigid('beard', big(thin(meshOf(hair, { h: 0.0042 }))))
  // the beard: a shell grown off the jaw, from sideburns in front of the ears down round the chin, full and rounded,
  // carved in lumpy curls
  const face = unionOf('face', core)
  const beardRegion = region('beard', [0.1, 1.42, 0], 0.3, (x, y, z) => {
    const th = Math.abs(Math.atan2(z, x - HEAD_C[0]))
    const t = Math.min(1, th / BEARD_TH)
    const top = 1.356 + 0.165 * t ** 1.45
    return Math.max(y - top, (th - BEARD_TH) * 0.16)
  })
  const faceField = fieldOf(core)
  // carved in big rounded clumps: a row along the top edge (scalloped), a fuller row along the jaw, a cluster at the
  // chin, over a thin shell that fills between them
  const clumps: Part[] = [softWithin(grown(face, 0.012), beardRegion, 0.01)]
  const AIM: V3 = [0.04, 1.45, 0]
  const clump = (deg: number, drop: number, r: number) => {
    const th = (deg * Math.PI) / 180
    const out = norm([Math.cos(th), -drop, Math.sin(th)])
    const { p, n } = hitSurface(faceField, add(AIM, out, 0.5), [-out[0], -out[1], -out[2]])
    const c = add(p, n, r * 0.35)
    clumps.push(squashed(ellipsoid('clump', c, [r, r * 1.12, r], 0.014), c, n, 0.74))
  }
  // (irregular, as carved by hand: sizes and heights wander a little)
  const wob = (a: number, k: number) => Math.sin(a * 0.31 + k) * 0.5 + Math.sin(a * 0.77 + 2 * k) * 0.5
  for (let a = -78; a <= 78; a += 15.6) {
    const t = Math.abs(a) / 78
    if (Math.abs(a) > 12) clump(a + 2 * wob(a, 1), 0.72 - 1.0 * t ** 1.3 + 0.05 * wob(a, 2), (0.031 - 0.004 * t) * (1 + 0.14 * wob(a, 3)))
  }
  for (let a = -70.2; a <= 71; a += 15.6) {
    const t = Math.abs(a) / 78
    clump(a + 2 * wob(a, 4), 1.35 - 0.85 * t + 0.06 * wob(a, 5), (0.04 - 0.008 * t) * (1 + 0.16 * wob(a, 6)))
  }
  // a full round chin
  for (const a of [-16, 0, 16]) clump(a, 1.02 + 0.08 * Math.abs(a) / 16, a === 0 ? 0.048 : 0.042)
  K.rigid('beard', big(thin(meshOf(clumps, { h: 0.005, holes: [mouth], holeK: 0.006 }))))
  // the hair at the back, combed down flat under the hat to the nape, behind the ears
  // (above the ears it comes forward to meet the sideburns)
  const hairRegion = region('hair', HEAD_C, 0.3, (x, y) => Math.max(x - (HEAD_C[0] - 0.078 + 0.12 * THREE.MathUtils.smoothstep(y, 1.55, 1.6)), 1.365 + 0.04 * THREE.MathUtils.smoothstep(x, -0.1, -0.04) - y))
  K.rigid('beard', big(thin(meshOf([softWithin(grown(unionOf('skull', core.slice(0, 2)), 0.013), hairRegion, 0.008)], { h: 0.007 }))))

}

// ── the hat: round straw, a dome crown, the brim turned up and a little battered ─────────────────────────────────
function hat(): THREE.BufferGeometry {
  // one closed profile, bottom to top (faces outward)
  const pts: [number, number][] = [
    [0.0, 0.1],
    [0.08, 0.09],
    [0.13, 0.052],
    [0.152, 0.0],
    [0.19, -0.004],
    [0.235, 0.004],
    [BRIM_R - 0.018, 0.024],
    [BRIM_R - 0.004, 0.036],
    [BRIM_R + 0.002, 0.046],
    [BRIM_R - 0.004, 0.054],
    [BRIM_R - 0.018, 0.046],
    [0.235, 0.018],
    [0.19, 0.011],
    [0.166, 0.016],
    [0.162, 0.05],
    [0.158, 0.1],
    [0.146, 0.14],
    [0.118, 0.168],
    [0.07, 0.182],
    [0.0, 0.186],
  ]
  const geo = new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    44,
  )
  // battered: the brim rises and dips a little round its edge, more at the front and back
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x, z)
    const a = Math.atan2(z, x)
    const w = THREE.MathUtils.smoothstep(r, 0.17, BRIM_R)
    pos.setY(i, pos.getY(i) + w * (0.014 * Math.cos(2 * a) + 0.006 * Math.sin(3 * a + 0.7)))
  }
  geo.computeVertexNormals()
  geo.translate(...HAT)
  return geo
}

/** a spring onion tucked in the hat's band at the front of his left side, its leaves standing up over the crown */
export const ONION = (() => {
  const a = (-58 * Math.PI) / 180
  const out: V3 = [Math.cos(a), 0, Math.sin(a)]
  const bulb: V3 = add(add(HAT, out, 0.176), [0, 0.05, 0])
  return { bulb, out }
})()
function onion(): { parts: Part[]; leaves: V3[][] } {
  const { bulb, out } = ONION
  const tilt = norm(add([0, 1, 0], out, 0.28))
  const parts: Part[] = [ellipsoid('bulb', bulb, [0.024, 0.03, 0.024], 0, [out, tilt, norm(cross(out, tilt))])]
  // the neck and three leaves fanning up, arching over at the top
  const neck = add(bulb, tilt, 0.05)
  parts.push(tube('neck', [add(bulb, tilt, 0.02), neck], [0.013, 0.011], 0.012))
  const sd = norm(cross(out, [0, 1, 0]))
  const leaves3: V3[][] = []
  const leaves: [number, number, number][] = [
    [0.0, 0.26, 0.05],
    [0.9, 0.2, 0.07],
    [-0.9, 0.17, 0.06],
  ]
  for (const [spread, len, bend] of leaves) {
    const dir = norm(add(add(tilt, sd, spread * 0.32), out, 0.08))
    const bendDir = norm(add(out, sd, spread))
    const p1 = add(neck, dir, len * 0.45)
    const p2 = add(add(neck, dir, len * 0.85), bendDir, bend * 0.4)
    const p3 = add(add(add(neck, dir, len), bendDir, bend), [0, -0.03, 0])
    leaves3.push([neck, p1, p2, p3])
  }
  // a tuft of roots under the bulb
  for (const k of [-1, 0, 1]) parts.push(tube('root', [add(bulb, tilt, -0.024), add(add(add(bulb, tilt, -0.045), sd, k * 0.012), out, 0.004)], [0.004, 0.002], 0.006))
  return { parts, leaves: leaves3 }
}

// ── the bolillo ─────────────────────────────────────────────────────────────────────────────────────────────────
function bread(K: Kit) {
  const A = BREAD_AXIS
  const U = BREAD_UP
  const S = norm(cross(A, U))
  const parts: Part[] = [
    ellipsoid('loaf', BREAD_C, [BREAD_HALF, 0.044, 0.046], 0, [A, U, S]),
    // the pointed ends, a little lifted, as a bolillo's are
    tube('back', [add(BREAD_C, A, -BREAD_HALF + 0.03), add(add(BREAD_C, A, -BREAD_HALF - 0.02), U, 0.008)], [0.026, 0.011], 0.02),
  ]
  // the split along the top, the crust's lips rising either side of it
  for (const k of [-1, 1]) parts.push(tube('lip', [add(add(BREAD_C, A, -0.07), U, 0.036), add(add(add(BREAD_C, A, 0), U, 0.046), S, k * 0.009), add(add(BREAD_C, A, 0.08), U, 0.034)], [0.01, 0.014, 0.01], 0.014))
  const groove = tube('groove', [add(add(BREAD_C, A, -0.08), U, 0.05), add(add(BREAD_C, A, 0), U, 0.057), add(add(BREAD_C, A, 0.09), U, 0.046)], [0.004, 0.008, 0.004], 0)
  const bites = BITES.map((b) => ellipsoid('bite', b, [BITE_R, BITE_R, BITE_R], 0))
  K.rigid('bread', meshOf(parts, { h: 0.0038, holes: [groove, ...bites], holeK: 0.004 }), 'handR')
}

/** tubes along paths, tapering from 0.0085 to a point (uvs kept, so Kit leaves them as they are) */
function leafTubes(paths: V3[][]): THREE.BufferGeometry {
  const geos = paths.map((pts) => {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 20, 0.0085, 7, false)
    // taper toward the tip: pull each ring in toward the curve
    const pos = g.attributes.position as THREE.BufferAttribute
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
    const v = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / 8)
      const t = ring / 20
      const c = curve.getPoint(t)
      v.fromBufferAttribute(pos, i).sub(c).multiplyScalar(1 - 0.75 * t ** 1.5)
      pos.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z)
    }
    g.computeVertexNormals()
    return g
  })
  const out = mergeGeos(geos)
  out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(((out.attributes.position as THREE.BufferAttribute).count) * 2), 2))
  return out
}

export function buildSancho(): Figure<string> {
  const K = new Kit(MOUTH_BONES)
  clothes(K)
  mask(K)
  K.rigid('hat', big(hat()))
  const on = onion()
  K.rigid('onion', big(meshOf(on.parts, { h: 0.0034 })))
  // the leaves: tapered flat-ish blades as lean tubes, their tips pinched
  K.rigid('onion', big(leafTubes(on.leaves)))
  bread(K)
  return K.done('sancho')
}
