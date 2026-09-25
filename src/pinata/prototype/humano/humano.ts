// PROTOTYPE — throwaway look test on the prototype/pinata-animals branch: what should a human look like in the piñata
// garden? The Viva Piñata humans (docs/reference/humans/VP) are plain cartoon people in cloth wearing an oversized,
// hard, crafted mask with a topper on a stalk; the mask is the character. Three looks, one per variant:
//   A · Tecuani — a painted-wood jaguar dance mask with mirror eyes, fangs and a jute fringe; manta clothes, a red faja, bare feet
//   B · Hojalatero — a punched-tin watering-can helmet (the spout is the nose); denim overalls, gloves, boots
//   C · Cartonera — a glazed talavera jar mask with a painted face and a cempasúchil; a huipil and a tissue-paper fringe skirt
// The body kit they're built from (skeleton, skin weights, sleeves, hands, feet, Kit) is ./body.ts, shared with the
// other humans. Poses and clips: ./pose.ts. Node-safe: baked on the dev server (see ../paper/bake.ts). After an edit,
// check the served bake is fresh (its list of pieces changes); the shared server can keep serving the old one.
import * as THREE from 'three'
import { type Flap, seeded } from '../paper/flaps'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../paper/sdf'
import {
  type Figure,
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
  handParts,
  hangingFringe,
  hex,
  joints,
  legSkin,
  lerp3,
  meshOf,
  neckHole,
  norm,
  rbox,
  rcyl,
  ringY,
  shoulders,
  side,
  strands,
  sub,
  unionOf,
  within,
  CHEST,
  BELLY,
  HIPS,
} from './body'

export type { BoneDef, Fringe, Piece } from './body'
export { BONES, sleeveEnd } from './body'

export type HumanoVariant = 'A' | 'B' | 'C'

export const VARIANTS: { key: HumanoVariant; name: string }[] = [
  { key: 'A', name: 'Tecuani · painted wood' },
  { key: 'B', name: 'Hojalatero · tin' },
  { key: 'C', name: 'Cartonera · papier-mâché' },
]

export type Humano = Figure<HumanoVariant>

