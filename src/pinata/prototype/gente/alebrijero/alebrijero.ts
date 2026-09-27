// PROTOTYPE — throwaway look test (see ../gente.ts): the Alebrijero, the garden's carver and builder. His mask is a
// carved copal-wood alebrije from Oaxaca (San Martín Tilcajete / Arrazola): a dragon-cat head with a snout and flared
// nostrils, big round eyes (painted, they glance and blink: see ./paint.ts), curled ram horns, a crest of flame fins
// down the back and a fanged grin, painted hot orange with Oaxacan dot-and-line bands round the sides, never on the
// face. The topper is a carved fiddlehead curl on a stalk. He wears a plaid work shirt with the sleeves rolled to the
// elbow, a canvas carpenter's apron (a pencil and wood shavings in its bib pocket), work trousers and ankle boots, a
// paliacate at the neck; a gouge in the right hand and a half-carved alebrije in the left. Built on the humans' body
// kit (../../humano/body.ts, docs/pinata-humans.md). Node-safe: baked on the dev server.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import {
  BELLY,
  CHEST,
  type Figure,
  HIPS,
  Kit,
  NO_INFO,
  SIDES,
  SIMPLIFY,
  TORSO,
  BONE_INDEX,
  add,
  both,
  cut,
  handFrame,
  joints,
  meshOf,
  norm,
  rbox,
  ringY,
  shoulders,
  side,
  sleeve,
  sleeveEnd,
  strands,
  sub,
  unionOf,
  within,
} from '../../humano/body'

// ── shapes ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** a torus about the axis n through c (a rolled cuff on a slanted arm) */
export function ringAt(name: string, c: V3, n: V3, R: number, r: number, k: number): Part {
  const [nx, ny, nz] = norm(n)
  return {
    name,
    k,
    bc: c,
    br: R + r,
    dist(x, y, z) {
      const dx = x - c[0]
      const dy = y - c[1]
      const dz = z - c[2]
      const a = dx * nx + dy * ny + dz * nz
      const rad = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - a * a))
      return Math.hypot(rad - R, a) - r
    },
    info: NO_INFO,
  }
}

/** a three.js primitive laid in place: axis y of the primitive → dir, centred at c */
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}

/** thin tubes kept as they are (Kit thins only meshes without uvs) */
function fine(paths: V3[][], r: number) {
  const g = strands(paths, r)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2))
  return g
}

/**
 * Thinned a little harder than Kit's own pass (SIMPLIFY, error 0.003) for the big smooth pieces, to keep the figure
 * near its ~30k triangle budget; all the patterns are painted per pixel, so they don't need the triangles.
 */
export function lean(geo: THREE.BufferGeometry, error = 0.0045, normal = 1.0) {
  const out = simplifyMesh(geo, { error, weights: { normal } })
  geo.dispose()
  return out
}

