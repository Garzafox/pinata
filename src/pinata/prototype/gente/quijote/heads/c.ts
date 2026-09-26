// PROTOTYPE — throwaway look test (see ./index.ts): Don Quijote's head option C · Doré — the illustrated knight.
// No basin: a big soft felt hat with a wide curved brim (curling up on his left, drooping a little at the front, a
// soft upturned lip all round), a tall rounded crown with a crease on top, a faded red band and a long off-white
// plume sweeping back from the band. Under it a gaunt, long, aristocratic face: a high forehead, prominent
// cheekbones over gentle dips, a long straight nose grown out of the brow, big deep-set eyes under heavy lids,
// sorrowful brows (the Knight of the Sorrowful Countenance), a heavy upturned moustache hiding a thin mouth, and a
// long wild wavy beard to the chest in solid locks converging to a point. Grey hair falls in locks at the nape,
// all of it under the hat. Modelled where it sits (no lowering); the hat rides ctx.hatBone, the plume ctx.plumeBone.
// Materials: ./c.paint.ts. Node-safe.
import * as THREE from 'three'
import { type Kit, NO_INFO, SIDES, add, cross, grown, lerp3, meshOf, norm, smax, sub, unionOf, within } from '../../../humano/body'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../../paper/sdf'
import { simplifyMesh } from '../../../paper/simplify'
import type { QuijoteHead } from './types'

// ── numbers the paint (./c.paint.ts) reads ───────────────────────────────────────────────────────────────────────
export const EYE_Y = 1.545
export const EYE_Z = 0.062
export const EYE_R = 0.037
/** the carved lids' edges, as a fraction of the eye's radius above (upper) and below (lower) its middle */
export const LIDS = { upper: 0.3, lower: -0.56 }
export const NOSE_TIP: V3 = [0.25, 1.447, 0]
/**
 * The hat: its origin (the crown's base centre, at the brim), its tilt (XYZ Euler: a little back, his right side
 * lower), the crown's radius at the band, the oval (x, z scale), the brim's width (arc length from the crown), the
 * crown's height
 */
export const HAT = { o: [0.03, 1.672, 0] as V3, tilt: [0.045, 0, 0.06] as V3, rc: 0.16, sx: 1.05, sz: 0.95, brim: 0.19, h: 0.2 }
export function hatMatrix() {
  return new THREE.Matrix4().compose(new THREE.Vector3(...HAT.o), new THREE.Quaternion().setFromEuler(new THREE.Euler(...HAT.tilt)), new THREE.Vector3(1, 1, 1))
}
const HAT_INV = hatMatrix().invert()
const hv = new THREE.Vector3()
const hatLocal = (x: number, y: number, z: number) => hv.set(x, y, z).applyMatrix4(HAT_INV)
const hatPt = (x: number, y: number, z: number): V3 => {
  const v = new THREE.Vector3(x, y, z).applyMatrix4(hatMatrix())
  return [v.x, v.y, v.z]
}
/** negative where a point of the head may stay: `clear` below the brim, or inside the crown `clear` in from its wall */
function underHat(x: number, y: number, z: number, clear: number) {
  const q = hatLocal(x, y, z)
  return Math.min(q.y + clear, Math.hypot(q.x / HAT.sx, q.z / HAT.sz) - (HAT.rc - clear))
}

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────────────────────
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s]
const perpTo = (hint: V3, axis: V3) => norm(sub(hint, scale(axis, dot(hint, axis))))
function region(name: string, bc: V3, br: number, dist: (x: number, y: number, z: number) => number, k = 0): Part {
  return { name, k, bc, br, dist, info: NO_INFO }
}
function placed(geo: THREE.BufferGeometry, c: V3) {
  return geo.translate(...c)
}
function lean(geo: THREE.BufferGeometry, error = 0.0045) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.8 } })
  geo.dispose()
  return out
}

