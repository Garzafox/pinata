// PROTOTYPE — throwaway look test (see ./index.ts): Don Quijote's head option E · Piñata. The garden's human formula
// taken literally: an oversized papier-mâché dance mask (about 1.3× a real head, hanging low over the ruff) that is the
// whole character, like the Viejito's and Sancho's. An exaggerated long face: a tall cranium, a long nose flowing out
// of a heavy brow, big almond eyes seated under carved lids (painted: they glance and blink), gentle dips under soft
// cheekbones, a very long chin under a long wavy pointed beard, a HUGE moustache sweeping out and curling up past the
// cheeks, grey tufts flaring out over thick cupped ears. On top, perched at a jaunty tilt, a small Mambrino basin
// (the half-moon notch at the front) with a red plume on a brass stalk: the garden's topper on a stalk. Paint (few
// matte colours: warm peach, rosy cheeks, grey, a red cheek dot for the accent): ./e.paint.ts. Everything is in the
// kit's coordinates (facing +x, y up); the stage stretches the figure [0.9, 1.12, 0.9], so the mask is built wide.
// Node-safe: baked on the dev server.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import { NO_INFO, SIDES, add, cross, grown, lerp3, meshOf, norm, smax, sub, unionOf, within } from '../../../humano/body'
import type { QuijoteHead } from './types'

// ── numbers the paint (./e.paint.ts) reads ──────────────────────────────────────────────────────────────────────
/** the eyes: height, distance either side of the middle, eyeball radius, how deep the ball's centre sits */
export const E_EYE = { y: 1.602, z: 0.08, r: 0.046, depth: 0.05 }
/** the carved lids' edges, as a fraction of the eye's radius above (upper) and below (lower) its middle */
export const E_LIDS = { upper: 0.26, lower: -0.58 }
/**
 * The basin: it turns about `c` (the hat bone's pivot) by `tilt` (XYZ Euler: a jaunty lean to his left and back), its
 * brim `lift` up that axis; bowl and brim radii, the brim's hole, the half-moon notch
 */
export const E_BASIN = { c: [0.03, 1.68, 0] as V3, tilt: [-0.2, 0, 0.13] as V3, lift: 0.097, bowlR: 0.108, bowlH: 0.086, brimR: 0.178, holeR: 0.05, notchR: 0.066, notchYaw: 0.18 }
/**
 * The mask is modelled at about a real head's size (every number here and in the paint), then scaled up about `c`
 * (near the crown, so it grows down over the ruff and out round the face): an oversized mask on the thin figure
 */
export const E_BIG = { c: [0.03, 1.72, 0] as V3, s: [1.14, 1.2, 1.1] as V3 }
/** a modelled point where it ends up */
const fin = (x: number, y: number, z: number): V3 => {
  const { c, s } = E_BIG
  return [c[0] + (x - c[0]) * s[0], c[1] + (y - c[1]) * s[1], c[2] + (z - c[2]) * s[2]]
}
function big(geo: THREE.BufferGeometry) {
  const { c, s } = E_BIG
  return geo.translate(-c[0], -c[1], -c[2]).scale(...s).translate(...c)
}
export function eBasinMatrix() {
  return new THREE.Matrix4()
    .makeTranslation(...E_BASIN.c)
    .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...E_BASIN.tilt)))
    .multiply(new THREE.Matrix4().makeTranslation(0, E_BASIN.lift, 0))
}
const BM = eBasinMatrix()
const BM_INV = BM.clone().invert()
const bv = new THREE.Vector3()
/** a point of the basin's own frame (y up its axis from the brim) in the kit */
const basinPt = (x: number, y: number, z: number): V3 => {
  const v = bv.set(x, y, z).applyMatrix4(BM)
  return [v.x, v.y, v.z]
}
/** a modelled point of the head in the basin's own frame */
const basinLocal = (x: number, y: number, z: number) => bv.set(...fin(x, y, z)).applyMatrix4(BM_INV)
/** negative where a (modelled) point of the head may stay: below the brim, or inside the bowl a little in from its wall */
function keepInBasin(x: number, y: number, z: number) {
  const q = basinLocal(x, y, z)
  const m = 0.014
  const h = E_BASIN.bowlH - m
  const rin = (E_BASIN.bowlR - m) * Math.sqrt(Math.max(0, 1 - (Math.max(0, q.y) / h) ** 2))
  return Math.min(q.y + 0.004, Math.hypot(q.x, q.z) - rin)
}

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number, k = 0): Part {
  return { name, k, bc, br, dist, info: NO_INFO }
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const perpTo = (hint: V3, axis: V3) => norm(sub(hint, scale(axis, dot(hint, axis))))
function lean(geo: THREE.BufferGeometry, error = 0.0042) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.8 } })
  geo.dispose()
  return out
}

