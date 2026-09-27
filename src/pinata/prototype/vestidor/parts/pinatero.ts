// PROTOTYPE — the Piñatero's wardrobe parts, ported from ../../gente/pinatero/pinatero.ts (his builder, split by garment
// and fitted to ../contract.ts): the seven-point star mask, the striped shirt (tucked in, sleeves rolled above the
// elbow), indigo trousers rolled at the shin, the canvas apron with its pocket tools and ties, huaraches. His palo is
// left out (no props in v1). Node-safe.
import * as THREE from 'three'
import { type Flap, seeded } from '../../paper/flaps'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../paper/sdf'
import {
  type Kit,
  CHEST,
  BELLY,
  HIPS,
  NO_INFO,
  SIDES,
  TORSO,
  add,
  both,
  cross,
  cut,
  fieldWith,
  grown,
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
import { simplifyMesh } from '../../paper/simplify'
import { CONES, CONE_R0, CONE_START, CONE_TIP, MASK_DROP, OLLA, OLLA_R, type Ribbon, across, placed, ribbons } from '../../gente/pinatero/pinatero'
import { EXTRA_G, type PartDef, TOP_G_MAX, TOP_HEM_Y, bottomEnvelope, torsoUnion, waistband } from '../contract'

/** thins the meshed pieces `build` adds, as the Piñatero's builder does (its `lean`) */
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

const coneR = (c: (typeof CONES)[number], d: number) => CONE_R0 + ((CONE_TIP - CONE_R0) * (d - CONE_START)) / (c.len - CONE_START)
const conePart = (c: (typeof CONES)[number]): Part => tube('cone', [add(OLLA, c.dir, CONE_START), add(OLLA, c.dir, c.len)], [CONE_R0, CONE_TIP], 0)

/** the star piñata worn as the head: the olla in gold foil, seven tissue cones, their fringe collars, tassels, a chin ruff */
function estrella(K: Kit) {
  const olla: Part[] = [ellipsoid('olla', OLLA, [OLLA_R, OLLA_R * 0.98, OLLA_R], 0), ellipsoid('nose', [OLLA[0] + OLLA_R - 0.004, 1.478 - MASK_DROP, 0], [0.02, 0.018, 0.024], 0.02)]
  K.rigid('olla', meshOf(olla, { h: 0.005 }))
  const rand = seeded(31)
  const collar: Flap[] = []
  const tassels: Ribbon[] = []
  CONES.forEach((c, i) => {
    lean(K, 0.005, () => K.rigid('cone', meshOf([conePart(c)], { h: 0.005 })))
    const field = fieldOf([conePart(c)])
    const [u, v] = across(c.dir)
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
        collar.push({ p: add(hit.p, hit.n, 0.002), n: hit.n, dir: [-c.dir[0], -c.dir[1], -c.dir[2]], lift: 0.32 + rand() * 0.3, color: [col[0] * shade, col[1] * shade, col[2] * shade], scale: 0.85 + rand() * 0.3 })
      }
    }
    const tip = add(OLLA, c.dir, c.len + 0.004)
    const palette = [c.fringe, c.color, '#fff4d8', c.fringe]
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * 2 * Math.PI + i * 0.9 + rand() * 0.4
      const h: V3 = [Math.cos(a), 0, Math.sin(a)]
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
  const chin: Flap[] = []
  const ollaField = fieldOf(olla)
  ;([
    [1.395, '#ff2f8e'],
    [1.365, '#17bfc8'],
  ] as const).forEach(([y, color], tier) => {
    const yy = y - MASK_DROP
    const r = Math.sqrt(Math.max(0, OLLA_R * OLLA_R - (yy - OLLA[1]) ** 2))
    const n = Math.round((2 * Math.PI * r) / 0.0095)
    const col = hex(color)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI + tier * 0.2
      const d: V3 = [Math.cos(a), 0, Math.sin(a)]
      const hit = hitSurface(ollaField, [OLLA[0] + d[0] * 0.4, yy, d[2] * 0.4], [-d[0], 0, -d[2]], 0.5)
      const shade = 0.88 + rand() * 0.22
      chin.push({ p: add(hit.p, hit.n, 0.002), n: hit.n, dir: [0, -1, 0], lift: 1.05 + tier * 0.2 + rand() * 0.25, color: [col[0] * shade, col[1] * shade, col[2] * shade], scale: 0.9 + rand() * 0.2 })
    }
  })
  K.fringe('chin', 'head', { width: 0.013, length: 0.048, curl: 0.18, silhouette: null }, chin)
}

