// PROTOTYPE — throwaway look test (see ../gente.ts): the Chinelo, the Carnaval de Morelos dancer. A pale pink-white
// painted mask with rosy cheeks, eyes glancing up (painted, they blink), thick black brows, a big upturned moustache
// and the pointed beard jutting forward and curling up like a horn; on it the tall flared chinelo hat, beaded and
// sequinned, with a fan of plumes on a bone of its own (they swing in the brinco). A long velvet robe (a top on the
// torso and a hollow bell skirt on the pelvis, its open hem beaded), wide bell sleeves to the wrist, white gloves,
// black shoes at the hem, and a big beaded sun on the back. Node-safe: baked on the dev server.
import * as THREE from 'three'
import { simplifyMesh } from '../../paper/simplify'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import {
  type BoneDef,
  type Figure,
  BELLY,
  CHEST,
  HIPS,
  Kit,
  SIDES,
  TORSO,
  add,
  both,
  cut,
  forearmDir,
  handParts,
  joints,
  lerp3,
  meshOf,
  neckHole,
  ringY,
  shoulders,
  side,
  sleeve,
  sleeveEnd,
} from '../../humano/body'

/** where the sleeves end, along the forearm (the paint's cuff band reads it too) */
export const SLEEVE_UNTIL = 0.93

/** a smooth tube: a Catmull-Rom curve through `pts`, sampled finely, its radius eased between `radii` (no kinks) */
function smoothTube(name: string, pts: V3[], radii: number[], k: number, n = 18): Part {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const out: V3[] = []
  const rs: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const p = curve.getPoint(t)
    out.push([p.x, p.y, p.z])
    const f = t * (radii.length - 1)
    const j = Math.min(radii.length - 2, Math.floor(f))
    const w = f - j
    const e = w * w * (3 - 2 * w)
    rs.push(radii[j]! + (radii[j + 1]! - radii[j]!) * e)
  }
  return tube(name, out, rs, k)
}

/**
 * Thins the meshed pieces `build` adds harder than Kit's own pass (SIMPLIFY, error 0.003), after they're weighted on
 * the fine mesh: every pattern is painted per pixel, so the big smooth pieces don't need the triangles.
 */
function lean(K: Kit, error: number, build: () => void) {
  const from = K.pieces.length
  build()
  for (const p of K.pieces.slice(from)) {
    if (!p.geo.index || p.geo.attributes.uv) continue
    const out = simplifyMesh(p.geo, { error, weights: { normal: 2 } })
    p.geo.dispose()
    p.geo = out
  }
}

/** where the plumes are rooted: the middle of the hat's top */
export const HAT_TOP: V3 = [0.0, 2.08, 0]
const PLUME_BONE: BoneDef = { name: 'plume', parent: 'head', pivot: HAT_TOP }

/** the hat's profile (radius, height), bottom to top so LatheGeometry faces outward (see mariachi's sombrero) */
function hat(): THREE.BufferGeometry {
  const pts: [number, number][] = [
    [0.0, 1.655],
    [0.12, 1.645],
    [0.152, 1.648],
    [0.166, 1.662],
    [0.169, 1.68],
    [0.164, 1.698],
  ]
  // the flared crown, a slight belly to the cone
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    pts.push([0.166 + 0.098 * t + 0.012 * Math.sin(t * Math.PI), 1.705 + 0.345 * t])
  }
  // a rolled rim at the top, then the top itself, a little dished
  pts.push([0.276, 2.056], [0.282, 2.068], [0.278, 2.08], [0.264, 2.084], [0.2, 2.078], [0.1, 2.072], [0.0, 2.07])
  return new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    48,
  )
}

/** plume colours toward the tips, in turn round the fan (sRGB 0…1); the base of every plume is white */
const TIPS: V3[] = [
  [0.9, 0.18, 0.52],
  [0.14, 0.7, 0.74],
  [0.98, 0.72, 0.18],
]