// ── the carved form ──────────────────────────────────────────────────────────────────────────────────────────────
/** a tall wide cranium, the forehead sloping back, a deep back of the skull */
const CRANIUM = (): Part[] => [
  ellipsoid('cranium', [0.02, 1.6, 0], [0.185, 0.18, 0.176], 0),
  ellipsoid('occiput', [-0.045, 1.575, 0], [0.15, 0.16, 0.158], 0.05),
]
/** the long lower face: the jaw narrowing to a very long chin that juts forward and down over the ruff */
const JAW = (): Part[] => [
  ellipsoid('jaw', [0.1, 1.425, 0], [0.108, 0.085, 0.094], 0.07),
  tube('chin', [[0.152, 1.405, 0], [0.208, 1.312, 0]], [0.046, 0.036], 0.06),
]
function formCore(): Part[] {
  return [
    ...CRANIUM(),
    // the face's long front plane
    ellipsoid('face', [0.08, 1.51, 0], [0.13, 0.17, 0.128], 0.07),
    ...JAW(),
    // soft cheekbones
    ...SIDES.map((s) => ellipsoid('cheekbone', [0.15, 1.556, s * 0.104], [0.05, 0.03, 0.052], 0.05)),
  ]
}
const FORM = fieldOf(formCore())
const hit = (f: (x: number, y: number, z: number) => number, y: number, z: number, out = 0) => {
  const { p, n } = hitSurface(f, [0.6, y, z], [-1, 0, 0])
  return { p: add(p, n, out), n }
}
/** a heavy straight brow ridge, sunk into the forehead so only its crest stands out */
const BROW_RIDGE = (): Part =>
  tube(
    'browridge',
    ([-0.125, -0.06, 0, 0.06, 0.125] as number[]).map((z) => hit(FORM, 1.658 - 0.12 * z * z, z, -0.013).p),
    [0.022, 0.027, 0.026, 0.027, 0.022],
    0.035,
  )
function maskCore(): Part[] {
  return [...formCore(), BROW_RIDGE()]
}
const PLAIN = fieldOf(maskCore())
const onFace = (y: number, z: number, out = 0) => hit(PLAIN, y, z, out)

/** each eye: where its socket opens and the way it faces (s = +1 the figure's right); the ball's centre set in */
export const E_EYES = SIDES.map((s) => {
  const { p, n } = onFace(E_EYE.y, s * E_EYE.z)
  return { s, p, n, c: add(p, n, -E_EYE.depth) }
})
/** the nose: from its root between the brows to the tip, long and gently hooked, hanging over the moustache */
export const E_NOSE = { root: onFace(1.648, 0, -0.012).p, tip: [0.312, 1.5, 0] as V3 }
/** the round rosy cheeks (and the red dot on each), on the face */
export const E_CHEEK = onFace(1.52, 0.108, 0).p

