// PROTOTYPE — throwaway look test (see ./index.ts): Don Quijote's head option B · Tallado. A carved and painted wooden
// Quixote, like the folk carvings sold in Guanajuato: the face cut in long, angular planes (a convex block of chisel
// planes cut out of a smooth long head, softened a little at the edges), a heavy carved brow over big deep-set painted
// eyes, a long straight ridge of a nose flowing out of the brow, high cheekbone planes with gentle dips under them, the
// moustache carved as two big upturned hooks of three strands each, and a long wavy beard in deep grooved locks to the
// chest. Grey hair in grooved locks round the back, all of it under the basin. Mambrino's basin carved in facets and
// painted silver-grey, with painted rivets and the half-moon notch. Paint (matte folk colours, the wood's grain
// showing through): ./b.paint.ts. Everything here is in the kit's coordinates (facing +x, y up); the stage stretches
// the figure [0.9, 1.12, 0.9], so the face is built a little wide and short. Node-safe: baked on the dev server.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import { NO_INFO, SIDES, add, cross, grown, lerp3, meshOf, norm, smax, sub, unionOf, within } from '../../../humano/body'
import type { QuijoteHead } from './types'

// ── numbers the paint (./b.paint.ts) reads ──────────────────────────────────────────────────────────────────────
export const B_EYE = { y: 1.553, z: 0.061, r: 0.037 }
/** the lids' edges, as a fraction of the eye's radius above (upper) and below (lower) its middle */
export const B_LIDS = { upper: 0.3, lower: -0.56 }
/** the basin: its base centre (= the hat bone's pivot), tilt (XYZ Euler), bowl and brim radii, the notch */
export const B_BASIN = { c: [0.03, 1.68, 0] as V3, tilt: [-0.09, 0, 0.2] as V3, bowlR: 0.158, bowlH: 0.128, brimR: 0.265, holeR: 0.07, notchR: 0.1, notchYaw: 0.3, segs: 22 }
/** the long beard: from the jaw (top) to its point (bottom); its centre and half-width by t (0 at the top … 1 at the point) */
export const B_BEARD = { top: 1.4, bottom: 1.07 }
export const beardT = (y: number) => Math.min(1, Math.max(0, (B_BEARD.top - y) / (B_BEARD.top - B_BEARD.bottom)))
export const beardXc = (t: number) => 0.168 + 0.05 * t + 0.01 * Math.sin(t * Math.PI * 2.2)
/** the beard's sideways S-curve, and how far and how often its locks wave */
export const WAVE = { z: 0.022, lock: 0.28, freq: 34 }
export const beardZc = (t: number) => WAVE.z * (Math.sin(t * Math.PI * 1.7 + 0.4) - Math.sin(0.4))
export const BEARD_W = [0.014, 0.084] as const
export const beardW = (t: number) => BEARD_W[0] + BEARD_W[1] * (1 - Math.pow(t, 1.5))
export const beardD = (t: number) => (0.043 - 0.02 * t) * (1 + 0.07 * Math.sin(t * Math.PI * 6))
/** the locks across the beard: 1 on a lock's crest … 0 in the groove between two */
export const LOCKS = 2.5
export function lockCrest(y: number, z: number) {
  const t = beardT(y)
  const u = ((z - beardZc(t)) / beardW(t)) * LOCKS + WAVE.lock * Math.sin(y * WAVE.freq)
  return Math.sqrt(Math.abs(Math.cos(Math.PI * u)))
}
/** the hair's locks round the back of the head: grooves by the angle round it (0 at the back), waving down */
export const HAIR_LOCKS = 7
export function hairCrest(x: number, y: number, z: number) {
  const th = Math.atan2(z, -x + 0.02)
  const u = (th * HAIR_LOCKS) / Math.PI + 0.12 * Math.sin(y * 55)
  return Math.sqrt(Math.abs(Math.cos(Math.PI * u)))
}

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const perpTo = (hint: V3, axis: V3) => norm(sub(hint, scale(axis, dot(hint, axis))))
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number, k = 0): Part {
  return { name, k, bc, br, dist, info: NO_INFO }
}
/** thinned a little harder than Kit's own pass, for the grooved carving (the grooves are painted too) */
function lean(geo: THREE.BufferGeometry, error: number) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.8 } })
  geo.dispose()
  return out
}
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}