// ── A · Tecuani ──────────────────────────────────────────────────────────────────────────────────────────────────
function buildA(): Humano {
  const K = new Kit()
  K.bareArms()
  K.bareLegs()
  K.neck()

  // the manta shirt: a loose tunic to the hips, and wide elbow-length sleeves on their own
  const tunic: Part[] = [
    CHEST(0.018),
    BELLY(0.02),
    ...shoulders(0.018),
    cut(squashed(tube('tunic', [[0.005, 0.95, 0], [0.005, 0.66, 0]], [0.16, 0.182], 0.08), [0.005, 0.8, 0], [1, 0, 0], 0.8), [0, 0.655, 0], [0, -1, 0]),
  ]
  K.cloth('cloth', meshOf(tunic, { h: 0.0085, holes: [neckHole(), ellipsoid('inside', [0.005, 0.64, 0], [0.108, 0.2, 0.148], 0)], holeK: 0.02 }), TORSO)
  K.sleeves('sleeve', 0.3, [0.064, 0.058, 0.07])

  // manta trousers in one piece (so the seat and the crotch never split), rolled at mid-shin
  const trousers: Part[] = [HIPS(0.016)]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.002, 0.2, s * 0.1]], [0.08, 0.066, 0.072], 0.02), [0, 0.215, 0], [0, -1, 0]))
    trousers.push(ringY('cuff', [0.002, 0.222, s * 0.1], 0.069, 0.017, 0.012))
  }
  K.cloth('pants', meshOf(trousers, { h: 0.0085 }), ['pelvis', ...both('thigh', 'shin')])

  // the red faja: a woven band standing clear of the tunic round the waist, weighted like the tunic under it
  const faja: Part[] = [
    cut(cut(squashed(tube('faja', [[0.005, 0.9, 0], [0.005, 0.73, 0]], [0.198, 0.2], 0), [0.005, 0.8, 0], [1, 0, 0], 0.84), [0, 0.87, 0], [0, 1, 0]), [0, 0.755, 0], [0, -1, 0]),
  ]
  // knotted at the front of the left hip, two loose tails hanging down over the tunic
  const z0 = -0.095
  faja.push(ellipsoid('knot', [0.158, 0.81, z0], [0.024, 0.034, 0.036], 0.015))
  faja.push(squashed(tube('tail1', [[0.16, 0.8, z0 + 0.012], [0.172, 0.7, z0 + 0.02], [0.178, 0.6, z0 + 0.024]], [0.024, 0.022, 0.021], 0.012), [0.17, 0.7, z0], [1, 0, 0.15], 0.3))
  faja.push(squashed(tube('tail2', [[0.16, 0.8, z0 - 0.012], [0.17, 0.71, z0 - 0.026], [0.174, 0.63, z0 - 0.034]], [0.022, 0.02, 0.019], 0.012), [0.17, 0.71, z0], [1, 0, -0.15], 0.3))
  const fajaGeo = K.cloth('cloth2', meshOf(faja, { h: 0.0055 }), [...TORSO])
  const red = hex('#b3262a')
  K.fringe('fajaEnds', 'pelvis', { width: 0.007, length: 0.05, curl: 0.05, silhouette: null }, hangingFringe(fajaGeo, 16000, (p) => (p[1] < 0.64 && p[1] > 0.585 && p[0] > 0.14 ? red : null), 0.05, 9))

  // a turquoise paliacate: a roll round the neck and a triangle lying on the chest
  const bandana: Part[] = [
    ringY('collar', [0.012, 1.232, 0], 0.062, 0.018, 0, 0.95),
    within(unionOf('chestcloth', [CHEST(0.032), BELLY(0.034), ...shoulders(0.032)]), {
      name: 'triangle',
      k: 0,
      bc: [0.1, 1.16, 0],
      br: 0.2,
      dist: (x, y, z) => Math.max(y - 1.262, (Math.abs(z) - 0.5526 * (y - 1.07)) / 1.142, 0.03 - x),
      info: NO_INFO,
    }),
  ]
  K.cloth('cloth3', meshOf(bandana, { h: 0.006 }), ['chest', 'neck'])

  // the mask: a carved block head with a muzzle, a nose ridge, cupped ears, sockets and an open fanged mouth
  const core: Part[] = [
    rbox('head', [0.035, 1.52, 0], [0.15, 0.2, 0.162], 0.095, 0),
    rbox('muzzle', [0.165, 1.435, 0], [0.078, 0.088, 0.118], 0.06, 0.05),
    ...SIDES.map((s) =>
      squashed(
        tube('ear', [[0.0, 1.62, s * 0.1], [-0.01, 1.77, s * 0.165], [-0.03, 1.89, s * 0.21]], [0.072, 0.05, 0.016], 0.045),
        [-0.01, 1.76, s * 0.16],
        [1, 0, 0.12 * s],
        0.6,
        { lateral: [0, 0, 1], amount: 2.5 },
      ),
    ),
  ]
  const plain = fieldOf(core)
  const ridgePts = [1.71, 1.64, 1.56, 1.5].map((y) => {
    const { p, n } = hitSurface(plain, [0.6, y, 0], [-1, 0, 0])
    return add(p, n, 0.004)
  })
  core.push(tube('ridge', ridgePts, [0.02, 0.023, 0.026, 0.028], 0.014))
  const eyes = SIDES.map((s) => hitSurface(plain, [0.6, 1.585, s * 0.084], [-1, 0, 0]))
  const mouth = rbox('mouth', [0.252, 1.388, 0], [0.04, 0.021, 0.082], 0.012, 0)
  const holes = [...eyes.map((e) => ellipsoid('socket', add(e.p, e.n, 0.022), [0.05, 0.05, 0.05], 0)), mouth]
  const maskGeo = K.rigid('mask', meshOf(core, { h: 0.0065, holes, holeK: 0.008 }))

  // mirror eyes in red rings, a pink tongue, four fangs
  for (const e of eyes) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...e.n))
    const at = add(e.p, e.n, -0.012)
    const disk = new THREE.CylinderGeometry(0.037, 0.037, 0.008, 40)
    disk.applyQuaternion(q).translate(...at)
    K.rigid('mirror', disk)
    const pupil = new THREE.CylinderGeometry(0.011, 0.011, 0.004, 24)
    pupil.applyQuaternion(q).translate(...add(at, e.n, 0.005))
    K.rigid('pupil', pupil)
    const ring = new THREE.TorusGeometry(0.046, 0.0095, 12, 48)
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...e.n)))
    ring.translate(...add(e.p, e.n, -0.004))
    K.rigid('ring', ring)
  }
  const tongue = squashed(
    tube('tongue', [[0.215, 1.388, 0], [0.265, 1.382, 0], [0.292, 1.33, 0], [0.288, 1.275, 0]], [0.028, 0.034, 0.035, 0.026], 0.02),
    [0.28, 1.33, 0],
    [1, 0.15, 0],
    0.38,
  )
  K.rigid('tongue', meshOf([tongue], { h: 0.005 }))
  const teeth: Part[] = []
  for (const s of SIDES) {
    teeth.push(tube('fang', [[0.25, 1.41, s * 0.071], [0.26, 1.357, s * 0.069]], [0.012, 0.002], 0))
    teeth.push(tube('lowfang', [[0.252, 1.366, s * 0.048], [0.26, 1.405, s * 0.048]], [0.0095, 0.002], 0))
  }
  K.rigid('tooth', meshOf(teeth, { h: 0.0035 }))

  // whiskers, three a side
  const paths: V3[][] = []
  for (const s of SIDES) {
    const { p } = hitSurface(plain, [0.2, 1.43, s * 0.6], [0, 0, -s])
    for (const j of [-1, 0, 1]) paths.push([add(p, [0.01, j * 0.014, 0]), add(p, [-0.01, j * 0.02 + 0.005, s * 0.09]), add(p, [-0.045, j * 0.04 - 0.008, s * 0.2])])
  }
  K.rigid('whisker', strands(paths, 0.0024))

  // the topper: a sprout on a stalk
  const sprout: Part[] = [
    tube('stalk', [[0.02, 1.7, 0], [0.0, 1.84, 0], [0.028, 1.96, 0]], [0.02, 0.0135, 0.011], 0),
    squashed(tube('leaf1', [[0.028, 1.955, 0], [0.09, 2.0, 0.035], [0.17, 2.0, 0.06], [0.22, 1.975, 0.075]], [0.01, 0.052, 0.04, 0.006], 0.014), [0.12, 1.99, 0.045], [0.25, 1, -0.2], 0.3, { lateral: [0, 0, 1], amount: 5 }),
    squashed(tube('leaf2', [[0.028, 1.955, 0], [-0.03, 2.02, -0.05], [-0.09, 2.07, -0.1], [-0.13, 2.08, -0.13]], [0.01, 0.046, 0.035, 0.006], 0.014), [-0.06, 2.04, -0.08], [-0.25, 1, 0.1], 0.3, { lateral: [1, 0, 0], amount: 5 }),
  ]
  K.rigid('leaf', meshOf(sprout, { h: 0.005 }))

  // ixtle (jute) fringe round the back and sides of the mask
  const straw = hex('#cdb07a')
  K.fringe('jute', 'head', { width: 0.012, length: 0.15, curl: 0.12, silhouette: null }, hangingFringe(maskGeo, 5200, (p) => (p[0] < 0.02 && p[1] > 1.36 && p[1] < 1.66 ? straw : null), 0.12, 7))
  return K.done('A')
}