// ── the face ─────────────────────────────────────────────────────────────────────────────────────────────────────
const TILT = 0.12
const tilted: [V3, V3, V3] = [
  [Math.cos(TILT), Math.sin(TILT), 0],
  [-Math.sin(TILT), Math.cos(TILT), 0],
  [0, 0, 1],
]
/** a tall narrow cranium, the back of the skull rounded to fill the crown */
const SKULL = () => [ellipsoid('head', [0.035, 1.54, 0], [0.146, 0.2, 0.138], 0, tilted), ellipsoid('occiput', [-0.035, 1.565, 0], [0.13, 0.15, 0.134], 0.05)]
/** a long narrow jaw, a defined chin */
const JAW = () => [
  ellipsoid('jaw', [0.078, 1.39, 0], [0.088, 0.1, 0.092], 0.06),
  ...SIDES.map((s) => ellipsoid('jawAngle', [0.03, 1.372, s * 0.079], [0.042, 0.034, 0.027], 0.04)),
  ellipsoid('chin', [0.138, 1.322, 0], [0.04, 0.046, 0.044], 0.04),
]
function faceCore(): Part[] {
  return [
    ...SKULL(),
    ...JAW(),
    // high, prominent cheekbones (the gaunt look), a straight brow ridge
    ...SIDES.map((s) => ellipsoid('cheekbone', [0.122, 1.5, s * 0.095], [0.044, 0.025, 0.047], 0.04)),
    tube('browridge', [[0.138, 1.59, -0.098], [0.168, 1.594, -0.04], [0.174, 1.594, 0], [0.168, 1.594, 0.04], [0.138, 1.59, 0.098]], [0.02, 0.024, 0.022, 0.024, 0.02], 0.03),
  ]
}
const PLAIN = fieldOf(faceCore())
const onFace = (y: number, z: number, out = 0) => {
  const { p, n } = hitSurface(PLAIN, [0.6, y, z], [-1, 0, 0])
  return { p: add(p, n, out), n }
}
/** each eye: where its socket opens, the way it faces, and the ball's centre set deep under the brow */
export const EYES = SIDES.map((s) => {
  const { p, n } = onFace(EYE_Y, s * EYE_Z)
  return { s, p, n, c: add(p, n, -0.043) }
})

function face(K: Kit) {
  const core = faceCore()
  // the nose: long, straight and narrow, the bridge running out of the brow ridge on a broad wedge blended wide into
  // the brow and cheeks, so it grows out of the face; a neat tip, the underside running back and up
  const ROOT: V3 = [0.176, 1.578, 0]
  const along = norm(sub(NOSE_TIP, ROOT))
  const fwd = norm(cross([0, 0, 1], along))
  core.push(ellipsoid('noseBase', add(lerp3(ROOT, NOSE_TIP, 0.45), fwd, -0.014), [0.07, 0.02, 0.023], 0.032, [along, fwd, [0, 0, 1]]))
  core.push(tube('bridge', [ROOT, lerp3(ROOT, NOSE_TIP, 0.5), NOSE_TIP], [0.012, 0.0125, 0.0088], 0.024))
  core.push(tube('septum', [NOSE_TIP, [0.228, 1.454, 0]], [0.0088, 0.008], 0.005))
  for (const s of SIDES) core.push(ellipsoid('wing', [0.222, 1.451, s * 0.016], [0.012, 0.009, 0.0095], 0.006))
  // big cupped ears
  for (const s of SIDES) core.push(ellipsoid('ear', [0.0, 1.5, s * 0.136], [0.032, 0.058, 0.022], 0.015))

  const holes: Part[] = []
  // deep sockets under the brow ridge for the big eyes
  for (const e of EYES) {
    const a2 = perpTo([0, 1, 0], e.n)
    holes.push(ellipsoid('socket', e.p, [0.054, 0.034, 0.047], 0, [e.n, a2, cross(e.n, a2)]))
  }
  // an old man's gentle dips under the cheekbones
  for (const s of SIDES) holes.push(ellipsoid('dip', [0.138, 1.432, s * 0.088], [0.015, 0.032, 0.02], 0))
  for (const s of SIDES) holes.push(ellipsoid('cup', [0.008, 1.5, s * 0.151], [0.018, 0.038, 0.011], 0))
  // nothing of the head outside the hat's crown above the brim
  holes.push(region('outsideHat', HAT.o, 0.5, (x, y, z) => -underHat(x, y, z, 0.008)))
  K.rigid('cMask', lean(meshOf(core, { h: 0.0048, holes, holeK: 0.016 }), 0.0035))

  // lids wrapping the eyeballs: a heavy upper lid, a thin lower one (the paint blinks under them)
  const lids: Part[] = []
  for (const e of EYES) {
    const u = perpTo([0, 1, 0], e.n)
    const R = EYE_R
    const rel = (x: number, y: number, z: number): V3 => [x - e.c[0], y - e.c[1], z - e.c[2]]
    const shell = region('lidShell', e.c, R + 0.02, (x, y, z) => {
      const d = Math.hypot(...rel(x, y, z))
      return Math.max(d - (R + 0.007), R + 0.001 - d)
    })
    const front = (q: V3) => -0.25 * R - dot(q, e.n)
    lids.push(within(shell, region('upper', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(LIDS.upper * R - dot(q, u), front(q)) })))
    lids.push(within(shell, region('lower', e.c, R + 0.02, (x, y, z) => { const q = rel(x, y, z); return Math.max(dot(q, u) - LIDS.lower * R, front(q)) })))
  }
  K.rigid('cLid', lean(meshOf(lids, { h: 0.0024 }), 0.0028))
  for (const e of EYES) K.rigid('cEye', placed(new THREE.SphereGeometry(EYE_R, 16, 11), e.c))
}