/** the striped shirt, tucked in: bold stripes, a rolled crew collar, sleeves rolled above the elbow */
export const CAMISA_SLEEVE = -0.12
function camisa(K: Kit) {
  const G = TOP_G_MAX
  const shirt: Part[] = [...[CHEST(G), BELLY(G), ...shoulders(G)].map((p) => cut(p, [0, TOP_HEM_Y, 0], [0, -1, 0])), ringY('collar', [0.012, 1.236, 0], 0.058, 0.016, 0.012, 0.95)]
  lean(K, 0.007, () => K.cloth('shirt', meshOf(shirt, { h: 0.0085, holes: [neckHole(1.27, 0.062)] }), TORSO))
  for (const s of SIDES) {
    const { at, dir } = sleeveEnd(s, CAMISA_SLEEVE)
    const roll = tube('roll', [add(at, dir, -0.032), add(at, dir, 0.004)], [0.064, 0.062], 0.008)
    lean(K, 0.005, () => K.cloth('sleeve', meshOf([sleeve(s, CAMISA_SLEEVE, [0.061, 0.056, 0.055]), roll], { h: 0.006 }), side(s, 'upperarm', 'forearm')))
  }
}

/** indigo trousers in one piece, rolled at mid-shin, with the contract's waistband over the tucked-in top */
export const PANTALON_LEGS_FROM = 0.2
function pantalon(K: Kit) {
  const trousers: Part[] = [HIPS(0.018), ...waistband()]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.002, 0.2, s * 0.1]], [0.08, 0.064, 0.066], 0.02), [0, 0.2, 0], [0, -1, 0]))
    trousers.push(ringY('cuff', [0.002, 0.212, s * 0.1], 0.064, 0.016, 0.012))
  }
  lean(K, 0.007, () => K.cloth('pants', meshOf(trousers, { h: 0.0085 }), ['pelvis', 'spine', ...both('thigh', 'shin')]))
}