/**
 * The fan of plumes: ostrich plumes rooted in the hat's top, rising and arching outward, the tips drooping. Each is two
 * crossed ribbons (so it reads from any side) with a scalloped edge and drooping barbs; three.js geometry with uvs, so
 * Kit leaves it lean, and vertex colours from white to the tip's colour.
 */
function plumes(): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const N = 11
  const ALONG = 22
  // the droop and the shade are linear in |sv| on each half: the spine and the two edges carry the whole shape
  const ACROSS = 2
  for (let i = 0; i < N; i++) {
    // round the back and sides; the front stays open for the hat's star
    const a = Math.PI * (0.3 + (1.4 * i) / (N - 1))
    const out: V3 = [Math.cos(a), 0, Math.sin(a)]
    const sideDir: V3 = [-out[2], 0, out[0]]
    const back = Math.max(0, -out[0])
    const len = (i % 2 ? 0.88 : 1.02) * (0.95 + 0.2 * back)
    const along = (r: number, y: number): THREE.Vector3 => new THREE.Vector3(HAT_TOP[0] + out[0] * r * len, HAT_TOP[1] + (y - HAT_TOP[1]) * len, HAT_TOP[2] + out[2] * r * len)
    const curve = new THREE.CatmullRomCurve3([along(0.03, 2.07), along(0.06, 2.2), along(0.11, 2.34), along(0.21, 2.46), along(0.34, 2.51), along(0.47, 2.47), along(0.57, 2.36)])
    const tip = TIPS[i % 3]!
    const W = 0.068
    for (const phi of [0, Math.PI / 2]) {
      const base = pos.length / 3
      for (let j = 0; j <= ALONG; j++) {
        const t = j / ALONG
        const p = curve.getPoint(t)
        const tg = curve.getTangent(t)
        // the normal within the plume's plane, and the ribbon's direction across
        const nrm = new THREE.Vector3().crossVectors(tg, new THREE.Vector3(...sideDir)).normalize()
        const across = new THREE.Vector3(...sideDir).multiplyScalar(Math.cos(phi)).addScaledVector(nrm, Math.sin(phi))
        // narrow at the quill, full through the middle, a rounded tip; scalloped edges like barbs
        const w = W * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)) ** 0.6 * (1 + 0.14 * Math.sin(t * 46 + i))
        for (let k = 0; k <= ACROSS; k++) {
          const sv = (k / ACROSS) * 2 - 1
          const q = p.clone().addScaledVector(across, sv * w)
          // the barbs droop
          q.y -= 0.4 * Math.abs(sv) * w
          pos.push(q.x, q.y, q.z)
          const m = Math.min(1, Math.max(0, (t - 0.45) / 0.45))
          const e = m * m * (3 - 2 * m)
          const shade = 1 - 0.1 * Math.abs(sv)
          col.push((0.98 + (tip[0] - 0.98) * e) * shade, (0.96 + (tip[1] - 0.96) * e) * shade, (0.92 + (tip[2] - 0.92) * e) * shade)
          uv.push(sv * 0.5 + 0.5, t)
        }
      }
      for (let j = 0; j < ALONG; j++)
        for (let k = 0; k < ACROSS; k++) {
          const v = base + j * (ACROSS + 1) + k
          idx.push(v, v + ACROSS + 1, v + 1, v + 1, v + ACROSS + 1, v + ACROSS + 2)
        }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

