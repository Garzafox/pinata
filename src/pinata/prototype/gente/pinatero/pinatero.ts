// PROTOTYPE — throwaway look test (see ../gente.ts): the Piñatero, the piñata maker and the garden's host. His mask is
// his craft: a seven-point star piñata worn as the head — a round olla in glossy gold foil with a calm painted face
// (eyes that glance and blink, see ./paint.ts), seven tissue cones in seven colours, each with a fringed collar where
// it meets the pot and a tassel of streamers at its tip; the top point is the topper. From the front the points read
// as a five-point star (top, two up, two out), two more point back. A striped shirt with rolled sleeves, a canvas bib
// apron (a paste brush and scissors in its pocket, tied in a bow at the back), indigo trousers rolled at the shin,
// huaraches, and in his right hand the palo, a stick wrapped in a spiral of crepe paper with ribbons at its end.
// Node-safe: baked on the dev server (see ../../paper/bake.ts).
import * as THREE from 'three'
import { type Flap, type Rgb, seeded } from '../../paper/flaps'
import { simplifyMesh } from '../../paper/simplify'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import {
  type Figure,
  BELLY,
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
  fieldWith,
  grown,
  handFrame,
  hex,
  joints,
  legSkin,
  meshOf,
  neckHole,
  norm,
  rbox,
  ringY,
  shoulders,
  side,
  sleeve,
  sleeveEnd,
  unionOf,
  within,
} from '../../humano/body'