export function basinMatrix() {
  return new THREE.Matrix4().compose(new THREE.Vector3(...B_BASIN.c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...B_BASIN.tilt)), new THREE.Vector3(1, 1, 1))
}
const BASIN_INV = basinMatrix().invert()
const bv = new THREE.Vector3()
/** a point in the basin's own frame (y up its axis from the brim) */
const basinLocal = (x: number, y: number, z: number) => bv.set(x, y, z).applyMatrix4(BASIN_INV)
/** negative where the head may stay: below the brim, or inside the bowl a little in from its wall */
function keepInBasin(x: number, y: number, z: number) {
  const q = basinLocal(x, y, z)
  const h = B_BASIN.bowlH - 0.014
  const rin = (B_BASIN.bowlR - 0.014) * Math.sqrt(Math.max(0, 1 - (Math.max(0, q.y) / h) ** 2))
  return Math.min(q.y + 0.004, Math.hypot(q.x, q.z) - rin)
}

// ── the carved head ──────────────────────────────────────────────────────────────────────────────────────────────
/** the smooth long head the planes are cut from: a narrow cranium, a long face, a strong chin, high cheekbones */
const SKULL = () => [ellipsoid('skull', [0.02, 1.566, 0], [0.142, 0.158, 0.13], 0), ellipsoid('occiput', [-0.035, 1.56, 0], [0.136, 0.14, 0.13], 0.05)]
const JAW = () => [
  ellipsoid('face', [0.075, 1.47, 0], [0.098, 0.13, 0.094], 0.06),
  ...SIDES.map((s) => ellipsoid('jawAngle', [0.03, 1.415, s * 0.078], [0.046, 0.04, 0.034], 0.04)),
  ellipsoid('chin', [0.135, 1.345, 0], [0.042, 0.046, 0.05], 0.04),
]
const CHEEKBONES = () => SIDES.map((s) => ellipsoid('cheekbone', [0.118, 1.515, s * 0.083], [0.042, 0.028, 0.036], 0.03))

/**
 * The chisel planes (normal, a point on the plane): the forehead, the temples, the cheekbones' front and side planes,
 * the hollow of the lower cheek running in toward the chin, the jaw's sides, the chin's front and underside
 */
function plane(n: V3, p: V3): [V3, V3] {
  return [norm(n), p]
}
const PLANES: [V3, V3][] = [
  plane([0.96, 0.27, 0], [0.164, 1.63, 0]),
  ...SIDES.flatMap((s) => [
    plane([0.5, 0.25, s * 0.83], [0.11, 1.63, s * 0.09]),
    plane([0.8, -0.05, s * 0.6], [0.145, 1.51, s * 0.066]),
    plane([0.3, 0.0, s * 0.95], [0.06, 1.5, s * 0.118]),
    plane([0.62, -0.26, s * 0.74], [0.125, 1.43, s * 0.058]),
    plane([0.08, -0.3, s * 0.95], [0.04, 1.4, s * 0.085]),
  ]),
  // the crease from the nose's wing down past the moustache
  ...SIDES.map((s) => plane([0.72, -0.1, s * 0.69], [0.186, 1.45, s * 0.03])),
  plane([0.97, -0.24, 0], [0.176, 1.35, 0]),
  plane([0.42, -0.9, 0], [0.135, 1.31, 0]),
]
const FACET_K = 0.0045

function carvedCore(): Part {
  const smooth = unionOf('smooth', [...SKULL(), ...JAW(), ...CHEEKBONES()])
  return {
    ...smooth,
    k: 0,
    dist(x, y, z) {
      let d = smooth.dist(x, y, z)
      for (const [n, p] of PLANES) d = smax(d, (x - p[0]) * n[0] + (y - p[1]) * n[1] + (z - p[2]) * n[2], FACET_K)
      return d
    },
  }
}

/** the heavy carved brow ridge over the sockets */
const BROW = (): Part => {
  const t = tube(
    'browRidge',
    [
      [0.118, 1.596, -0.118],
      [0.156, 1.604, -0.062],
      [0.168, 1.6, 0],
      [0.156, 1.604, 0.062],
      [0.118, 1.596, 0.118],
    ],
    [0.018, 0.024, 0.02, 0.024, 0.018],
    0.03,
  )
  // cut flat underneath: a carved shelf over the sockets
  const n = norm([0.25, -0.97, 0])
  return { ...t, dist: (x, y, z) => smax(t.dist(x, y, z), (x - 0.16) * n[0] + (y - 1.589) * n[1], 0.004) }
}