// ── hair, brows, moustache, beard ────────────────────────────────────────────────────────────────────────────────
function grey(K: Kit) {
  // the hair: a carved shell round the back and sides, over the temples, the ears bare, ending in a wavy edge at the
  // nape, and locks hanging from it that flick out; everything under the hat's brim (with room for it to wobble)
  const skull = unionOf('skull', SKULL())
  const hairR = region('hairR', [0, 1.55, 0], 0.3, (x, y, z) => {
    const side = clamp01((Math.abs(z) - 0.07) / 0.04)
    const front = -0.022 + Math.max(0, y - 1.555) * 1.5 * side
    const th = Math.atan2(z, -x)
    const bottom = 1.39 + 0.02 * (1 - Math.abs(Math.cos(th * 4.5))) + 0.1 * Math.max(0, Math.abs(th) - 1.15)
    return Math.max(bottom - y, x - front)
  })
  const shell = grown(skull, 0.013)
  const keep = (x: number, y: number, z: number) => underHat(x, y, z, 0.014)
  const hair: Part[] = [{ ...shell, dist: (x, y, z) => smax(shell.dist(x, y, z), hairR.dist(x, y, z), 0.012) }]
  const SF = fieldOf([shell])
  for (let i = 0; i < 13; i++) {
    const th = -1.6 + (3.2 * i) / 12 + 0.05 * Math.sin(i * 3.1)
    const out: V3 = [-Math.cos(th), 0, Math.sin(th)]
    const tan: V3 = [Math.sin(th), 0, Math.cos(th)]
    const y0 = 1.49 + 0.02 * Math.abs(Math.sin(th))
    const { p } = hitSurface(SF, [-0.02 + out[0] * 0.4, y0, out[2] * 0.4], [-out[0], 0, -out[2]])
    const L = 0.125 - 0.03 * Math.abs(Math.sin(th)) + 0.022 * Math.sin(i * 2.7)
    const pts: V3[] = []
    const radii: number[] = []
    for (let k = 0; k <= 6; k++) {
      const t = k / 6
      const wave = Math.sin(t * Math.PI * 1.6 + i * 1.3)
      pts.push(add(add(add(p, [0, -L * t, 0]), out, -0.006 + (0.04 + 0.03 * (i % 3 === 1 ? 1 : 0)) * t ** 2.5), tan, 0.012 * wave * t))
      radii.push((0.019 - 0.004 * Math.cos(t * Math.PI * 3 + i)) * (1 - 0.38 * t * t))
    }
    hair.push(squashed(tube('lock', pts, radii, 0.01), pts[3]!, out, 0.62))
  }
  const hairAll = unionOf('hair', hair)
  K.rigid('cHair', lean(meshOf([{ ...hairAll, dist: (x, y, z) => smax(hairAll.dist(x, y, z), keep(x, y, z), 0.006) }], { h: 0.006 }), 0.0095))

  const g: Part[] = []
  for (const s of SIDES) {
    // bushy brows, their inner ends raised a little (the sorrowful countenance), running down and out
    const bp = ([[1.617, 0.018], [1.617, 0.044], [1.609, 0.072], [1.597, 0.098], [1.583, 0.114]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.007).p)
    g.push(tube('brow', bp, [0.011, 0.015, 0.015, 0.012, 0.006], 0.01))
    // the moustache: heavy on the upper lip, sweeping out, then curling up high in a hook
    const m = ([[1.428, 0.006], [1.417, 0.03], [1.403, 0.055]] as [number, number][]).map(([y, z]) => onFace(y, s * z, 0.012).p)
    const e = m[2]!
    m.push(add(e, [-0.012, -0.002, s * 0.036]), add(e, [-0.028, 0.018, s * 0.072]), add(e, [-0.04, 0.05, s * 0.086]), add(e, [-0.046, 0.072, s * 0.074]), add(e, [-0.045, 0.074, s * 0.058]))
    g.push(tube('moustache', m, [0.017, 0.027, 0.028, 0.023, 0.017, 0.013, 0.009, 0.005], 0.012))
  }
  // the beard: a carved mass over the jaw and chin, rising to the sideburns, and wild wavy locks from it to the chest
  // (over the jaw and chin, its top edge rising a little along the jaw toward the ear, its back edge rounded off)
  const jawU = unionOf('jawU', JAW())
  const beardTop = (x: number, z: number) => 1.41 + 0.45 * Math.max(0, Math.abs(z) - 0.03) + 0.2 * Math.max(0, 0.09 - x)
  const baseR = region('beardR', [0.1, 1.38, 0], 0.2, (x, y, z) => smax(y - beardTop(x, z), 0.018 - x, 0.03))
  const baseShell = grown(jawU, 0.014)
  g.push({ ...baseShell, k: 0.012, dist: (x, y, z) => smax(baseShell.dist(x, y, z) + 0.007 * clamp01((0.06 - x) / 0.06), baseR.dist(x, y, z), 0.016) })
  // (nine locks, each a chain of swelling lobes waving side to side, converging to a point at the chest)
  for (let i = 0; i < 9; i++) {
    const u = (i - 4) / 4
    const z0 = 0.09 * u
    const y0 = 1.372 + 0.045 * u * u
    const x0 = onFace(y0, z0, 0.004).p[0]
    const L = 0.31 - 0.11 * u * u + 0.025 * Math.sin(i * 2.3)
    const pts: V3[] = []
    const radii: number[] = []
    for (let k = 0; k <= 9; k++) {
      const t = k / 9
      const wave = Math.sin(t * Math.PI * 2.4 + i * 1.7)
      pts.push([x0 + 0.055 * t + 0.014 * wave, y0 - L * t, z0 * (1 - 0.72 * t) + 0.028 * wave * t + 0.01 * Math.sign(u) * t ** 3])
      radii.push((0.028 + 0.004 * Math.cos(t * Math.PI * 4.4 + i)) * (1 - 0.6 * t * t))
    }
    g.push(squashed(tube('lock', pts, radii, 0.006), pts[4]!, [1, 0, 0], 0.72))
  }
  K.rigid('cGrey', lean(meshOf(g, { h: 0.0036 }), 0.0042))
}