export function buildChinelo(): Figure<string> {
  const K = new Kit([PLUME_BONE])

  // ── the robe: a velvet top on the torso, a flared waist over the skirt's top, hollow below ──────────────────────
  const top: Part[] = [
    CHEST(0.022),
    BELLY(0.024),
    ...shoulders(0.022),
    cut(squashed(tube('flare', [[0.005, 0.96, 0], [0.005, 0.8, 0]], [0.155, 0.185], 0.06), [0.005, 0.88, 0], [1, 0, 0], 0.84), [0, 0.79, 0], [0, -1, 0]),
    ringY('collar', [0.014, 1.24, 0], 0.066, 0.016, 0.02, 0.95),
  ]
  lean(K, 0.0065, () => K.cloth('robe', meshOf(top, { h: 0.0085, holes: [neckHole(1.265, 0.064), ellipsoid('inside', [0.005, 0.76, 0], [0.12, 0.12, 0.16], 0)], holeK: 0.02 }), TORSO))

  // the skirt: a bell from the waist to the ankles on the pelvis alone, hollow so the hem is an open edge
  const bell = (g: number, bottom: number) =>
    squashed(tube('skirt', [[0.0, 0.93, 0], [0.004, 0.55, 0], [0.004, bottom, 0]], [0.14 - g, 0.22 - g, 0.28 - g], 0), [0, 0.55, 0], [1, 0, 0], 0.92)
  const skirt = cut(bell(0, 0.08), [0, 0.1, 0], [0, -1, 0])
  const hollow = cut(bell(0.02, -0.2), [0, 0.8, 0], [0, 1, 0])
  lean(K, 0.007, () => K.cloth('skirt', meshOf([skirt], { h: 0.008, holes: [hollow], holeK: 0.01 }), ['pelvis']))

  // wide bell sleeves to the wrist, each on its own arm (as Kit.sleeves), hollowed so the cuff is an open bell
  for (const s of SIDES) {
    const j = joints(s)
    const { at, dir } = sleeveEnd(s, SLEEVE_UNTIL)
    const inner = tube('bellIn', [lerp3(j.elbow, at, 0.35), add(at, dir, 0.06)], [0.045, 0.11], 0)
    lean(K, 0.006, () => K.cloth('sleeve', meshOf([sleeve(s, SLEEVE_UNTIL, [0.066, 0.07, 0.106])], { h: 0.007, holes: [inner], holeK: 0.006 }), side(s, 'upperarm', 'forearm')))
  }

  // dark trousers in one piece under the robe, and black shoes
  const trousers: Part[] = [HIPS(0.014)]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.0, 0.12, s * 0.1]], [0.078, 0.06, 0.05], 0.02), [0, 0.1, 0], [0, -1, 0]))
  }
  // (under the robe: only a glimpse at the hem mid-stride)
  lean(K, 0.008, () => K.cloth('pants', meshOf(trousers, { h: 0.01 }), ['pelvis', ...both('thigh', 'shin')]))
  for (const s of SIDES) {
    const z = s * 0.1
    const shoe: Part[] = [
      ellipsoid('heel', [-0.03, 0.045, z], [0.05, 0.045, 0.052], 0),
      ellipsoid('vamp', [0.05, 0.042, z], [0.095, 0.042, 0.058], 0.04),
      ellipsoid('toe', [0.118, 0.034, z + s * 0.003], [0.06, 0.034, 0.056], 0.04),
      tube('ankle', [[0.0, 0.06, z], [0.0, 0.12, z]], [0.052, 0.05], 0.03),
      ellipsoid('welt', [0.045, 0.01, z], [0.14, 0.011, 0.068], 0.008),
    ]
    lean(K, 0.0045, () => K.cloth('shoe', meshOf(shoe, { h: 0.007 }), side(s, 'shin', 'foot')))
  }

  // white gloves, their cuffs tucked up into the sleeves
  for (const s of SIDES) {
    const { wrist } = joints(s)
    const d = forearmDir(s)
    const cuff = cut(tube('cuff', [add(wrist, d, -0.07), add(wrist, d, 0.02)], [0.042, 0.034], 0.02), add(wrist, d, -0.07), [-d[0], -d[1], -d[2]])
    K.cloth('glove', meshOf([cuff, ...handParts(s, 0.004)], { h: 0.0055 }), side(s, 'forearm', 'hand', 'fingers', 'thumb'))
  }

  // ── the mask: a long pale face, full cheeks, a long straight nose ─────────────────────────────────────────────
  const core: Part[] = [
    ellipsoid('head', [0.03, 1.55, 0], [0.152, 0.205, 0.156], 0),
    ellipsoid('face', [0.1, 1.5, 0], [0.1, 0.15, 0.118], 0.06),
    ellipsoid('chin', [0.14, 1.385, 0], [0.06, 0.05, 0.07], 0.05),
    ...SIDES.map((s) => ellipsoid('cheek', [0.14, 1.47, s * 0.08], [0.05, 0.048, 0.05], 0.045)),
  ]
  const plain = fieldOf(core)
  const onFace = (y: number, z: number, lift: number): V3 => {
    const { p, n } = hitSurface(plain, [0.6, y, z], [-1, 0, 0])
    return add(p, n, lift)
  }
  core.push(tube('nose', [onFace(1.6, 0, -0.004), [0.225, 1.53, 0], [0.245, 1.483, 0]], [0.016, 0.021, 0.025], 0.018))
  core.push(ellipsoid('nostrils', [0.235, 1.474, 0], [0.02, 0.016, 0.032], 0.014))
  K.rigid('mask', meshOf(core, { h: 0.0055 }))

  // a black cloth under the hat: over the back of the head, round the neck and onto the collar; the mask's edge shows
  // against it
  const hood: Part[] = [
    cut(ellipsoid('hood', [0.0, 1.53, 0], [0.15, 0.198, 0.165], 0), [0.025, 0, 0], [1, 0, 0]),
    tube('hoodneck', [[-0.005, 1.44, 0], [0.004, 1.3, 0], [0.01, 1.22, 0]], [0.1, 0.07, 0.078], 0.04),
  ]
  lean(K, 0.006, () => K.cloth('hood', meshOf(hood, { h: 0.0065 }), ['chest', 'neck', 'head']))

  // thick black brows, arched high
  const brows: Part[] = []
  for (const s of SIDES) {
    const path = [0.02, 0.05, 0.08, 0.11, 0.128].map((z, i) => onFace(1.612 + [0.0, 0.022, 0.03, 0.022, 0.004][i]!, s * z, 0.004))
    brows.push(smoothTube('brow', path, [0.011, 0.016, 0.016, 0.012, 0.005], 0.01, 14))
  }
  lean(K, 0.0035, () => K.rigid('black', meshOf(brows, { h: 0.0035 })))

  // the moustache: two thick sweeps from under the nose, out and up to curled tips
  const tash: Part[] = []
  for (const s of SIDES) {
    const path: V3[] = [
      add(onFace(1.452, s * 0.008, 0.012), [0.008, 0, 0]),
      onFace(1.442, s * 0.045, 0.016),
      onFace(1.448, s * 0.085, 0.014),
      onFace(1.478, s * 0.118, 0.012),
      add(onFace(1.515, s * 0.13, 0.008), [0.0, 0.0, 0]),
      add(onFace(1.53, s * 0.118, 0.006), [0.004, 0, 0]),
    ]
    tash.push(smoothTube('tash', path, [0.017, 0.021, 0.017, 0.011, 0.007, 0.004], 0.012, 20))
  }
  lean(K, 0.0035, () => K.rigid('black', meshOf(tash, { h: 0.0035 })))

  // the beard: carved, a horn from the chin jutting forward and curling up to a point
  const chin = onFace(1.375, 0, -0.03)
  const beardPts: V3[] = [chin, add(chin, [0.05, -0.045, 0]), add(chin, [0.12, -0.075, 0]), add(chin, [0.19, -0.065, 0]), add(chin, [0.24, -0.02, 0]), add(chin, [0.262, 0.045, 0]), add(chin, [0.262, 0.085, 0])]
  const beard = squashed(smoothTube('beard', beardPts, [0.06, 0.052, 0.04, 0.028, 0.017, 0.008, 0.002], 0.02, 24), add(chin, [0.1, -0.05, 0]), [0, 0, 1], 0.82)
  K.rigid('beard', meshOf([beard], { h: 0.0035 }))

  // ── the hat, and its plumes on a bone of their own ──────────────────────────────────────────────────────────
  K.rigid('hat', hat())
  K.rigid('plume', plumes(), 'plume')
  // a gold knot where the plumes gather
  K.rigid('hatGold', meshOf([ellipsoid('knot', [HAT_TOP[0], 2.085, HAT_TOP[2]], [0.07, 0.035, 0.07], 0)], { h: 0.005 }), 'plume')
  return K.done('chinelo')
}