/** the nose: a long straight ridge from the brow to the tip, its sides cut as two planes, the underside running back */
const NOSE_ROOT: V3 = [0.166, 1.596, 0]
const NOSE_TIP: V3 = [0.258, 1.462, 0]
function nose(): Part[] {
  const a = norm(sub(NOSE_TIP, NOSE_ROOT))
  const f: V3 = [-a[1], a[0], 0]
  const L = Math.hypot(...sub(NOSE_TIP, NOSE_ROOT))
  // the underside: from just under the tip back and up to the lip
  const under = norm([-0.3, -0.95, 0])
  const U0 = add(NOSE_TIP, [0, -0.004, 0])
  const wedge = region(
    'noseRidge',
    lerp3(NOSE_ROOT, NOSE_TIP, 0.5),
    L / 2 + 0.06,
    (x, y, z) => {
      const q: V3 = [x - NOSE_ROOT[0], y - NOSE_ROOT[1], z - NOSE_ROOT[2]]
      const u = dot(q, a)
      const v = dot(q, f)
      const rw = Math.hypot(z, 0.0045)
      const sides = 0.42 * v + 0.907 * rw - 0.004
      const bottom = dot(sub([x, y, z], U0), under)
      let d = smax(sides, bottom, 0.012)
      d = smax(d, -u - 0.02, 0.01)
      d = smax(d, -v - 0.07, 0.01)
      return d
    },
    0.022,
  )
  const tip = ellipsoid('noseTip', add(NOSE_TIP, [-0.009, -0.002, 0]), [0.011, 0.011, 0.011], 0.014)
  const wings = SIDES.map((s) => ellipsoid('noseWing', [0.212, 1.473, s * 0.017], [0.013, 0.0095, 0.01], 0.02))
  return [wedge, tip, ...wings]
}

export const B_FACE_FIELD = () => fieldOf([carvedCore(), BROW(), ...nose()])