/** the canvas apron: a bib with a pocket (a paste brush and scissors in it) and a neck strap, a skirt in front, the ties */
function mandil(K: Kit) {
  const U = torsoUnion(EXTRA_G)
  const bib = within(U, {
    name: 'bib',
    k: 0,
    bc: [0.1, 1.0, 0],
    br: 0.25,
    dist: (x, y, z) => Math.max(y - 1.135, 0.875 - y, Math.abs(z) - (0.088 + (1.135 - y) * 0.12), 0.04 - x),
    info: NO_INFO,
  })
  const pocket = within(torsoUnion(EXTRA_G + 0.006), rbox('pocket', [0.2, 1.0, -0.035], [0.1, 0.04, 0.038], 0.008, 0))
  const strapPath = (s: number): V3[] => [
    [0.11, 1.12, s * 0.085],
    [0.07, 1.2, s * 0.08],
    [0.02, 1.26, s * 0.072],
    [-0.04, 1.27, s * 0.055],
    [-0.07, 1.26, s * 0.02],
    [-0.072, 1.26, 0],
  ]
  const straps = SIDES.map((s) => within(torsoUnion(EXTRA_G + 0.002), tube('strap', strapPath(s), [0.017, 0.017, 0.017, 0.017, 0.017, 0.017], 0)))
  lean(K, 0.005, () => K.cloth('apron', meshOf([bib, pocket, ...straps], { h: 0.0056 }), ['chest', 'spine', 'neck']))
  // the skirt: a shell in front, grown from the widest bottom's outline so it clears trousers and a long skirt alike
  const skirtShell = (g: number) => cut(cut(bottomEnvelope(0.014 + g), [0, 0.53, 0], [0, -1, 0]), [0, 0.894, 0], [0, 1, 0])
  const front: Part = { name: 'front', k: 0, bc: [0.1, 0.7, 0], br: 0.4, dist: (x, _y, z) => Math.max(0.01 - x, Math.abs(z) - 0.15), info: NO_INFO }
  lean(K, 0.006, () => K.cloth('apron', meshOf([within(skirtShell(0), front)], { h: 0.0065, holes: [skirtShell(-0.013)], holeK: 0.002 }), ['pelvis', 'spine', ...both('thigh')], 0.08))
  // the ties: a band round the waist, a bow and two tails at the back
  const waist = unionOf('waist', [grown(BELLY(EXTRA_G), 0.004), within(grown(skirtShell(0), 0.005), front)])
  const ties: Part[] = [within(waist, rbox('tieband', [0, 0.886, 0], [0.4, 0.014, 0.4], 0.004, 0))]
  const knot: V3 = [-0.16, 0.886, 0]
  ties.push(ellipsoid('knot', knot, [0.014, 0.017, 0.018], 0.01))
  for (const s of SIDES) {
    ties.push(squashed(tube('loop', [add(knot, [0, 0, s * 0.01]), add(knot, [-0.012, 0.03, s * 0.045]), add(knot, [-0.006, 0.004, s * 0.07]), add(knot, [0, -0.012, s * 0.03])], [0.01, 0.014, 0.012, 0.01], 0.01), add(knot, [0, 0, s * 0.04]), [1, 0, 0], 0.45))
    ties.push(squashed(tube('tail', [add(knot, [0, -0.01, s * 0.006]), add(knot, [-0.012, -0.07, s * 0.022]), add(knot, [-0.018, -0.14, s * 0.03])], [0.011, 0.012, 0.011], 0.008), add(knot, [-0.01, -0.07, s * 0.02]), [1, 0, 0], 0.4))
  }
  lean(K, 0.005, () => K.cloth('strings', meshOf(ties, { h: 0.0068 }), ['pelvis', 'spine']))
  // in the pocket: a paste brush (bristles up) and scissors (the handles show)
  const pf = fieldWith([pocket])
  const pTop = hitSurface(pf, [0.4, 1.035, -0.05], [-1, 0, 0]).p
  const brushAt: V3 = add(pTop, [-0.014, -0.045, 0.012])
  const brushDir = norm([0.12, 1, 0.1])
  K.rigid('wood', placed(new THREE.CylinderGeometry(0.008, 0.009, 0.08, 12), brushAt, brushDir), 'chest')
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
}

/** huaraches: a leather sole, woven straps on the foot's own surface */
export function huaraches(K: Kit) {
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
}

export const PINATERO: PartDef[] = [
  { key: 'pinatero.estrella', slot: 'mask', name: 'Estrella', from: 'Piñatero', colors: ['#f9c242', '#ff7384', '#33180f'], tints: 3, build: estrella },
  { key: 'pinatero.camisa', slot: 'top', name: 'Camisa de rayas', from: 'Piñatero', colors: ['#db4233', '#f5ebd6', '#29336b'], sleeve: CAMISA_SLEEVE, tints: 3, build: camisa },
  { key: 'pinatero.pantalon', slot: 'bottom', name: 'Pantalón índigo', from: 'Piñatero', colors: ['#303d6b', '#5c70a3', '#303d6b'], legsFrom: PANTALON_LEGS_FROM, stride: 1, tints: 2, build: pantalon },
  { key: 'pinatero.mandil', slot: 'extra', name: 'Mandil', from: 'Piñatero', colors: ['#dbcca8', '#9e3329', '#ff408f'], tints: 3, build: mandil },
  { key: 'pinatero.huaraches', slot: 'shoes', name: 'Huaraches', from: 'Piñatero', colors: ['#7a4a26', '#7a4a26', '#7a4a26'], tints: 1, build: huaraches },
]