// ── the mask ─────────────────────────────────────────────────────────────────────────────────────────────────────
function mask(K: Parameters<QuijoteHead['build']>[0]) {
  const core = maskCore()
  // the nose, grown out of the brow in the same union: a broad wedge under the bridge blended wide into the brow and
  // the cheeks, a gently arched bridge, a round tip, wings and the septum
  const { root, tip } = E_NOSE
  const along = norm(sub(tip, root))
  const fwd = norm(cross([0, 0, 1], along))
  core.push(ellipsoid('noseBase', add(lerp3(root, tip, 0.42), fwd, -0.02), [0.08, 0.024, 0.03], 0.04, [along, fwd, [0, 0, 1]]))
  core.push(tube('bridge', [root, add(lerp3(root, tip, 0.5), fwd, 0.008), add(tip, along, -0.012)], [0.016, 0.018, 0.016], 0.03))
  core.push(ellipsoid('tip', add(tip, along, -0.006), [0.028, 0.025, 0.025], 0.02, [along, fwd, [0, 0, 1]]))
  for (const s of SIDES) core.push(ellipsoid('wing', [tip[0] - 0.036, tip[1] - 0.01, s * 0.024], [0.018, 0.014, 0.015], 0.014))
  core.push(tube('septum', [add(tip, along, -0.004), [tip[0] - 0.04, tip[1] - 0.012, 0]], [0.012, 0.01], 0.01))
  // thick cupped ears
  const cups: Part[] = []
  for (const s of SIDES) {
    const c: V3 = [-0.01, 1.56, s * 0.188]
    const ax = norm([0.32, 0, s])
    core.push(squashed(ellipsoid('ear', c, [0.038, 0.064, 0.032], 0.018), c, ax, 0.62))
    cups.push(ellipsoid('cup', add(c, ax, 0.022), [0.021, 0.042, 0.014], 0, [perpTo([1, 0, 0], ax), [0, 1, 0], ax]))
  }

  const holes: Part[] = [...cups]
  // sockets under the brow for the big almond eyes
  for (const e of E_EYES) {
    const a2 = perpTo([0, 1, 0], e.n)
    holes.push(ellipsoid('socket', e.p, [0.058, 0.039, 0.055], 0, [e.n, a2, cross(e.n, a2)]))
  }
  // gentle dips under the cheekbones
  for (const s of SIDES) holes.push(ellipsoid('dip', [0.172, 1.482, s * 0.1], [0.014, 0.03, 0.022], 0))
  // nothing of the head above the brim outside the basin's bowl
  holes.push(region('outsideBasin', E_BASIN.c, 0.5, (x, y, z) => -keepInBasin(x, y, z)))
  K.rigid('eMask', big(lean(meshOf(core, { h: 0.0044, holes, holeK: 0.016 }), 0.0032)))

  // lids of the same papier-mâché wrapping the eyeballs: a heavy upper lid, a thin lower one (the paint blinks under)
  const lids: Part[] = []
  for (const e of E_EYES) {
    const u = perpTo([0, 1, 0], e.n)
    const R = E_EYE.r
    const rel = (x: number, y: number, z: number): V3 => [x - e.c[0], y - e.c[1], z - e.c[2]]
    const shell = region('lidShell', e.c, R + 0.02, (x, y, z) => {
      const d = Math.hypot(...rel(x, y, z))
      return Math.max(d - (R + 0.0075), R + 0.001 - d)
    })
    const front = (q: V3) => -0.25 * R - dot(q, e.n)
    lids.push(within(shell, region('upper', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(E_LIDS.upper * R - dot(q, u), front(q)) })))
    lids.push(within(shell, region('lower', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(dot(q, u) - E_LIDS.lower * R, front(q)) })))
  }
  K.rigid('eLid', big(lean(meshOf(lids, { h: 0.003 }), 0.0042)))
  for (const e of E_EYES) K.rigid('eEye', big(placed(new THREE.SphereGeometry(E_EYE.r, 18, 12), e.c)))

  // ── the grey, sculpted on the mask: heavy arched brows, the huge moustache, the long wavy pointed beard ──
  const grey: Part[] = []
  for (const s of SIDES) {
    const bp = ([[1.682, 0.028], [1.696, 0.058], [1.698, 0.09], [1.688, 0.12], [1.668, 0.142]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.004))
    grey.push(squashed(tube('brow', bp.map((q) => q.p), [0.011, 0.016, 0.016, 0.012, 0.006], 0.01), bp[2]!.p, bp[2]!.n, 0.7))
    // the moustache: thick under the nose, sweeping out along the lip, then out past the cheeks and curling up, the
    // tip turning back in on itself
    const m = ([[1.463, 0.006, 0.02], [1.455, 0.04, 0.022], [1.447, 0.076, 0.018]] as [number, number, number][]).map(([y, z, o]) => onFace(y, s * z, o).p)
    const e = m[2]!
    m.push(
      [e[0] - 0.012, 1.45, s * 0.12],
      [e[0] - 0.024, 1.467, s * 0.162],
      [e[0] - 0.03, 1.498, s * 0.19],
      [e[0] - 0.032, 1.535, s * 0.2],
      [e[0] - 0.031, 1.562, s * 0.19],
      [e[0] - 0.03, 1.566, s * 0.172],
      [e[0] - 0.029, 1.551, s * 0.166],
    )
    grey.push(squashed(tube('moustache', m, [0.022, 0.03, 0.032, 0.029, 0.024, 0.019, 0.014, 0.011, 0.008, 0.006], 0.012), m[3]!, [1, 0, 0], 0.8))
  }
  // the beard: a carved mass over the jaw and the long chin under the lip, rising along the jaw into sideburns that
  // meet the hair in front of the ears, thinner toward the back
  const jawU = unionOf('jawU', [ellipsoid('face', [0.08, 1.51, 0], [0.13, 0.17, 0.128], 0), ...JAW()])
  const beardTop = (x: number, z: number) => 1.432 + 0.45 * Math.max(0, Math.abs(z) - 0.04) + 1.3 * Math.max(0, 0.075 - x)
  const baseR = region('beardR', [0.1, 1.4, 0], 0.26, (x, y, z) => Math.max(y - beardTop(x, z), -0.035 - x))
  const baseShell = grown(jawU, 0.016)
  grey.push({ ...baseShell, k: 0.012, dist: (x, y, z) => smax(baseShell.dist(x, y, z) + 0.007 * Math.max(0, Math.min(1, (0.06 - x) / 0.08)), baseR.dist(x, y, z), 0.014) })
  // (seven wavy locks hanging from it to a point, the middle one longest, each a chain of swelling lobes)
  const BEARD = fieldOf([grey[grey.length - 1]!])
  for (let i = 0; i < 7; i++) {
    const u = (i - 3) / 3
    const z0 = 0.084 * u
    const y0 = 1.392 + 0.05 * u * u
    const x0 = hit(BEARD, y0, z0, -0.012).p[0]
    const yEnd = 1.125 + 0.14 * u * u + 0.01 * Math.sin(i * 2.3)
    const pts: V3[] = []
    const radii: number[] = []
    for (let k = 0; k <= 9; k++) {
      const t = k / 9
      const wave = Math.sin(t * Math.PI * 2.4 + i * 1.7)
      pts.push([x0 + 0.052 * t - 0.022 * t * t + 0.008 * wave, y0 + (yEnd - y0) * t, z0 * (1 - 0.62 * t) + 0.018 * wave * t])
      radii.push((0.027 + 0.005 * Math.cos(t * Math.PI * 4.6 + i)) * (1 - 0.6 * t ** 2))
    }
    grey.push(squashed(tube('lock', pts, radii, 0.007), pts[4]!, [1, 0, 0], 0.76))
  }
  K.rigid('eGrey', big(lean(meshOf(grey, { h: 0.0036 }), 0.0042)))

  // ── grey hair round the back and sides, under the basin, flaring out in tufts over the ears ──
  const skull = unionOf('skull', CRANIUM())
  const hairR = region('hairR', [0, 1.6, 0], 0.32, (x, y, z) => {
    const side = Math.min(1, Math.max(0, (Math.abs(z) - 0.08) / 0.05))
    const front = -0.015 + Math.max(0, y - 1.555) * 1.0 * side
    const th = Math.atan2(z, -x)
    const bottom = 1.43 + 0.03 * (1 - Math.abs(Math.cos(th * 3.5))) + 0.07 * Math.max(0, Math.abs(th) - 1.2)
    return Math.max(bottom - y, x - front)
  })
  const shell = grown(skull, 0.016)
  const hairParts: Part[] = []
  const bushed = () => {
    const f = fieldOf([shell, ...hairParts])
    return { ...shell, br: shell.br + 0.05, dist: (x: number, y: number, z: number) => smax(f(x, y, z), hairR.dist(x, y, z), 0.012) }
  }
  // (fuller over the ears, where it bushes out from under the basin; the carved locks run down it)
  for (const s of SIDES) hairParts.push(ellipsoid('bush', [-0.06, 1.635, s * 0.158], [0.11, 0.055, 0.05], 0.05))
  // (all of it under the basin's brim, with room for the basin to wobble)
  const hairU = fieldOf([bushed()])
  const hair: Part = { name: 'hair', k: 0, bc: [-0.02, 1.6, 0], br: 0.36, info: NO_INFO, dist: (x, y, z) => smax(hairU(x, y, z), basinLocal(x, y, z).y + 0.018, 0.006) }
  // (carved in long locks running down the back and sides, waving a little)
  const grooves = (x: number, y: number, z: number) => {
    const th = Math.atan2(z, -x)
    return 0.0035 * (0.5 + 0.5 * Math.cos(th * 11 + 1.8 * Math.sin(y * 28)))
  }
  K.rigid('eHair', big(lean(meshOf([hair], { h: 0.0048, bumps: grooves }), 0.006)))
}