export const HEAD: QuijoteHead = {
  name: 'Tallado · carved folk figure',
  build(K, ctx) {
    const PLAIN = B_FACE_FIELD()
    const onFace = (y: number, z: number, out = 0) => {
      const { p, n } = hitSurface(PLAIN, [0.6, y, z], [-1, 0, 0])
      return { p: add(p, n, out), n }
    }
    /** the face's surface round the head at height y, `deg` degrees from the front (+ to the figure's right) */
    const onFaceAt = (y: number, deg: number, out = 0) => {
      const a = (deg * Math.PI) / 180
      const { p, n } = hitSurface(PLAIN, [0.03 + 0.6 * Math.cos(a), y, 0.6 * Math.sin(a)], [-Math.cos(a), 0, -Math.sin(a)], 0.6)
      return { p: add(p, n, out), n }
    }
    const EYES = SIDES.map((s) => {
      const { p, n } = onFace(B_EYE.y, s * B_EYE.z)
      // (the socket faces a little more forward than the facet it's cut in, for a level gaze)
      const nn = norm([n[0] + 0.5, n[1] * 0.3, n[2]])
      return { s, p, n: nn, c: add(p, nn, -0.042) }
    })

    // ── the face: the carved block, the brow, the nose, a lower lip, the ears; sockets and dips carved out ──
    const core: Part[] = [carvedCore(), BROW(), ...nose()]
    core.push(ellipsoid('lip', [0.174, 1.392, 0], [0.014, 0.011, 0.026], 0.012))
    for (const s of SIDES) core.push(squashed(ellipsoid('ear', [0.0, 1.525, s * 0.128], [0.028, 0.048, 0.02], 0.015), [0.0, 1.525, s * 0.128], [0, 0, 1], 0.8))
    const holes: Part[] = []
    for (const e of EYES) {
      const a2 = perpTo([0, 1, 0], e.n)
      holes.push(ellipsoid('socket', e.p, [0.05, 0.03, 0.045], 0, [e.n, a2, cross(e.n, a2)]))
    }
    // an old man's gentle dips under the cheekbones
    for (const s of SIDES) holes.push(ellipsoid('dip', [0.148, 1.452, s * 0.084], [0.014, 0.03, 0.02], 0))
    for (const s of SIDES) holes.push(ellipsoid('cup', [0.008, 1.525, s * 0.142], [0.015, 0.031, 0.009], 0))
    // nothing of the head above the brim outside the basin's bowl
    holes.push(region('outsideBasin', B_BASIN.c, 0.5, (x, y, z) => -keepInBasin(x, y, z)))
    K.rigid('bMask', lean(meshOf(core, { h: 0.0048, holes, holeK: 0.014 }), 0.0036))

    // carved lids wrapping the eyeballs: a heavy upper lid, a thin lower one
    const lids: Part[] = []
    for (const e of EYES) {
      const u = perpTo([0, 1, 0], e.n)
      const R = B_EYE.r
      const rel = (x: number, y: number, z: number): V3 => [x - e.c[0], y - e.c[1], z - e.c[2]]
      const shell = region('lidShell', e.c, R + 0.02, (x, y, z) => {
        const d = Math.hypot(...rel(x, y, z))
        return Math.max(d - (R + 0.0075), R + 0.001 - d)
      })
      const front = (q: V3) => -0.25 * R - dot(q, e.n)
      lids.push(within(shell, region('upper', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(B_LIDS.upper * R - dot(q, u), front(q)) })))
      lids.push(within(shell, region('lower', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(dot(q, u) - B_LIDS.lower * R, front(q)) })))
    }
    K.rigid('bLid', lean(meshOf(lids, { h: 0.0042 }), 0.0026))
    for (const e of EYES) K.rigid('bEye', placed(new THREE.SphereGeometry(B_EYE.r, 18, 12), e.c))

    // ── the grey carving: brows, moustache hooks, the long beard in locks ──
    const grey: Part[] = []
    for (const s of SIDES) {
      // heavy brows, a carved block on the brow ridge, near level, dipping a little to the nose
      const bp = ([[1.607, 0.02], [1.614, 0.048], [1.614, 0.078], [1.604, 0.104], [1.59, 0.118]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.006).p)
      grey.push(squashed(tube('brow', bp, [0.011, 0.016, 0.016, 0.012, 0.006], 0.01), bp[2]!, [0, 1, 0], 0.7))
    }
    K.rigid('bBrow', meshOf(grey, { h: 0.0034 }))

    // the moustache: two big hooks, each three carved strands lying on the face, from under the nose out along the lip
    // and curling up over the cheeks at the ends
    const stache: Part[] = []
    for (const s of SIDES) {
      // (y, the angle round the head from the front in degrees, how far out from the face)
      const path = ([
        [1.437, 2, 0.012],
        [1.434, 12, 0.014],
        [1.43, 22, 0.014],
        [1.43, 33, 0.013],
        [1.44, 44, 0.012],
        [1.462, 52, 0.011],
        [1.49, 56, 0.01],
        [1.512, 54, 0.008],
        [1.522, 48, 0.006],
      ] as [number, number, number][]).map(([y, deg, out]) => onFaceAt(y, s * deg, out))
      const radii = [0.015, 0.021, 0.022, 0.02, 0.017, 0.014, 0.011, 0.008, 0.004]
      for (const [off, rs] of [
        [0.011, 0.78],
        [0.0, 1.0],
        [-0.011, 0.84],
      ] as [number, number][]) {
        // side by side across the hook (in the face's surface), gathering toward the tip
        const pts = path.map(({ p, n }, i) => {
          const a = path[Math.max(0, i - 1)]!.p
          const b = path[Math.min(path.length - 1, i + 1)]!.p
          const across = norm(cross(norm(sub(b, a)), n))
          const g = 1 - (i / (path.length - 1)) ** 1.5
          return add(p, across, off * g * s)
        })
        stache.push(tube('strand', pts, radii.map((r) => r * rs), 0.005))
      }
    }
    K.rigid('bStache', lean(meshOf(stache, { h: 0.0036 }), 0.003))

    // the beard: a carved mass over the jaw and chin under the lip, running down into the long wavy beard to the chest,
    // its locks cut as deep grooves
    const jawU = unionOf('jawU', JAW())
    const beardTop = (z: number) => 1.384 + 0.95 * Math.max(0, Math.abs(z) - 0.042) + 2 * Math.max(0, Math.abs(z) - 0.1)
    const baseR = region('beardR', [0.1, 1.4, 0], 0.22, (x, y, z) => Math.max(y - beardTop(z), -0.03 - x))
    const baseShell = grown(jawU, 0.016)
    const beardBase: Part = { ...baseShell, k: 0, dist: (x, y, z) => smax(baseShell.dist(x, y, z) + 0.012 * Math.max(0, Math.min(1, (0.0 - x) / 0.04)), baseR.dist(x, y, z), 0.014) }
    const hanging = region(
      'beardLong',
      [0.19, 1.24, 0],
      0.24,
      (x, y, z) => {
        const t = beardT(y)
        const d = beardD(t)
        const w = beardW(t)
        const e = Math.hypot((x - beardXc(t)) / d, (z - beardZc(t)) / w)
        let r = (e - 1) * Math.min(d, w)
        r = smax(r, y - 1.392, 0.02)
        r = smax(r, B_BEARD.bottom - 0.004 - y, 0.012)
        return r
      },
      0.03,
    )
    const grooves = (x: number, y: number, z: number) => 0.0065 * (1 - lockCrest(y, z)) * Math.min(1, Math.max(0, (x - 0.08) / 0.05))
    K.rigid('bBeard', lean(meshOf([beardBase, hanging], { h: 0.0042, bumps: grooves }), 0.0062))

    // ── the hair: grey, carved in grooved locks round the back and over the ears' tops, all under the basin ──
    const skull = unionOf('skull', SKULL())
    const hairR = region('hairR', [0, 1.55, 0], 0.3, (x, y, z) => {
      const side = Math.min(1, Math.max(0, (Math.abs(z) - 0.07) / 0.04))
      const front = -0.016 + Math.max(0, y - 1.53) * 0.9 * side
      const th = Math.atan2(z, -x)
      const ss = Math.min(1, Math.max(0, (Math.abs(th) - 1.26) / 0.18))
      const bottom = 1.37 + 0.028 * (1 - Math.abs(Math.cos(th * 3.5))) + 0.17 * ss * ss * (3 - 2 * ss)
      return Math.max(bottom - y, x - front)
    })
    const shell = grown(skull, 0.017)
    const hair: Part = { ...shell, dist: (x, y, z) => smax(smax(shell.dist(x, y, z), hairR.dist(x, y, z), 0.012), basinLocal(x, y, z).y + 0.02, 0.006) }
    K.rigid('bHair', lean(meshOf([hair], { h: 0.0058, bumps: (x, y, z) => 0.005 * (1 - hairCrest(x, y, z)) }), 0.007))

    // ── Mambrino's basin, carved in facets and painted ──
    basin(K, ctx.hatBone)
  },
}