// ── the hat ──────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * The felt hat as one closed surface of revolution, deformed round the axis: per angle a profile running bottom to top
 * (so the faces point out): the closed base under the crown, the brim's underside out to a rolled edge and back along
 * its top, the band standing out a little, the crown up to the top. The brim is a bent strip: its midline's angle
 * grows along it (curling up on his left, drooping at the front, a soft upturned lip all round), and its two faces
 * are offset from the midline, so a steep curl keeps its thickness.
 */
function hatGeometry(): THREE.BufferGeometry {
  const NA = 72
  const NS = 9
  const { rc, brim, h } = HAT
  const th0 = 0.008
  const rb = 0.0058
  const crown: [number, number][] = [
    [rc + 0.0045, 0.009],
    [rc + 0.0045, 0.04],
    [rc - 0.001, 0.046],
    [0.157, 0.075],
    [0.151, 0.105],
    [0.14, 0.133],
    [0.123, 0.158],
    [0.098, 0.178],
    [0.066, 0.192],
    [0.033, 0.198],
    [0, h],
  ]
  const profile = (a: number): [number, number][] => {
    const c = Math.cos(a)
    const s = Math.sin(a)
    const front = Math.max(0, c) ** 2
    const back = Math.max(0, -c) ** 2
    const left = Math.max(0, -s) ** 2
    const right = Math.max(0, s) ** 2
    const phi = (u: number) =>
      -0.05 + 0.35 * u * u + left * 1.6 * u ** 1.3 - front * (0.3 * u + 0.35 * u * u) + back * (0.1 * u + 0.25 * u * u) - right * 0.08 * u + 0.06 * Math.sin(3 * a + 0.7) * u * u
    const STEPS = 60
    const mids: { r: number; y: number; ph: number }[] = []
    let r = rc
    let y = 0
    for (let k = 0; k <= STEPS; k++) {
      const ph = phi(k / STEPS)
      mids.push({ r, y, ph })
      r += (Math.cos(ph) * brim) / STEPS
      y += (Math.sin(ph) * brim) / STEPS
    }
    const at = (u: number) => mids[Math.round(u * STEPS)]!
    const half = (u: number) => (th0 + (2 * rb - th0) * smooth(0.8, 1, u)) / 2
    const pts: [number, number][] = [
      [0, -0.004],
      [rc * 0.55, -0.004],
    ]
    for (let k = 0; k <= NS; k++) {
      const u = k / NS
      const m = at(u)
      pts.push([m.r + Math.sin(m.ph) * half(u), m.y - Math.cos(m.ph) * half(u)])
    }
    const e = at(1)
    for (const al of [-Math.PI / 4, 0, Math.PI / 4]) pts.push([e.r + (Math.cos(e.ph) * Math.cos(al) - Math.sin(e.ph) * Math.sin(al)) * rb, e.y + (Math.sin(e.ph) * Math.cos(al) + Math.cos(e.ph) * Math.sin(al)) * rb])
    for (let k = NS; k >= 0; k--) {
      const u = k / NS
      const m = at(u)
      pts.push([m.r - Math.sin(m.ph) * half(u), m.y + Math.cos(m.ph) * half(u)])
    }
    pts.push(...crown)
    return pts
  }
  // (x, y, z) in the hat's frame: the crown leaning back a little, a crease pressed along the top, the whole oval
  const place = (r: number, y: number, a: number): V3 => {
    let X = r * Math.cos(a)
    const Z = r * Math.sin(a)
    const hy = clamp01(y / h)
    X -= 0.018 * hy * hy
    const Y = y - 0.022 * Math.exp(-((Z / 0.045) ** 2)) * smooth(0.13, 0.195, y)
    return [X * HAT.sx, Y, Z * HAT.sz]
  }
  const profiles = Array.from({ length: NA }, (_, i) => profile((2 * Math.PI * i) / NA))
  const P = profiles[0]!.length
  const pos: number[] = []
  const M = hatMatrix()
  const v = new THREE.Vector3()
  const push = (p: V3) => {
    v.set(...p).applyMatrix4(M)
    pos.push(v.x, v.y, v.z)
    return pos.length / 3 - 1
  }
  const bottom = push(place(0, profiles[0]![0]![1], 0))
  const ring: number[][] = []
  for (let j = 1; j < P - 1; j++) ring.push(profiles.map((pr, i) => push(place(pr[j]![0], pr[j]![1], (2 * Math.PI * i) / NA))))
  const top = push(place(0, profiles[0]![P - 1]![1], 0))
  const idx: number[] = []
  const at = (j: number, i: number) => (j < 0 ? bottom : j >= ring.length ? top : ring[j]![(i + NA) % NA]!)
  for (let j = -1; j < ring.length; j++)
    for (let i = 0; i < NA; i++) {
      const a = at(j, i)
      const b = at(j, i + 1)
      const c = at(j + 1, i + 1)
      const d = at(j + 1, i)
      if (a !== d && d !== c) idx.push(a, d, c)
      if (a !== c && a !== b) idx.push(a, c, b)
    }
  // faces outward: the signed volume is positive (flip if not)
  let vol = 0
  for (let t = 0; t < idx.length; t += 3) {
    const [p, q, r] = [idx[t]!, idx[t + 1]!, idx[t + 2]!].map((k) => new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]))
    vol += p!.dot(q!.clone().cross(r!))
  }
  if (vol < 0) for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2]!, idx[t + 1]!]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}