// ── B · Hojalatero ───────────────────────────────────────────────────────────────────────────────────────────────
function buildB(): Humano {
  const K = new Kit()
  K.neck()

  // an orange work shirt: long sleeves, a plain rolled crew collar
  const shirt: Part[] = [CHEST(0.012), BELLY(0.01), ...shoulders(0.012), ringY('collar', [0.012, 1.232, 0], 0.057, 0.017, 0.012, 0.95)]
  K.cloth('cloth2', meshOf(shirt, { h: 0.0085 }), TORSO)
  K.sleeves('cloth2', 0.9, [0.058, 0.049, 0.045], ['hand'])

  // denim overalls in one piece: trousers to the boots, a waist, a bib and two straps over the shoulders to the back
  const torsoCloth = (g: number) => unionOf('torsocloth', [CHEST(g), BELLY(g + 0.006), ...shoulders(g)])
  const overalls: Part[] = [HIPS(0.022), cut(BELLY(0.026), [0, 0.965, 0], [0, 1, 0]), within(torsoCloth(0.026), rbox('bib', [0.12, 1.0, 0], [0.08, 0.125, 0.1], 0.02, 0))]
  for (const s of SIDES) overalls.push(within(torsoCloth(0.03), rbox('strap', [-0.01, 1.09, s * 0.082], [0.2, 0.21, 0.022], 0.006, 0)))
  for (const s of SIDES) {
    const j = joints(s)
    overalls.push(cut(tube('leg', [j.hip, j.knee, [0.0, 0.11, s * 0.1]], [0.084, 0.074, 0.075], 0.02), [0, 0.1, 0], [0, -1, 0]))
  }
  // one piece, so the seat, the crotch and the waist move as one cloth
  K.cloth('cloth', meshOf(overalls, { h: 0.0085 }), [...TORSO, ...both('thigh', 'shin')])

  // brass buttons on the bib's corners
  const buttons: Part[] = SIDES.map((s) => {
    const { p, n } = hitSurface(fieldWith([torsoCloth(0.026)]), [0.5, 1.1, s * 0.082], [-1, 0, 0])
    return ellipsoid('button', add(p, n, 0.008), [0.013, 0.013, 0.013], 0)
  })
  K.rigid('brass', meshOf(buttons, { h: 0.003 }), 'chest')

  // chunky leather boots: a round toe cap, a heel, a welt round the sole
  for (const s of SIDES) {
    const z = s * 0.1
    const boot: Part[] = [
      ellipsoid('heel', [-0.03, 0.052, z], [0.056, 0.052, 0.062], 0),
      ellipsoid('vamp', [0.05, 0.048, z], [0.1, 0.048, 0.068], 0.04),
      ellipsoid('toecap', [0.112, 0.046, z + s * 0.004], [0.06, 0.046, 0.072], 0.04),
      tube('shaft', [[0, 0.07, z], [0.0, 0.2, z]], [0.066, 0.068], 0.04),
      ellipsoid('welt', [0.04, 0.013, z], [0.148, 0.014, 0.08], 0.008),
    ]
    K.cloth('boot', meshOf(boot, { h: 0.0065 }), side(s, 'shin', 'foot'))
  }

  // yellow work gloves with flared cuffs, over the sleeves
  for (const s of SIDES) {
    const { wrist } = joints(s)
    const d = forearmDir(s)
    const cuff = cut(tube('cuff', [add(wrist, d, -0.045), add(wrist, d, 0.02)], [0.05, 0.036], 0.02), add(wrist, d, -0.045), [-d[0], -d[1], -d[2]])
    K.cloth('glove', meshOf([cuff, ...handParts(s, 0.004)], { h: 0.0055 }), side(s, 'forearm', 'hand', 'fingers', 'thumb'))
  }

  // the helmet: a watering can with a domed lid, the spout for a nose, the handle behind as the topper
  const can: Part[] = [
    rcyl('can', [0.02, 1.51, 0], 0.186, 0.225, 0.05, 0),
    ellipsoid('lid', [0.02, 1.728, 0], [0.145, 0.04, 0.145], 0.02),
    ellipsoid('knob', [0.02, 1.78, 0], [0.024, 0.024, 0.024], 0.012),
    tube('spout', [[0.18, 1.47, 0], [0.31, 1.54, 0], [0.4, 1.7, 0]], [0.04, 0.028, 0.022], 0.03),
    tube('handle', [[-0.08, 1.72, 0], [-0.19, 1.8, 0], [-0.28, 1.7, 0], [-0.275, 1.52, 0], [-0.16, 1.44, 0]], [0.019, 0.019, 0.019, 0.019, 0.019], 0.015),
  ]
  // the sprinkler rose at the spout's tip, facing along it
  const sd = norm([0.09, 0.16, 0])
  can.push(ellipsoid('rose', add([0.4, 1.7, 0], sd, 0.028), [0.03, 0.054, 0.054], 0.014, [sd, norm(cross(sd, [0, 0, 1])), [0, 0, 1]]))
  // embossed brows: tin pressed out in an arch over each eye
  for (const s of SIDES) can.push(tube('brow', [[0.19, 1.645, s * 0.045], [0.2, 1.662, s * 0.09], [0.19, 1.652, s * 0.132]], [0.009, 0.011, 0.008], 0.008))
  const eyeHoles = SIDES.map((s) => tube('eyehole', [[0.12, 1.59, s * 0.088], [0.32, 1.59, s * 0.088]], [0.047, 0.047], 0))
  // a grille that smiles: slots on a curve, lowest in the middle
  const grille = [-2, -1, 0, 1, 2].map((i) => rbox('slot', [0.205, 1.372 + 0.006 * i * i, i * 0.03], [0.03, 0.028 - 0.002 * Math.abs(i), 0.0075], 0.006, 0))
  K.rigid('mask', meshOf(can, { h: 0.0065, holes: [...eyeHoles, ...grille], holeK: 0.005 }))

  // eyes behind the holes: whites and pupils, looking a little in and up, under tin lids
  const eyes: Part[] = []
  const pupils: Part[] = []
  const lids: Part[] = []
  for (const s of SIDES) {
    eyes.push(ellipsoid('eye', [0.16, 1.59, s * 0.088], [0.046, 0.046, 0.046], 0))
    pupils.push(ellipsoid('pupil', [0.2, 1.594, s * 0.081], [0.01, 0.021, 0.018], 0))
    lids.push(cut(ellipsoid('lid', [0.162, 1.592, s * 0.088], [0.05, 0.05, 0.05], 0), [0, 1.612, 0], [0, -1, 0]))
  }
  K.rigid('eyeWhite', meshOf(eyes, { h: 0.004 }))
  K.rigid('pupil', meshOf(pupils, { h: 0.0025 }))
  K.rigid('lidTin', meshOf(lids, { h: 0.004 }))
  // punched-tin rims round the eye holes
  for (const s of SIDES) {
    const ring = new THREE.TorusGeometry(0.053, 0.008, 12, 48)
    ring.rotateY(Math.PI / 2)
    ring.translate(0.2, 1.59, s * 0.088)
    K.rigid('mask', ring)
  }
  return K.done('B')
}