// ── Mambrino's basin, small, perched on top, and its plume ──────────────────────────────────────────────────────
function basin(K: Parameters<QuijoteHead['build']>[0], bone: string, plumeBone: string, plumePivot: V3) {
  const { bowlR, bowlH, brimR, holeR, notchR } = E_BASIN
  // the bowl: a lathe, bottom to top (faces outward): a beaded foot ring, the wall, the dome
  const prof: [number, number][] = [
    [bowlR - 0.003, -0.003],
    [bowlR + 0.006, 0.0],
    [bowlR + 0.007, 0.006],
    [bowlR + 0.001, 0.01],
    [bowlR, 0.022],
    [bowlR - 0.005, 0.044],
    [bowlR - 0.016, 0.063],
    [bowlR - 0.036, 0.077],
    [bowlR - 0.068, bowlH - 0.002],
    [0.0, bowlH],
  ]
  K.rigid('eBasin', new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 32).applyMatrix4(BM), bone)

  // the brim: a flat ring with the half-moon notch bitten out of its front
  const shape = new THREE.Shape()
  const a0 = Math.acos(1 - (notchR * notchR) / (2 * brimR * brimR))
  const N = 36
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
  const brim = new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1, curveSegments: 24 })
  brim.rotateX(-Math.PI / 2)
  brim.translate(0, -0.006, 0)
  brim.rotateY(E_BASIN.notchYaw)
  K.rigid('eBasin', brim.applyMatrix4(BM), bone)

  // the plume: a brass stalk through the dome (from the plume bone's pivot, inside the bowl, so it pivots in its hole
  // as the plume whips about), a knob, and three red feathers curling back
  const top = basinPt(0, bowlH + 0.05, 0)
  const len = Math.hypot(...sub(top, plumePivot))
  K.rigid('eStalk', placed(new THREE.CylinderGeometry(0.0065, 0.0085, len, 12), lerp3(plumePivot, top, 0.5), sub(top, plumePivot)), plumeBone)
  K.rigid('eStalk', new THREE.SphereGeometry(0.014, 14, 10).translate(...top), plumeBone)
  const feathers: Part[] = []
  const zAx = norm(sub(basinPt(0, 0, 1), basinPt(0, 0, 0)))
  // (a big ostrich feather rising and arching back to a fine point, two smaller ones fanning out beside it)
  {
    const L = (x: number, y: number) => basinPt(x, bowlH + 0.056 + y, 0)
    const pts = [L(0, 0), L(0.004, 0.06), L(-0.012, 0.114), L(-0.05, 0.152), L(-0.098, 0.162), L(-0.14, 0.146), L(-0.162, 0.118), L(-0.164, 0.096)]
    feathers.push(squashed(tube('feather', pts, [0.012, 0.026, 0.038, 0.04, 0.035, 0.025, 0.013, 0.003], 0.008), pts[3]!, zAx, 0.44))
  }
  K.rigid('ePlume', lean(meshOf(feathers, { h: 0.0042 }), 0.0052), plumeBone)
}

export const HEAD: QuijoteHead = {
  name: 'Piñata · papier-mâché mask',
  build(K, ctx) {
    mask(K)
    basin(K, ctx.hatBone, ctx.plumeBone, ctx.plumePivot)
  },
}