function basin(K: Parameters<QuijoteHead['build']>[0], bone: string) {
  const { bowlR, bowlH, brimR, holeR, notchR, segs } = B_BASIN
  const M = basinMatrix()
  // the bowl: a lathe, bottom to top (faces outward), cut in flat facets like a knife-carved bowl
  const prof: [number, number][] = [
    [bowlR - 0.004, -0.004],
    [bowlR + 0.009, 0.0],
    [bowlR + 0.01, 0.012],
    [bowlR + 0.001, 0.018],
    [bowlR, 0.034],
    [bowlR - 0.01, 0.07],
    [bowlR - 0.03, 0.1],
    [bowlR - 0.064, 0.12],
    [0.0, bowlH],
  ]
  const bowl = new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    segs,
  ).toNonIndexed()
  bowl.computeVertexNormals()
  K.rigid('bHelmet', bowl.applyMatrix4(M), bone)

  // the brim: a flat ring with the half-moon notch bitten out of its front
  const shape = new THREE.Shape()
  const a0 = Math.acos(1 - (notchR * notchR) / (2 * brimR * brimR))
  const N = 44
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((2 * Math.PI - 2 * a0) * i) / N
    if (i === 0) shape.moveTo(brimR * Math.cos(a), brimR * Math.sin(a))
    else shape.lineTo(brimR * Math.cos(a), brimR * Math.sin(a))
  }
  const phi1 = Math.atan2(-brimR * Math.sin(a0), brimR * Math.cos(a0) - brimR)
  const phi2 = Math.atan2(brimR * Math.sin(a0), brimR * Math.cos(a0) - brimR) - 2 * Math.PI
  for (let i = 1; i < 16; i++) {
    const ph = phi1 + ((phi2 - phi1) * i) / 16
    shape.lineTo(brimR + notchR * Math.cos(ph), notchR * Math.sin(ph))
  }
  shape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 0, holeR, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const brim = new THREE.ExtrudeGeometry(shape, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.005, bevelSegments: 1, curveSegments: 40 })
  brim.rotateX(-Math.PI / 2)
  brim.translate(0, -0.008, 0)
  brim.rotateY(B_BASIN.notchYaw)
  K.rigid('bHelmet', brim.applyMatrix4(M), bone)
}