// ── C · Cartonera ────────────────────────────────────────────────────────────────────────────────────────────────
function buildC(): Humano {
  const K = new Kit()
  K.bareArms()
  K.bareLegs()
  K.neck()

  // huaraches: a sole and woven straps
  for (const s of SIDES) {
    const z = s * 0.1
    const foot = unionOf('foot', legSkin(s))
    const band = (name: string, c: V3, half: V3) => within(grown(foot, 0.0038), rbox(name, c, half, 0.002, 0))
    const sandal: Part[] = [
      ellipsoid('sole', [0.05, 0.006, z + s * 0.002], [0.13, 0.009, 0.064], 0),
      band('toeStrap', [0.092, 0.05, z], [0.007, 0.045, 0.08]),
      band('instepStrap', [0.04, 0.04, z], [0.007, 0.036, 0.08]),
      band('ankleStrap', [0, 0.078, z], [0.08, 0.006, 0.08]),
    ]
    K.cloth('sole', meshOf(sandal, { h: 0.004 }), side(s, 'foot', 'toes'))
  }

  // the huipil: soft and loose, flaring a little over the skirt, with short wide sleeves
  const huipil: Part[] = [
    CHEST(0.024),
    BELLY(0.016),
    ...shoulders(0.024),
    cut(squashed(tube('flare', [[0.005, 0.95, 0], [0.005, 0.84, 0]], [0.148, 0.172], 0.05), [0.005, 0.9, 0], [1, 0, 0], 0.82), [0, 0.835, 0], [0, -1, 0]),
  ]
  K.cloth('cloth', meshOf(huipil, { h: 0.0085, holes: [neckHole(1.26, 0.066), ellipsoid('inside', [0.005, 0.79, 0], [0.1, 0.1, 0.14], 0)], holeK: 0.02 }), TORSO)
  K.sleeves('cloth', -0.4, [0.07, 0.07, 0.085])

  // the skirt: a bell under tiers of tissue-paper fringe
  const skirt = [cut(squashed(tube('skirt', [[0, 0.92, 0], [0, 0.55, 0], [0, 0.18, 0]], [0.14, 0.222, 0.27], 0), [0, 0.55, 0], [1, 0, 0], 0.86), [0, 0.2, 0], [0, -1, 0])]
  const skirtField = fieldWith(skirt)
  K.add('cloth2', meshOf(skirt, { h: 0.009 }), ['pelvis'])
  const TIERS = ['#d6247f', '#f27eb4', '#7b3fb3', '#2fb4c6', '#f6c445'].map(hex)
  const tissue: Flap[] = []
  const rand = seeded(21)
  ;[0.855, 0.725, 0.595, 0.465, 0.335].forEach((y, i) => {
    const r = 0.14 + ((0.92 - y) / 0.72) * 0.13
    const n = Math.round((2 * Math.PI * r) / 0.012)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI + i * 0.37
      const dir: V3 = [Math.cos(a), 0, Math.sin(a)]
      const hit = hitSurface(skirtField, [dir[0] * 0.5, y, dir[2] * 0.5], [-dir[0], 0, -dir[2]], 0.6)
      const v = 0.86 + rand() * 0.26
      const c = TIERS[i]!
      tissue.push({ p: add(hit.p, hit.n, 0.004 + i * 0.001), n: hit.n, dir: [0, -1, 0], lift: 0.08 + rand() * 0.14, color: [c[0] * v, c[1] * v, c[2] * v], scale: 0.9 + rand() * 0.2 })
    }
  })
  K.fringe('tissue', 'pelvis', { width: 0.02, length: 0.15, curl: 0.08, silhouette: null }, tissue)

  // the mask: a glazed talavera jar — a round body, a beaded shoulder, a waisted neck, a rolled lip with an opening
  // for the flower, and a foot ring round its lower edge
  const jar: Part[] = [
    ellipsoid('body', [0.03, 1.478, 0], [0.172, 0.178, 0.176], 0),
    ringY('base', [0.024, 1.322, 0], 0.118, 0.02, 0.03),
    tube('neck', [[0.002, 1.6, 0], [-0.005, 1.72, 0], [-0.008, 1.79, 0]], [0.1, 0.056, 0.05], 0.05),
    ringY('shoulder', [0.004, 1.628, 0], 0.078, 0.014, 0.02),
    cut(tube('mouth', [[-0.008, 1.79, 0], [-0.009, 1.86, 0]], [0.05, 0.08], 0.02), [0, 1.858, 0], [0, 1, 0]),
    ringY('rim', [-0.009, 1.858, 0], 0.074, 0.013, 0.012),
    ellipsoid('nose', [0.197, 1.476, 0], [0.028, 0.036, 0.024], 0.03),
  ]
  K.rigid('mask', meshOf(jar, { h: 0.006, holes: [ellipsoid('opening', [-0.009, 1.875, 0], [0.062, 0.03, 0.062], 0)], holeK: 0.01 }))

  // black hair: combed down flat at the nape under the jar, parted into two braids over the shoulders tied with ribbon
  const hair: Part[] = [ellipsoid('nape', [-0.07, 1.36, 0], [0.08, 0.07, 0.14], 0)]
  // the nape rides the head (it sits under the jar); the braids hang from it onto the chest
  const bunCount = hair.length
  const bows: Part[] = []
  for (const s of SIDES) {
    const path: V3[] = [[-0.06, 1.34, s * 0.13], [0.02, 1.27, s * 0.19], [0.14, 1.17, s * 0.2], [0.19, 1.04, s * 0.18], [0.2, 0.93, s * 0.165]]
    let prev = path[0]!
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!
      const b = path[i]!
      const steps = Math.ceil(Math.hypot(...sub(b, a)) / 0.028)
      for (let k = 1; k <= steps; k++) {
        const p = lerp3(a, b, k / steps)
        const lr = hair.length % 2 ? 1 : -1
        const sd2 = norm(cross(norm(sub(p, prev)), [1, 0, 0]))
        // lobes shrink toward the tail
        const r = 0.027 - 0.006 * ((i - 1 + k / steps) / (path.length - 1))
        hair.push(squashed(ellipsoid('lobe', add(p, sd2, lr * 0.008), [r, r, r], 0.006), add(p, sd2, lr * 0.008), norm(sub(p, prev)), 0.8))
        prev = p
      }
    }
    // the tail: a tapered tuft past the last plait, tied off with a ribbon bow just above it
    const end = path[path.length - 1]!
    const dir = norm(sub(end, path[path.length - 2]!))
    hair.push(tube('tuft', [end, add(end, dir, 0.045)], [0.019, 0.006], 0.012))
    const tie = add(end, dir, -0.03)
    hair.push(ellipsoid('tie', tie, [0.016, 0.016, 0.016], 0.006))
    // the bow on the braid's front
    let out = norm(cross(dir, [0, 0, 1]))
    if (out[0] < 0) out = [-out[0], -out[1], -out[2]]
    bows.push(ellipsoid('knotbow', add(tie, out, 0.022), [0.009, 0.009, 0.009], 0.004))
    bows.push(ellipsoid('bow1', add(add(tie, out, 0.024), [0, 0.006, s * 0.022]), [0.008, 0.013, 0.018], 0.006))
    bows.push(ellipsoid('bow2', add(add(tie, out, 0.024), [0, 0.006, -s * 0.022]), [0.008, 0.013, 0.018], 0.006))
  }
  K.rigid('hair', meshOf(hair.slice(0, bunCount), { h: 0.005 }))
  K.cloth('hair', meshOf(hair.slice(bunCount), { h: 0.005 }), ['head', 'neck', 'chest'])
  K.cloth('ribbon', meshOf(bows, { h: 0.004 }), ['head', 'neck', 'chest'])

  // the topper: a cempasúchil standing in the jar's mouth
  K.rigid('leaf', meshOf([tube('stem', [[-0.009, 1.84, 0], [0.0, 1.95, 0]], [0.013, 0.011], 0)], { h: 0.004 }))
  const flowerC: V3 = [0.0, 1.99, 0]
  K.rigid('flower', meshOf([ellipsoid('flower', flowerC, [0.052, 0.046, 0.052], 0)], { h: 0.004 }))
  const petals: Flap[] = []
  const pr = seeded(5)
  const N = 170
  for (let i = 0; i < N; i++) {
    // a Fibonacci sphere, upper part only
    const y = 1 - (i / (N - 1)) * 1.3
    const rr = Math.sqrt(Math.max(0, 1 - y * y))
    const a = i * 2.39996
    const n: V3 = [Math.cos(a) * rr, y, Math.sin(a) * rr]
    const p = add(flowerC, [n[0] * 0.05, n[1] * 0.044, n[2] * 0.05])
    const col = pr() < 0.35 ? hex('#ffb300') : hex('#f57c00')
    const v = 0.88 + pr() * 0.2
    petals.push({ p, n, dir: norm(add([0, -1, 0], n, 0.2)), lift: 0.7 + pr() * 0.4, color: [col[0] * v, col[1] * v, col[2] * v], scale: 0.85 + pr() * 0.3 })
  }
  K.fringe('petals', 'head', { width: 0.03, length: 0.034, curl: 0.3, silhouette: null }, petals)
  return K.done('C')
}

export function buildHumano(variant: HumanoVariant): Humano {
  return variant === 'B' ? buildB() : variant === 'C' ? buildC() : buildA()
}