/** thin some of Kit's pieces further than its own pass */
function thinner(K: Kit, error: Record<string, number>) {
  for (const p of K.pieces) {
    const e = error[p.key]
    if (e === undefined || !p.geo.index || p.geo.attributes.uv) continue
    const out = simplifyMesh(p.geo, { ...SIMPLIFY, error: e })
    if (out !== p.geo) p.geo.dispose()
    p.geo = out
  }
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// ── the mask's measurements (./paint.ts paints from them) ────────────────────────────────────────────────────────
export const MASK = {
  /** the cranium */
  head: { c: [0.02, 1.55, 0] as V3, r: [0.16, 0.18, 0.165] as V3 },
  /** the snout's axis (x from, x to), its height, its tip radius */
  snout: { x0: 0.12, x1: 0.285, y: 1.44, tip: 0.064 },
  /** the grin: height at the middle, how much it curls up toward the corners (per rad about the snout axis) */
  grin: { y: 1.402, curl: 0.034, cx: 0.19, halfAngle: 1.05 },
  nostril: { c: [0.338, 1.482, 0.033] as V3, r: 0.013 },
  eyeR: 0.046,
  /** the topper's spiral: its plane's forward axis (u), the spiral's centre, the stalk's top */
  topper: { u: norm([Math.cos(0.7), 0, Math.sin(0.7)]), c: [0.0, 1.875, 0] as V3, R0: 0.075 },
}

/**
 * The mask is modelled at head size and then enlarged about a point near the crown (it hangs lower over the neck and
 * spreads wider, as the VP masks do). ./paint.ts undoes this to paint in the modelled coordinates.
 */
export const MASK_XF = { o: [0.03, 1.7, 0] as V3, s: 1.22 }
export function big(geo: THREE.BufferGeometry) {
  const { o, s } = MASK_XF
  return geo.translate(-o[0], -o[1], -o[2]).scale(s, s, s).translate(...o)
}

/** the mask's plain carved form (no holes): cranium, cheeks, snout, nostril bulbs */
export function maskCore(): Part[] {
  const { head, snout } = MASK
  return [
    ellipsoid('head', head.c, head.r, 0),
    ellipsoid('cheeks', [0.09, 1.455, 0], [0.12, 0.1, 0.155], 0.06),
    tube('snout', [[snout.x0, 1.465, 0], [0.22, 1.447, 0], [snout.x1, snout.y, 0]], [0.088, 0.072, snout.tip], 0.06),
    ...SIDES.map((s) => ellipsoid('nostril', [0.305, 1.47, s * 0.033], [0.036, 0.028, 0.03], 0.025)),
  ]
}
const PLAIN = fieldOf(maskCore())

/** each eye: where it sits on the mask and the way it faces (s = +1 the figure's right) */
export const EYES = SIDES.map((s) => {
  const { p, n } = hitSurface(PLAIN, [0.6, 1.588, s * 0.086], [-1, 0, 0])
  return { s, p, n, c: add(p, n, -0.008) }
})

/** the grin's line across the snout's front, curling up at the corners */
export function grinPath(): V3[] {
  const { grin } = MASK
  const out: V3[] = []
  for (let i = 0; i <= 14; i++) {
    const a = -grin.halfAngle + (2 * grin.halfAngle * i) / 14
    const y = grin.y + grin.curl * a * a
    const d: V3 = [Math.cos(a), 0, Math.sin(a)]
    const { p } = hitSurface(PLAIN, add([grin.cx, y, 0], d, 0.5), [-d[0], 0, -d[2]], 0.8)
    out.push(p)
  }
  return out
}

/** the crest: flame fins down the midline of the crown, from behind the topper's stalk to the back */
export function fins(): Part[] {
  const { c, r } = MASK.head
  const out: Part[] = []
  const specs: [number, number][] = [
    [66, 0.05],
    [104, 0.085],
    [122, 0.09],
    [140, 0.082],
    [158, 0.068],
    [176, 0.05],
  ]
  for (const [deg, L] of specs) {
    const a = (deg * Math.PI) / 180
    const P: V3 = [c[0] + r[0] * Math.cos(a), c[1] + r[1] * Math.sin(a), 0]
    const n = norm([Math.cos(a) / r[0], Math.sin(a) / r[1], 0])
    const t = norm([-r[0] * Math.sin(a), r[1] * Math.cos(a), 0])
    const at = (u: number, v: number) => add(add(P, n, u), t, v)
    const f = tube('fin', [at(-0.02, 0), at(0.4 * L, 0.12 * L), at(0.8 * L, 0.42 * L), at(L, 0.8 * L)], [0.036, 0.028, 0.015, 0.003].map((x) => x * (0.6 + 3.5 * L)), 0.01)
    out.push(squashed(f, at(0.4 * L, 0.2 * L), [0, 0, 1], 0.3))
  }
  return out
}

/** a ram's horn: from the crown's side it rises, curls back, down and forward round a point beside the head */
export function hornPath(s: number): { pts: V3[]; r: number[] } {
  const C: V3 = [-0.05, 1.64, 0]
  const pts: V3[] = [[0.0, 1.66, s * 0.09]]
  const r: number[] = [0.038]
  const N = 22
  const span = 1.45 * Math.PI
  for (let i = 0; i <= N; i++) {
    const f = i / N
    const phi = Math.PI / 3 + f * span
    const R = 0.1 * (1 - 0.62 * f)
    const z = s * (0.11 + 0.085 * smooth(0, 0.35, f) + 0.012 * f)
    pts.push([C[0] + R * Math.cos(phi), C[1] + R * Math.sin(phi), z])
    r.push(0.036 - 0.025 * Math.pow(f, 0.85))
  }
  return { pts, r }
}
export const HORN_C: V3 = [-0.05, 1.64, 0]

/** the topper: a stalk from the crown, curling over into a fiddlehead spiral */
export function topperPath(): { pts: V3[]; r: number[] } {
  const { u, c, R0 } = MASK.topper
  const pts: V3[] = [[0.01, 1.7, 0], [0.004, 1.79, 0]]
  const r: number[] = [0.022, 0.018]
  // the spiral's centre sits R0 ahead (along u) of the stalk's top
  const N = 30
  const span = 2.25 * Math.PI
  for (let i = 0; i <= N; i++) {
    const f = i / N
    const phi = Math.PI - f * span
    const R = R0 * (1 - 0.74 * f)
    pts.push(add([c[0] + u[0] * R0, c[1], c[2] + u[2] * R0], add(([u[0] * Math.cos(phi) * R, 0, u[2] * Math.cos(phi) * R] as V3), [0, Math.sin(phi) * R, 0])))
    r.push(0.019 - 0.009 * f)
  }
  return { pts, r }
}

// ── the props ────────────────────────────────────────────────────────────────────────────────────────────────────
/** the hand's frame at rest (see handFrame in ../../humano/body.ts) and where a held rod sits in the closed fist */
export function grip(s: number) {
  const { e1, e2, e3, c } = handFrame(s)
  return { e1, e2, e3, c, fist: add(add(c, e1, 0.034), e3, 0.024) }
}

/** the gouge in the right fist: its axis (grip → blade) along the knuckles, i.e. forward from the hanging hand */
export function gougeRest() {
  const g = grip(1)
  return { at: g.fist, axis: g.e2, up: sub([0, 0, 0], g.e1) as V3, tip: add(g.fist, g.e2, 0.128) }
}

/** the half-carved alebrije in the left hand: lying in the palm, its length along the knuckles */
export function blockRest() {
  const g = grip(-1)
  const c = add(add(g.c, g.e1, 0.022), g.e3, 0.06)
  return { c, x: g.e2, y: sub([0, 0, 0], g.e1) as V3, z: g.e3 }
}

function gouge(K: Kit) {
  const { at, axis } = gougeRest()
  const along = (d: number) => add(at, axis, d)
  // the handle: a turned profile, bottom (the butt) to top (the ferrule)
  const prof = [
    [0.0, -0.078],
    [0.009, -0.077],
    [0.0145, -0.07],
    [0.0165, -0.055],
    [0.0158, -0.01],
    [0.0135, 0.025],
    [0.0118, 0.036],
  ].map(([r, y]) => new THREE.Vector2(r!, y!))
  K.rigid('handle', placed(new THREE.LatheGeometry(prof, 20), at, axis), 'handR')
  K.rigid('steel', placed(new THREE.CylinderGeometry(0.0125, 0.0125, 0.012, 20), along(0.042), axis), 'handR')
  K.rigid('steel', placed(new THREE.CylinderGeometry(0.0048, 0.006, 0.05, 12), along(0.073), axis), 'handR')
  // the gouge's blade: an open half pipe, sharpened at the end
  const blade = new THREE.CylinderGeometry(0.0095, 0.0075, 0.03, 16, 1, true, -Math.PI / 2, Math.PI)
  K.rigid('steel', placed(blade, along(0.112), axis), 'handR')
}

function carving(K: Kit) {
  const { c, x, y, z } = blockRest()
  const P = (u: number, v: number, w: number): V3 => add(add(add(c, x, u), y, v), z, w)
  const axes: [V3, V3, V3] = [x, y, z]
  // the uncarved back half: a rough block; the front half already a little creature's head, ears up
  const parts: Part[] = [
    ellipsoid('block', P(-0.024, 0, 0), [0.05, 0.04, 0.036], 0, axes),
    rboxAxes('rough', P(-0.036, -0.003, 0), [0.04, 0.04, 0.036], 0.008, axes),
    ellipsoid('head', P(0.032, 0.01, 0), [0.04, 0.038, 0.034], 0.016, axes),
    ellipsoid('snout', P(0.066, 0.002, 0), [0.024, 0.019, 0.021], 0.012, axes),
    ...[1, -1].map((w) => tube('ear', [P(0.026, 0.03, w * 0.016), P(0.016, 0.066, w * 0.026)], [0.012, 0.004], 0.008)),
  ]
  K.rigid('block', lean(meshOf(parts, { h: 0.0022 }), 0.0035), 'handL')
}

/** a rounded box in its own axes */
function rboxAxes(name: string, c: V3, half: V3, round: number, axes: [V3, V3, V3]): Part {
  const [hx, hy, hz] = [half[0] - round, half[1] - round, half[2] - round]
  return {
    name,
    k: 0.004,
    bc: c,
    br: Math.hypot(...half),
    dist(x, y, z) {
      const d: V3 = [x - c[0], y - c[1], z - c[2]]
      const l = axes.map((a) => Math.abs(d[0] * a[0] + d[1] * a[1] + d[2] * a[2]))
      const qx = l[0]! - hx
      const qy = l[1]! - hy
      const qz = l[2]! - hz
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round
    },
    info: NO_INFO,
  }
}

// ── the apron ────────────────────────────────────────────────────────────────────────────────────────────────────
/** the apron's skirt: the front of an elliptic sheet from the waist ties to just above the knee */
export const APRON = { top: 0.915, bottom: 0.47, cutX: 0.015 }
const apronA = (y: number) => 0.126 + 0.046 * clamp01((y - 0.46) / 0.45)
const apronB = (y: number) => 0.212 - 0.03 * clamp01((y - 0.46) / 0.45)

function apronSkirt(): Part {
  return {
    name: 'apron',
    k: 0,
    bc: [0.1, 0.69, 0],
    br: 0.33,
    dist(x, y, z) {
      const a = apronA(y)
      const b = apronB(y)
      const q = Math.hypot(x / a, z / b)
      const d = (q - 1) * a
      // rounded lower corners: the sheet's outline in (z, y)
      const cz = Math.abs(z) - (b * 0.93 - 0.05)
      const cy = APRON.bottom + 0.05 - y
      const corner = cz > 0 && cy > 0 ? Math.hypot(cz, cy) - 0.05 : Math.max(cz - 0.05, cy - 0.05)
      return Math.max(Math.abs(d) - 0.0052, y - APRON.top, APRON.bottom - y, APRON.cutX - x, corner)
    },
    info: NO_INFO,
  }
}

/**
 * The skirt's weights, by hand: the pelvis at the waist, and toward the hem more and more of the thigh under it (both
 * at the middle), so the sheet drapes over the stepping knee instead of the knee going through it.
 */
function apronWeights(geo: THREE.BufferGeometry) {
  const bones = { pelvis: BONE_INDEX.get('pelvis')!, R: BONE_INDEX.get('thighR')!, L: BONE_INDEX.get('thighL')! }
  const pos = geo.attributes.position as THREE.BufferAttribute
  const index = new Uint16Array(pos.count * 4)
  const weight = new Float32Array(pos.count * 4)
  for (let v = 0; v < pos.count; v++) {
    const y = pos.getY(v)
    const z = pos.getZ(v)
    const t = smooth(0.82, 0.56, y) * 0.92
    const r = 0.5 + 0.5 * (2 * smooth(-0.11, 0.11, z) - 1)
    index.set([bones.pelvis, bones.R, bones.L, 0], v * 4)
    weight.set([1 - t, t * r, t * (1 - r), 0], v * 4)
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
}

// ── the figure ───────────────────────────────────────────────────────────────────────────────────────────────────
export function buildAlebrijero(): Figure<string> {
  const K = new Kit()
  // skin only below the rolled sleeves (UNTIL, below)
  K.bareArms(0.07)
  K.neck()

  // the plaid work shirt, its sleeves on their own, rolled up to just past the elbow
  K.cloth('shirt', meshOf([CHEST(0.012), BELLY(0.01), ...shoulders(0.012)], { h: 0.0085 }), TORSO)
  const UNTIL = 0.07
  for (const s of SIDES) {
    const end = sleeveEnd(s, UNTIL)
    const roll = ringAt('roll', add(end.at, end.dir, -0.012), end.dir, 0.052, 0.017, 0.012)
    K.cloth('sleeve', meshOf([sleeve(s, UNTIL, [0.064, 0.056, 0.052]), roll], { h: 0.006 }), side(s, 'upperarm', 'forearm'))
  }

  // work trousers in one piece, turned up over the boots
  const waistTop = cut(BELLY(0.022), [0, 0.905, 0], [0, 1, 0])
  const trousers: Part[] = [HIPS(0.02), waistTop]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.0, 0.14, s * 0.1]], [0.08, 0.068, 0.074], 0.02), [0, 0.14, 0], [0, -1, 0]))
    trousers.push(ringY('cuff', [0.0, 0.152, s * 0.1], 0.071, 0.016, 0.01))
  }
  K.cloth('pants', lean(meshOf(trousers, { h: 0.0085 })), ['pelvis', 'spine', ...both('thigh', 'shin')])

  // leather ankle boots: a heel, a vamp, a broad round toe cap, a welt, a padded collar
  for (const s of SIDES) {
    const z = s * 0.1
    const boot: Part[] = [
      ellipsoid('heel', [-0.03, 0.052, z], [0.058, 0.052, 0.064], 0),
      ellipsoid('vamp', [0.05, 0.05, z], [0.1, 0.05, 0.07], 0.04),
      ellipsoid('toecap', [0.112, 0.048, z + s * 0.004], [0.064, 0.048, 0.078], 0.04),
      tube('shaft', [[0, 0.07, z], [0.0, 0.19, z]], [0.067, 0.066], 0.04),
      ringY('collar', [0.0, 0.19, z], 0.064, 0.012, 0.01),
      ellipsoid('welt', [0.04, 0.014, z], [0.152, 0.015, 0.084], 0.008),
    ]
    K.cloth('boot', lean(meshOf(boot, { h: 0.0065 })), side(s, 'shin', 'foot'))
  }

  // the carpenter's apron: a bib grown from the shirt's own union (shoulders too), straps over the shoulders, a
  // pocket on the bib; the skirt its own sheet in front of the legs
  const torsoCloth = (g: number) => unionOf('torsocloth', [CHEST(g), BELLY(g + 0.006), ...shoulders(g)])
  const bibRegion: Part = {
    name: 'bib',
    k: 0,
    bc: [0.12, 1.0, 0],
    br: 0.3,
    dist: (x, y, z) => Math.max(0.03 - x, y - 1.15, 0.86 - y, Math.abs(z) - (0.1 + 0.2 * Math.max(0, 1.1 - y))),
    info: NO_INFO,
  }
  const bib: Part[] = [within(torsoCloth(0.026), bibRegion)]
  for (const s of SIDES) bib.push(within(torsoCloth(0.03), rbox('strap', [-0.01, 1.1, s * 0.108], [0.2, 0.19, 0.019], 0.006, 0)))
  bib.push(within(torsoCloth(0.034), rbox('pocket', [0.15, 1.02, 0.028], [0.1, 0.048, 0.062], 0.012, 0)))
  K.cloth('apron', lean(meshOf(bib, { h: 0.0065 })), TORSO)

  const skirt = K.cloth('apron', lean(meshOf([apronSkirt()], { h: 0.005 })), ['pelvis', 'thighR', 'thighL'])
  apronWeights(skirt)

  // the apron's ties: a cord standing clear round the waist, over the skirt's top, tied in a bow at the back
  const band = ringY('tie', [0.025, 0.89, 0], 0.182, 0.012, 0, 0.9)
  const back: V3 = [-0.145, 0.888, 0]
  const ties: Part[] = [
    band,
    ellipsoid('knot', back, [0.02, 0.019, 0.022], 0.01),
    ...SIDES.map((s) => ellipsoid('loop', add(back, [-0.006, 0.012, s * 0.04]), [0.014, 0.026, 0.036], 0.01, [[1, 0, 0], norm([0, 1, s * 0.5]), norm([0, -s * 0.5, 1])])),
    ...SIDES.map((s) => squashed(tube('end', [add(back, [0, -0.01, s * 0.008]), add(back, [-0.012, -0.07, s * 0.022]), add(back, [-0.01, -0.13, s * 0.03])], [0.012, 0.012, 0.011], 0.008), add(back, [-0.01, -0.07, 0]), [1, 0, 0], 0.35)),
  ]
  K.cloth('strap', lean(meshOf(ties, { h: 0.0055 })), ['pelvis', 'spine'])

  // what's in the bib pocket: a carpenter's pencil and a few curls of wood shaving
  const pencilAt: V3 = [0.172, 1.07, 0.055]
  const pdir = norm([0.12, 1, 0.18])
  K.rigid('pencil', placed(new THREE.CylinderGeometry(0.0065, 0.0065, 0.1, 6), pencilAt, pdir), 'chest')
  K.rigid('lead', placed(new THREE.ConeGeometry(0.0065, 0.018, 6), add(pencilAt, pdir, 0.059), pdir), 'chest')
  const curls: V3[][] = []
  for (const [z0, lean, turns] of [
    [-0.01, -0.3, 2.2],
    [0.012, 0.15, 1.8],
    [-0.028, -0.6, 1.6],
  ] as [number, number, number][]) {
    const pts: V3[] = []
    for (let i = 0; i <= 24; i++) {
      const f = i / 24
      const a = f * turns * Math.PI * 2
      const R = 0.011 * (1 - 0.3 * f)
      pts.push([0.168 + R * Math.cos(a) * 0.7, 1.06 + f * 0.045, z0 + lean * f * 0.03 + R * Math.sin(a)])
    }
    curls.push(pts)
  }
  K.rigid('shaving', fine(curls, 0.0032), 'chest')

  // a red paliacate rolled round the neck, knotted in front, its two tips lying on the bib
  const scarf: Part[] = [
    ringY('roll', [0.012, 1.235, 0], 0.064, 0.02, 0.012, 0.95),
    ellipsoid('knot', [0.086, 1.212, 0], [0.022, 0.022, 0.026], 0.012),
    ...SIDES.map((s) =>
      squashed(tube('tip', [[0.095, 1.205, s * 0.012], [0.15, 1.17, s * 0.03], [0.172, 1.125, s * 0.036]], [0.014, 0.021, 0.006], 0.01), [0.15, 1.17, s * 0.03], [1, 0.35, 0], 0.38),
    ),
  ]
  K.cloth('scarf', lean(meshOf(scarf, { h: 0.0045 }), 0.0035), ['chest', 'neck'])

  // ── the mask ──
  const core = maskCore()
  // heavy brows over the eyes
  for (const s of SIDES) core.push(tube('brow', [[0.166, 1.652, s * 0.03], [0.156, 1.664, s * 0.088], [0.118, 1.642, s * 0.148]], [0.014, 0.019, 0.013], 0.03))
  const grin = grinPath()
  const holes: Part[] = [
    tube('grin', grin, grin.map((_, i) => 0.0125 - 0.004 * Math.abs(i / 7 - 1)), 0),
    ...SIDES.map((s) => ellipsoid('nostrilHole', [MASK.nostril.c[0], MASK.nostril.c[1], s * MASK.nostril.c[2]], [0.018, 0.012, 0.011], 0)),
  ]
  K.rigid('mask', big(lean(meshOf(core, { h: 0.0055, holes, holeK: 0.006 }), 0.0035, 1.8)))

  // the eyes: domed balls in yellow carved rims (painted pupils that glance and blink, see ./paint.ts)
  for (const e of EYES) {
    K.rigid('eye', big(new THREE.SphereGeometry(MASK.eyeR, 20, 12).translate(...e.c)))
    const ring = new THREE.TorusGeometry(0.05, 0.0085, 6, 28)
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...e.n)))
    ring.translate(...add(e.p, e.n, 0.004))
    K.rigid('rim', big(ring))
  }

  // fangs, spread: the upper pair at the grin's corners, the lower pair further in
  const teeth: Part[] = []
  for (const i of [2, 12]) {
    const p = grin[i]!
    teeth.push(tube('fang', [add(p, [0.004, 0.012, 0]), add(p, [0.012, -0.03, 0])], [0.0115, 0.0018], 0))
  }
  for (const i of [5, 9]) {
    const p = grin[i]!
    teeth.push(tube('lowfang', [add(p, [0.0, -0.014, 0]), add(p, [0.01, 0.012, 0])], [0.009, 0.0018], 0))
  }
  K.rigid('fang', big(meshOf(teeth, { h: 0.0025 })))

  // curled ram horns and a crest of flame fins
  K.rigid('horn', big(lean(meshOf(SIDES.map((s) => { const h = hornPath(s); return tube('horn', h.pts, h.r, 0.01) }), { h: 0.0045 }), 0.0045, 1.8)))
  K.rigid('fin', big(lean(meshOf(fins(), { h: 0.0035 }), 0.0045, 1.8)))

  // the topper: a carved fiddlehead curl on a stalk, and a bead at the curl's heart
  const tp = topperPath()
  const heart = tp.pts[tp.pts.length - 1]!
  K.rigid('topper', big(lean(meshOf([tube('curl', tp.pts, tp.r, 0.01), ellipsoid('bead', heart, [0.013, 0.013, 0.013], 0.006)], { h: 0.004 }), 0.0045, 1.8)))

  // ── the tools ──
  gouge(K)
  carving(K)

  // the skinned pieces Kit meshed on its own, thinned again (their weights ride along on the kept vertices)
  thinner(K, { skin: 0.0042, shirt: 0.0055, sleeve: 0.005 })
  return K.done('alebrijero')
}