/**
 * The plume: a big off-white ostrich plume tucked into the band on his left (its quill buried in the crown, so it
 * stays in when the plume bone swings it), rising behind the upturned brim and arching back over the crown to curl
 * down over the back brim. Carved like a toy's plume: a thick soft roll of slanted ribs (overlapping flattened
 * lobes, each laid across the plume at a slant), fullest in the middle, tapering to the quill and to a curled tip.
 */
function plume(): Part[] {
  const path: V3[] = [
    [0.06, 0.03, -0.1],
    [0.03, 0.045, -0.152],
    [0.0, 0.12, -0.165],
    [-0.04, 0.2, -0.15],
    [-0.1, 0.258, -0.115],
    [-0.18, 0.278, -0.08],
    [-0.26, 0.25, -0.05],
    [-0.315, 0.195, -0.03],
    [-0.34, 0.135, -0.02],
    [-0.325, 0.09, -0.018],
    [-0.295, 0.082, -0.022],
  ].map(([x, y, z]) => hatPt(x! * HAT.sx, y!, z! * HAT.sz))
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)))
  const ctr = hatPt(0, 0.06, 0)
  const quill: V3[] = []
  for (let k = 0; k <= 8; k++) quill.push(curve.getPoint((k / 8) * 0.25).toArray() as V3)
  const parts: Part[] = [tube('quill', quill, quill.map((_, k) => 0.0055 - 0.002 * (k / 8)), 0.004)]
  const N = 30
  for (let k = 0; k < N; k++) {
    const t = 0.12 + (0.86 * k) / (N - 1)
    const p = curve.getPoint(t).toArray() as V3
    const T = norm(curve.getTangent(t).toArray() as V3)
    const out = perpTo(norm(sub(p, ctr)), T)
    const W = norm(cross(T, out))
    const u = (t - 0.12) / 0.86
    const wid = (0.012 + 0.036 * Math.sin(Math.PI * Math.min(1, u * 0.88 + 0.1)) ** 0.7) * (1 + (k % 2 ? 0.16 : -0.1) * Math.min(1, u * 4))
    // (each rib slants back across the plume)
    const d = norm(add(scale(W, 0.85), T, -0.55))
    const n2 = norm(cross(out, d))
    parts.push(ellipsoid('rib', p, [wid * 1.05, 0.018, Math.min(0.012, wid * 0.36)], 0.01, [d, n2, out]))
  }
  return parts
}

export const HEAD: QuijoteHead = {
  name: 'Doré · felt hat, gaunt, wild beard',
  build(K, ctx) {
    face(K)
    grey(K)
    K.rigid('cHat', hatGeometry(), ctx.hatBone)
    K.rigid('cFeather', lean(meshOf(plume(), { h: 0.0038 }), 0.0065), ctx.plumeBone)
  },
}