// ── the star ─────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * how far the whole star (the olla, its cones and fringes, all rigid on the head) sits below where it was first
 * built, so the chin ruff comes down close to the collar and little bare neck shows (the user: "the neck looks a bit
 * too long"); paint.ts measures the face from the olla's first place, shifted by this
 */
export const MASK_DROP = 0.04
/** the olla: the clay pot at the piñata's heart, under gold foil */
export const OLLA: V3 = [0.03, 1.5 - MASK_DROP, 0]
export const OLLA_R = 0.168

export interface Cone {
  dir: V3
  /** from the olla's centre to the tip */
  len: number
  color: string
  /** its fringe collar */
  fringe: string
}
const dirOf = (up: number, back: number, side: number): V3 => norm([-back, up, side])
const deg = Math.PI / 180
/** top, two up, two out (the star seen from the front), two back */
export const CONES: Cone[] = [
  { dir: dirOf(1, 0.04, 0), len: 0.47, color: '#ff2f8e', fringe: '#ffc62a' },
  { dir: dirOf(Math.cos(52 * deg), 0.2, Math.sin(52 * deg)), len: 0.4, color: '#17bfc8', fringe: '#ff5aa5' },
  { dir: dirOf(Math.cos(52 * deg), 0.2, -Math.sin(52 * deg)), len: 0.4, color: '#ff7a14', fringe: '#35c7d0' },
  { dir: dirOf(Math.cos(100 * deg), 0.16, Math.sin(100 * deg)), len: 0.345, color: '#ffd21c', fringe: '#8d44d6' },
  { dir: dirOf(Math.cos(100 * deg), 0.16, -Math.sin(100 * deg)), len: 0.345, color: '#43c03c', fringe: '#ffd21c' },
  { dir: dirOf(0.42, 1, 0.5), len: 0.38, color: '#8d44d6', fringe: '#6fd35a' },
  { dir: dirOf(0.42, 1, -0.5), len: 0.38, color: '#ec3340', fringe: '#fff4d8' },
]
export const CONE_START = 0.1
export const CONE_R0 = 0.078
export const CONE_TIP = 0.011
const coneR = (c: Cone, d: number) => CONE_R0 + ((CONE_TIP - CONE_R0) * (d - CONE_START)) / (c.len - CONE_START)
const conePart = (c: Cone): Part => tube('cone', [add(OLLA, c.dir, CONE_START), add(OLLA, c.dir, c.len)], [CONE_R0, CONE_TIP], 0)
/** two axes across a direction */
export function across(d: V3): [V3, V3] {
  const ref: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const u = norm(cross(d, ref))
  return [u, norm(cross(d, u))]
}

// ── the palo, in the right fist ──────────────────────────────────────────────────────────────────────────────────
const HAND = handFrame(1)
/** where the fist closes round it, and the way it runs (mostly along the thumb, dipping a little toward the fingers) */
export const PALO_GRIP: V3 = add(add(HAND.c, HAND.e1, 0.006), HAND.e3, 0.04)
export const PALO_AXIS: V3 = norm(add(HAND.e2, HAND.e1, 0.62))
export const PALO_BACK = 0.1
export const PALO_LEN = 0.78

// ── ribbons: thin strips of crepe paper along a path, coloured per vertex ─────────────────────────────────────────
export interface Ribbon {
  pts: V3[]
  width: number
  color: Rgb
  /** turns about its own length, start to end (rad) */
  twist: number
  /** the width's direction at the start */
  across: V3
}
export function ribbons(list: Ribbon[]): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const N = 10
  for (const r of list) {
    const curve = new THREE.CatmullRomCurve3(r.pts.map((p) => new THREE.Vector3(...p)))
    const base = pos.length / 3
    const w = new THREE.Vector3(...r.across)
    const q = new THREE.Quaternion()
    for (let i = 0; i <= N; i++) {
      const s = i / N
      const p = curve.getPoint(s)
      const t = curve.getTangent(s)
      // the width stays across the path, turning about it
      const wi = w.clone().addScaledVector(t, -w.dot(t)).normalize()
      q.setFromAxisAngle(t, r.twist * s)
      wi.applyQuaternion(q)
      // tapered a little at the free end, like a cut strip
      const half = (r.width / 2) * (1 - 0.25 * s)
      for (const k of [-1, 1]) {
        pos.push(p.x + wi.x * half * k, p.y + wi.y * half * k, p.z + wi.z * half * k)
        const v = 0.92 + 0.1 * s
        col.push(((r.color[0] / 255) * v) ** 2.2, ((r.color[1] / 255) * v) ** 2.2, ((r.color[2] / 255) * v) ** 2.2)
        uv.push(s, (k + 1) / 2)
      }
      if (i < N) {
        const a = base + i * 2
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  // a uv, so Kit leaves the strips as they are (it thins meshed pieces only)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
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

/** a three.js primitive stood along `dir` (its own +y) at `at` */
export function placed(geo: THREE.BufferGeometry, at: V3, dir: V3): THREE.BufferGeometry {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()))
  geo.translate(...at)
  return geo
}

export function buildPinatero(): Figure<string> {
  const K = new Kit()
  // skin only where it shows: below the rolled sleeves (SLEEVE_UNTIL, below) and the trouser hems
  lean(K, 0.0035, () => {
    K.bareArms(-0.12)
    K.bareLegs(0.2)
  })
  lean(K, 0.006, () => K.neck())

  // ── huaraches: a leather sole, woven straps on the foot's own surface ──
  for (const s of SIDES) {
    const z = s * 0.1
    const foot = unionOf('foot', legSkin(s))
    const band = (name: string, c: V3, half: V3) => within(grown(foot, 0.0038), rbox(name, c, half, 0.002, 0))
    const sandal: Part[] = [
      ellipsoid('sole', [0.05, 0.006, z + s * 0.002], [0.13, 0.009, 0.064], 0),
      band('toeStrap', [0.092, 0.05, z], [0.007, 0.045, 0.08]),
      band('instepStrap', [0.042, 0.04, z], [0.007, 0.036, 0.08]),
      band('ankleStrap', [0, 0.078, z], [0.08, 0.006, 0.08]),
    ]
    lean(K, 0.0045, () => K.cloth('sole', meshOf(sandal, { h: 0.0052 }), side(s, 'foot', 'toes')))
  }

  // ── the shirt: bold stripes, a rolled crew collar, sleeves rolled above the elbow ──
  const G = 0.014
  const shirt: Part[] = [CHEST(G), BELLY(G), ...shoulders(G), ringY('collar', [0.012, 1.236, 0], 0.058, 0.016, 0.012, 0.95)]
  lean(K, 0.007, () => K.cloth('shirt', meshOf(shirt, { h: 0.0085, holes: [neckHole(1.27, 0.062)] }), TORSO))
  const SLEEVE_UNTIL = -0.12
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, SLEEVE_UNTIL)
    // the roll: a thick band at the hem, a little proud of the sleeve
    const roll = tube('roll', [add(at, dir, -0.032), add(at, dir, 0.004)], [0.064, 0.062], 0.008)
    lean(K, 0.005, () => K.cloth('sleeve', meshOf([sleeve(s, SLEEVE_UNTIL, [0.061, 0.056, 0.055]), roll], { h: 0.006 }), side(s, 'upperarm', 'forearm')))
  }

  // ── indigo trousers in one piece, rolled at mid-shin ──
  const trousers: Part[] = [HIPS(0.018)]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.002, 0.2, s * 0.1]], [0.08, 0.064, 0.066], 0.02), [0, 0.2, 0], [0, -1, 0]))
    trousers.push(ringY('cuff', [0.002, 0.212, s * 0.1], 0.064, 0.016, 0.012))
  }
  lean(K, 0.007, () => K.cloth('pants', meshOf(trousers, { h: 0.0085 }), ['pelvis', ...both('thigh', 'shin')]))

  // ── the canvas apron: a bib on the shirt (grown from the same union, shoulders included), a neck strap, a skirt
  // hanging to above the knee, a pocket; tied round the waist in a bow at the back ──
  const torso = (g: number) => unionOf('torsocloth', [CHEST(g), BELLY(g), ...shoulders(g)])
  const U = torso(G + 0.01)
  const bib = within(U, {
    name: 'bib',
    k: 0,
    bc: [0.1, 1.0, 0],
    br: 0.25,
    dist: (x, y, z) => Math.max(y - 1.135, 0.875 - y, Math.abs(z) - (0.088 + (1.135 - y) * 0.12), 0.04 - x),
    info: NO_INFO,
  })
  // the pocket: a patch sewn on the bib's left
  const pocket = within(torso(G + 0.016), rbox('pocket', [0.2, 1.0, -0.035], [0.1, 0.04, 0.038], 0.008, 0))
  // the neck strap, from the bib's top corners up round the back of the neck
  const strapPath = (s: number): V3[] => [
    [0.11, 1.12, s * 0.085],
    [0.07, 1.2, s * 0.08],
    [0.02, 1.26, s * 0.072],
    [-0.04, 1.27, s * 0.055],
    [-0.07, 1.26, s * 0.02],
    [-0.072, 1.26, 0],
  ]
  const straps = SIDES.map((s) => within(torso(G + 0.012), tube('strap', strapPath(s), [0.017, 0.017, 0.017, 0.017, 0.017, 0.017], 0)))
  lean(K, 0.005, () => K.cloth('apron', meshOf([bib, pocket, ...straps], { h: 0.0056 }), ['chest', 'spine', 'neck']))

  // the skirt: a shell in front of the trousers, flaring a little
  const skirtTube = (g: number) =>
    cut(cut(squashed(tube('skirt', [[0.005, 0.905, 0], [0.005, 0.5, 0]], [0.188 + g, 0.215 + g], 0), [0.005, 0.7, 0], [1, 0, 0], 0.8), [0, 0.53, 0], [0, -1, 0]), [0, 0.894, 0], [0, 1, 0])
  const skirtFront: Part = { name: 'front', k: 0, bc: [0.1, 0.7, 0], br: 0.4, dist: (x, _y, z) => Math.max(0.01 - x, Math.abs(z) - 0.15), info: NO_INFO }
  lean(K, 0.006, () => K.cloth('apron', meshOf([within(skirtTube(0), skirtFront)], { h: 0.0065, holes: [skirtTube(-0.013)], holeK: 0.002 }), ['pelvis', 'spine', ...both('thigh')], 0.08))

  // the ties: a band round the waist (on the skirt in front, on the shirt behind), a bow and two tails at the back
  const waist = unionOf('waist', [grown(BELLY(G), 0.012), within(grown(skirtTube(0), 0.005), skirtFront)])
  const ties: Part[] = [within(waist, rbox('tieband', [0, 0.886, 0], [0.4, 0.014, 0.4], 0.004, 0))]
  const knot: V3 = [-0.142, 0.886, 0]
  ties.push(ellipsoid('knot', knot, [0.014, 0.017, 0.018], 0.01))
  for (const s of SIDES) {
    ties.push(squashed(tube('loop', [add(knot, [0, 0, s * 0.01]), add(knot, [-0.012, 0.03, s * 0.045]), add(knot, [-0.006, 0.004, s * 0.07]), add(knot, [0, -0.012, s * 0.03])], [0.01, 0.014, 0.012, 0.01], 0.01), add(knot, [0, 0, s * 0.04]), [1, 0, 0], 0.45))
    ties.push(squashed(tube('tail', [add(knot, [0, -0.01, s * 0.006]), add(knot, [-0.012, -0.07, s * 0.022]), add(knot, [-0.018, -0.14, s * 0.03])], [0.011, 0.012, 0.011], 0.008), add(knot, [-0.01, -0.07, s * 0.02]), [1, 0, 0], 0.4))
  }
  lean(K, 0.005, () => K.cloth('strings', meshOf(ties, { h: 0.0068 }), ['pelvis', 'spine']))

  // what's in the pocket: a paste brush (bristles up) and a pair of scissors (the handles show)
  const pf = fieldWith([pocket])
  const pTop = hitSurface(pf, [0.4, 1.035, -0.05], [-1, 0, 0]).p
  const brushAt: V3 = add(pTop, [-0.014, -0.045, 0.012])
  const brushDir = norm([0.12, 1, 0.1])
  K.rigid('wood', placed(new THREE.CylinderGeometry(0.008, 0.009, 0.08, 12), add(brushAt, brushDir, 0.0), brushDir), 'chest')
  K.rigid('ferrule', placed(new THREE.CylinderGeometry(0.014, 0.0095, 0.026, 16), add(brushAt, brushDir, 0.05), brushDir), 'chest')
  K.rigid('bristle', meshOf([squashed(ellipsoid('bristle', add(brushAt, brushDir, 0.078), [0.016, 0.03, 0.016], 0, [[1, 0, 0], brushDir, [0, 0, 1]]), add(brushAt, brushDir, 0.078), [1, 0, 0], 0.55)], { h: 0.0025 }), 'chest')
  const scissorsAt: V3 = add(pTop, [-0.016, 0.004, -0.028])
  for (const k of [-1, 1]) {
    const ring = new THREE.TorusGeometry(0.015, 0.0042, 5, 14)
    ring.rotateY(Math.PI / 2)
    ring.rotateX(k * 0.35)
    ring.translate(...add(scissorsAt, [0, 0.016, k * 0.015]))
    K.rigid('scissors', ring, 'chest')
  }

  // ── the mask: the olla under gold foil, with a little nose; seven tissue cones set into it ──
  const olla: Part[] = [ellipsoid('olla', OLLA, [OLLA_R, OLLA_R * 0.98, OLLA_R], 0), ellipsoid('nose', [OLLA[0] + OLLA_R - 0.004, 1.478 - MASK_DROP, 0], [0.02, 0.018, 0.024], 0.02)]
  const ollaGeo = K.rigid('olla', meshOf(olla, { h: 0.005 }))
  void ollaGeo
  const rand = seeded(31)
  const collar: Flap[] = []
  const tassels: Ribbon[] = []
  CONES.forEach((c, i) => {
    // all seven in one mesh, one draw call (paint.ts tells them apart)
    lean(K, 0.005, () => K.rigid('cone', meshOf([conePart(c)], { h: 0.005 })))
    const field = fieldOf([conePart(c)])
    const [u, v] = across(c.dir)
    // the fringe collar: two rows of strips round the cone's foot, falling back over the pot
    const rows: [number, string][] = [
      [OLLA_R + 0.058, c.color],
      [OLLA_R + 0.024, c.fringe],
    ]
    for (const [d, color] of rows) {
      const r = coneR(c, d)
      const n = Math.round((2 * Math.PI * r) / 0.0105)
      const col = hex(color)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 2 * Math.PI + rand() * 0.1
        const out = norm(add([Math.cos(a) * u[0], Math.cos(a) * u[1], Math.cos(a) * u[2]], v, Math.sin(a)))
        const axisPt = add(OLLA, c.dir, d)
        const hit = hitSurface(field, add(axisPt, out, 0.2), [-out[0], -out[1], -out[2]], 0.3)
        const shade = 0.88 + rand() * 0.22
        collar.push({
          p: add(hit.p, hit.n, 0.002),
          n: hit.n,
          dir: [-c.dir[0], -c.dir[1], -c.dir[2]],
          lift: 0.32 + rand() * 0.3,
          color: [col[0] * shade, col[1] * shade, col[2] * shade],
          scale: 0.85 + rand() * 0.3,
        })
      }
    }
    // the tassel: streamers from the tip, falling (curling round the cone a little on the way)
    const tip = add(OLLA, c.dir, c.len + 0.004)
    const count = 4
    const palette = [c.fringe, c.color, '#fff4d8', c.fringe]
    for (let k = 0; k < count; k++) {
      const a = (k / count) * 2 * Math.PI + i * 0.9 + rand() * 0.4
      const h: V3 = [Math.cos(a), 0, Math.sin(a)]
      // hang clear of the cone: the steeper it points up, the further out the strips swing
      const spread = 0.03 + 0.07 * Math.max(0, c.dir[1])
      const L = 0.2 + rand() * 0.08 - 0.05 * Math.max(0, -c.dir[1] + 0.2)
      const pts: V3[] = [
        tip,
        add(add(tip, h, spread * 0.55), [0, -0.02, 0]),
        add(add(tip, h, spread), [0, -L * 0.4, 0]),
        add(add(tip, h, spread * 1.05 + 0.01 * Math.sin(a * 3)), [0, -L * 0.72, 0]),
        add(add(tip, h, spread * 0.95), [0, -L, 0]),
      ]
      tassels.push({ pts, width: 0.017, color: hex(palette[k]!), twist: (rand() - 0.5) * 3, across: norm(cross(h, [0, 1, 0])) })
    }
  })
  K.rigid('streamer', ribbons(tassels))
  K.fringe('collar', 'head', { width: 0.011, length: 0.042, curl: 0.12, silhouette: null }, collar)

  // the chin fringe: two tiers of tissue round the pot's foot, hiding where the neck goes in
  const chin: Flap[] = []
  const ollaField = fieldOf(olla)
  ;[
    [1.395, '#ff2f8e'],
    [1.365, '#17bfc8'],
  ].forEach(([y, color], tier) => {
    const yy = (y as number) - MASK_DROP
    const r = Math.sqrt(Math.max(0, OLLA_R * OLLA_R - (yy - OLLA[1]) ** 2))
    const n = Math.round((2 * Math.PI * r) / 0.0095)
    const col = hex(color as string)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI + tier * 0.2
      const d: V3 = [Math.cos(a), 0, Math.sin(a)]
      const hit = hitSurface(ollaField, [OLLA[0] + d[0] * 0.4, yy, d[2] * 0.4], [-d[0], 0, -d[2]], 0.5)
      const shade = 0.88 + rand() * 0.22
      chin.push({ p: add(hit.p, hit.n, 0.002), n: hit.n, dir: [0, -1, 0], lift: 1.05 + tier * 0.2 + rand() * 0.25, color: [col[0] * shade, col[1] * shade, col[2] * shade], scale: 0.9 + rand() * 0.2 })
    }
  })
  K.fringe('chin', 'head', { width: 0.013, length: 0.048, curl: 0.18, silhouette: null }, chin)

  // ── the palo: a stick wrapped in crepe paper, ribbons tied at its end ──
  const start = add(PALO_GRIP, PALO_AXIS, -PALO_BACK)
  const stick = new THREE.CylinderGeometry(0.0135, 0.0165, PALO_LEN, 16, 1)
  K.rigid('palo', placed(stick, add(start, PALO_AXIS, PALO_LEN / 2), PALO_AXIS), 'handR')
  const end = add(start, PALO_AXIS, PALO_LEN)
  K.rigid('palo', placed(new THREE.SphereGeometry(0.018, 16, 10), end, PALO_AXIS), 'handR')
  // curled ribbons from the knot at the end: they read in any direction the stick swings
  const [pu, pv] = across(PALO_AXIS)
  const curls: Ribbon[] = []
  ;['#ff2f8e', '#ffd21c', '#17bfc8', '#43c03c'].forEach((c, k) => {
    const a0 = (k / 4) * 2 * Math.PI
    const pts: V3[] = []
    const L = 0.2 + k * 0.025
    for (let i = 0; i <= 8; i++) {
      const s = i / 8
      const a = a0 + s * 5.5
      const r = 0.012 + 0.03 * s
      const o = norm(add([Math.cos(a) * pu[0], Math.cos(a) * pu[1], Math.cos(a) * pu[2]], pv, Math.sin(a)))
      // back along the stick, spiralling out
      pts.push(add(add(end, PALO_AXIS, -L * s + 0.004), o, r))
    }
    curls.push({ pts, width: 0.014, color: hex(c), twist: 1.2, across: PALO_AXIS })
  })
  K.rigid('streamer', ribbons(curls), 'handR')
  return K.done('pinatero')
}
