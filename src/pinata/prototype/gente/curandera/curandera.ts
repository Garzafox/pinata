// PROTOTYPE — throwaway look test (see ../gente.ts): the Curandera, the garden's healer (the vet who heals sick
// piñatas). Her mask is a barro negro sun (the burnished black clay of San Bartolo Coyotepec, Oaxaca): a round serene
// face with half-lidded almond eyes, ringed by flame rays with calado (openwork) holes, and a crescent moon standing
// on a stalk behind it. A white blouse with an embroidered neckline and elbow sleeves, a rose rebozo over both
// shoulders crossing on the chest with fringed ends, a red faja tied at the hip, a long indigo enredo to the ankles,
// huaraches, two braids down the back. In the right hand a tied bundle of herbs (a ramo for the limpia), in the left a
// clay sahumerio with a wisp of copal smoke.
// Built on the humans' body kit (../../humano/body.ts, docs/pinata-humans.md). Node-safe: baked on the dev server.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, surfaceNets, tube } from '../../paper/sdf'
import { seeded } from '../../paper/flaps'
import {
  BELLY,
  CHEST,
  type Figure,
  Kit,
  NO_INFO,
  SIDES,
  TORSO,
  add,
  cross,
  cut,
  fieldWith,
  grown,
  handFrame,
  hangingFringe,
  hex,
  legSkin,
  lerp3,
  meshOf,
  mergeGeos,
  neckHole,
  norm,
  rbox,
  shoulders,
  side,
  sub,
  unionOf,
  within,
  SIMPLIFY,
  footParts,
  joints,
} from '../../humano/body'
import { simplifyMesh } from '../../paper/simplify'

/** the mask's centre (the face's axis runs along +x through it) */
export const MASK_C: V3 = [0.03, 1.535, 0]
/** the ray plate: the plane it lies in, and the angle between rays (long and short alternate, a long one on top) */
export const RAY_X = -0.004
export const RAY_STEP = Math.PI / 10
/** the moon's centre and the centre of the bite taken out of it */
export const MOON_C: V3 = [-0.066, 2.0, 0]
export const MOON_BITE: V3 = [-0.066, 2.036, 0.036]
/** the sleeves end a little past the elbow */
export const SLEEVE_UNTIL = 0.12

/** a three.js primitive laid in place: axis y of the primitive → dir, centred at c */
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}

/** keep a merged primitive as it is: Kit thins only meshes without uvs */
function keepUv(g: THREE.BufferGeometry) {
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2))
  return g
}

// ── the mask ─────────────────────────────────────────────────────────────────────────────────────────────────────
export function mask(K: Kit) {
  const [cx, cy] = [MASK_C[0], MASK_C[1]]
  // a round head, the face a fuller dome on its front
  const core: Part[] = [ellipsoid('head', MASK_C, [0.155, 0.185, 0.166], 0), ellipsoid('face', [0.07, cy - 0.01, 0], [0.13, 0.176, 0.156], 0.04)]
  const plain = fieldOf(core)
  const onFace = (y: number, z: number, lift = 0) => {
    const { p, n } = hitSurface(plain, [0.6, y, z], [-1, 0, 0])
    return add(p, n, lift)
  }
  // a gentle nose, a ridge from the brow
  core.push(tube('nose', [onFace(1.585, 0, -0.004), onFace(1.525, 0, 0.004), onFace(1.492, 0, 0.012)], [0.011, 0.017, 0.021], 0.024))
  core.push(ellipsoid('nostrils', onFace(1.487, 0, 0.004), [0.014, 0.012, 0.027], 0.018))
  // calm arched brows
  for (const s of SIDES) core.push(tube('brow', [onFace(1.594, s * 0.02, 0.001), onFace(1.611, s * 0.06, 0.004), onFace(1.597, s * 0.104, 0.001)], [0.005, 0.0085, 0.0045], 0.012))
  // heavy upper lids: an almond mound per eye (the opening is painted under it)
  for (const s of SIDES) {
    const c = onFace(1.552, s * 0.064, -0.006)
    const n = norm(sub(c, [cx - 0.05, 1.54, 0]))
    core.push(ellipsoid('lid', c, [0.014, 0.022, 0.044], 0.014, [n, norm(cross([0, 0, 1], n)), norm(cross(n, norm(cross([0, 0, 1], n))))]))
  }
  // a small calm mouth: two full lips
  core.push(squashed(tube('lipU', [onFace(1.448, -0.032, 0), onFace(1.452, 0, 0.004), onFace(1.448, 0.032, 0)], [0.004, 0.009, 0.004], 0.01), onFace(1.45, 0, 0), [0, 1, 0], 0.8))
  core.push(squashed(tube('lipL', [onFace(1.432, -0.026, 0), onFace(1.428, 0, 0.005), onFace(1.432, 0.026, 0)], [0.004, 0.011, 0.004], 0.01), onFace(1.43, 0, 0), [0, 1, 0], 0.8))
  K.rigid('mask', meshOf(core, { h: 0.0045 }))

  // the sun's rays: a plate of flame points round the face, long and short in turn, none under the chin (they'd hit
  // the shoulders); the long ones pierced (calado)
  const rays: Part[] = []
  const holes: Part[] = []
  for (let k = -7; k <= 7; k++) {
    const th = k * RAY_STEP
    const long = k % 2 === 0
    const dir: V3 = [0, Math.cos(th), Math.sin(th)]
    const tan: V3 = [0, -Math.sin(th), Math.cos(th)]
    const at = (r: number, w: number): V3 => [RAY_X - 0.05 * Math.max(0, r - 0.2), cy + dir[1] * r + tan[1] * w, dir[2] * r + tan[2] * w]
    const a = Math.abs(th) / (0.7 * Math.PI)
    if (long) {
      const tip = 0.35 - 0.085 * a * a
      // a flame: fat at the root, a waist, a belly, a tip that flicks to one side
      const flick = (k % 4 === 0 ? 1 : -1) * 0.02
      const blade = tube('ray', [at(0.13, 0), at(0.2, 0), at(0.245, 0.004 * Math.sign(flick)), at(tip - 0.045, flick * 0.4), at(tip, flick)], [0.042, 0.03, 0.034, 0.018, 0.003], 0.02)
      rays.push(squashed(blade, at(0.22, 0), [1, 0, 0], 0.36))
      holes.push(ellipsoid('calado', at(0.222, 0), [0.05, 0.012, 0.012], 0, [[1, 0, 0], dir, tan]))
    } else {
      const tip = 0.265 - 0.05 * a * a
      const blade = tube('ray', [at(0.13, 0), at(0.2, 0), at(tip, 0)], [0.032, 0.022, 0.003], 0.02)
      rays.push(squashed(blade, at(0.2, 0), [1, 0, 0], 0.36))
    }
  }
  // meshed on its own, finer (the calado), over just the plate's slab
  const plate = surfaceNets(fieldWith(rays, holes, 0.004), [RAY_X - 0.05, cy - 0.32, -0.38], [RAY_X + 0.03, cy + 0.38, 0.38], 0.0035)
  // a flat plate: its broad faces need few triangles, only its rounded rims and the calado keep them
  K.rigid('mask', lean(plate, 0.0045, 0.6))

  // the topper: a crescent moon on a short stalk from the crown, behind the rays
  const moon: Part[] = [
    tube('stalk', [[-0.07, 1.64, 0], [-0.07, 1.8, 0], [-0.066, 1.93, 0]], [0.016, 0.013, 0.011], 0),
    ellipsoid('moon', MOON_C, [0.022, 0.09, 0.09], 0.02),
  ]
  K.rigid('moon', meshOf(moon, { h: 0.004, holes: [ellipsoid('bite', MOON_BITE, [0.06, 0.074, 0.074], 0)], holeK: 0.01 }))
}

// ── hair ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export function hair(K: Kit) {
  // combed down flat at the nape under the mask; two braids down the back, over the rebozo, tied with red ribbon
  K.rigid('hair', meshOf([cut(ellipsoid('nape', [-0.012, 1.39, 0], [0.072, 0.09, 0.082], 0), [0.008, 0, 0], [1, 0, 0])], { h: 0.005 }))
  const lobes: Part[] = []
  const bows: Part[] = []
  for (const s of SIDES) {
    // each braid grows out of the nape: a hank of hair gathered from up inside the nape hair (under the mask's rim)
    // down to the braid's first lobe, so hair → braid reads as one piece from behind and from the side
    const root: V3 = [-0.088, 1.31, s * 0.05]
    lobes.push(tube('hank', [[-0.02, 1.45, s * 0.03], [-0.052, 1.39, s * 0.04], [-0.074, 1.345, s * 0.046], root], [0.05, 0.044, 0.034, 0.027], 0.012))
    const path: V3[] = [root, [-0.15, 1.245, s * 0.062], [-0.212, 1.12, s * 0.078], [-0.222, 1.0, s * 0.074], [-0.214, 0.9, s * 0.068]]
    let prev = path[0]!
    let count = 0
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!
      const b = path[i]!
      const steps = Math.ceil(Math.hypot(...sub(b, a)) / 0.026)
      for (let k = 1; k <= steps; k++) {
        const p = lerp3(a, b, k / steps)
        const lr = count++ % 2 ? 1 : -1
        const along = norm(sub(p, prev))
        const sd2 = norm(cross(along, [1, 0, 0]))
        const r = 0.025 - 0.006 * ((i - 1 + k / steps) / (path.length - 1))
        const c = add(p, sd2, lr * 0.007)
        lobes.push(squashed(ellipsoid('lobe', c, [r, r, r], 0.006), c, along, 0.8))
        prev = p
      }
    }
    // the tail: a tapered tuft, tied with a ribbon just above it, the bow on the braid's outer (back) side
    const end = path[path.length - 1]!
    const dir = norm(sub(end, path[path.length - 2]!))
    lobes.push(tube('tuft', [end, add(end, dir, 0.05)], [0.018, 0.006], 0.012))
    const tie = add(end, dir, -0.028)
    bows.push(ellipsoid('tie', tie, [0.017, 0.012, 0.017], 0.004))
    let out = norm(cross(dir, [0, 0, 1]))
    if (out[0] > 0) out = [-out[0], -out[1], -out[2]]
    bows.push(ellipsoid('knotbow', add(tie, out, 0.02), [0.009, 0.009, 0.009], 0.004))
    for (const w of [1, -1]) bows.push(ellipsoid('bow', add(add(tie, out, 0.022), [0, 0.006, w * 0.021]), [0.008, 0.013, 0.018], 0.006))
  }
  K.cloth('hair', meshOf(lobes, { h: 0.0055 }), ['head', 'neck', 'chest'])
  K.cloth('ribbon', meshOf(bows, { h: 0.0035 }), ['head', 'neck', 'chest'])
}

// ── clothes ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** the blouse's thickness over the chest, belly and shoulders; the rebozo grows from the same union */
const BLOUSE = (g: number) => [CHEST(0.02 + g), BELLY(0.018 + g), ...shoulders(0.02 + g)]
/** a rebozo band's line across the front, per side (s: the shoulder it starts on), in (y, z) */
const BAND = (s: number) => ({ a: [1.31, s * 0.165] as [number, number], b: [0.935, -s * 0.1] as [number, number] })
const segDist = (y: number, z: number, a: [number, number], b: [number, number]) => {
  const [dy, dz] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.max(0, Math.min(1, ((y - a[0]) * dy + (z - a[1]) * dz) / (dy * dy + dz * dz)))
  return Math.hypot(y - a[0] - dy * t, z - a[1] - dz * t)
}

function clothes(K: Kit) {
  // the blouse: white cotton, tucked into the skirt, with elbow sleeves on their own
  K.cloth('blouse', meshOf([...BLOUSE(0).map((p) => cut(p, [0, 0.9, 0], [0, -1, 0]))], { h: 0.0085, holes: [neckHole(1.27, 0.068)] }), TORSO)
  K.sleeves('sleeve', SLEEVE_UNTIL, [0.062, 0.056, 0.066])

  // the enredo: a long indigo wrap skirt to the ankles, a shell open at the hem (the legs stride inside it) and at the
  // waist (the blouse tucks in)
  const sq = (part: Part) => squashed(part, [0, 0.55, 0], [1, 0, 0], 0.9)
  const outer = sq(tube('skirt', [[0, 0.99, 0], [0, 0.8, 0], [0, 0.45, 0], [0, 0.09, 0]], [0.176, 0.2, 0.222, 0.252], 0))
  const skirt = cut(cut(outer, [0, 0.985, 0], [0, 1, 0]), [0, 0.095, 0], [0, -1, 0])
  const inside = sq(tube('inside', [[0, 1.3, 0], [0, 0.99, 0], [0, 0.8, 0], [0, 0.45, 0], [0, 0.09, 0], [0, -0.2, 0]], [0.163, 0.163, 0.187, 0.209, 0.239, 0.26], 0))
  K.cloth('skirt', meshOf([skirt], { h: 0.008, holes: [inside], holeK: 0.004 }), ['pelvis', 'spine'])

  // the faja: a red woven sash standing clear of the skirt's waist, knotted at the right hip, two tails hanging
  const sash = cut(cut(squashed(tube('faja', [[0.005, 1.0, 0], [0.005, 0.85, 0]], [0.203, 0.214], 0), [0.005, 0.92, 0], [1, 0, 0], 0.87), [0, 0.99, 0], [0, 1, 0]), [0, 0.875, 0], [0, -1, 0])
  const faja: Part[] = [sash]
  const fa = 1.05
  const knot: V3 = [0.005 + 0.19 * Math.cos(fa), 0.93, 0.218 * Math.sin(fa)]
  const out = norm([Math.cos(fa), 0, Math.sin(fa)])
  faja.push(ellipsoid('knot', add(knot, out, 0.012), [0.026, 0.032, 0.03], 0.012, [out, [0, 1, 0], norm(cross(out, [0, 1, 0]))]))
  for (const w of [1, -1]) {
    const t0 = add(knot, out, 0.016)
    const along: V3 = norm([-out[2], 0, out[0]])
    const pts: V3[] = [add(t0, along, w * 0.012), add(add(add(t0, out, 0.018), along, w * 0.03), [0, -0.1, 0]), add(add(add(t0, out, 0.026), along, w * 0.036), [0, -0.21 + w * 0.03, 0])]
    faja.push(squashed(tube('tail', pts, [0.024, 0.022, 0.021], 0.012), pts[1]!, out, 0.3))
  }
  const fajaGeo = K.cloth('faja', meshOf(faja, { h: 0.0055 }), ['pelvis', 'spine'])
  const red = hex('#b3262a')
  K.fringe('fajaEnds', 'pelvis', { width: 0.007, length: 0.05, curl: 0.05, silhouette: null }, hangingFringe(fajaGeo, 11000, (p) => (p[1] < knot[1] - 0.17 && p[1] > knot[1] - 0.26 && p[2] > 0.12 ? red : null), 0.05, 9))

  // the rebozo: grown from the blouse's union (shoulders included) and, below it, the faja and the skirt it hangs
  // over — a mantle over the upper back and the shoulders, and two bands crossing on the chest, each running on down
  // over the faja to hang as a fringed end on the skirt
  const G = 0.016
  const region: Part = {
    name: 'rebozo',
    k: 0,
    bc: [0, 1.1, 0],
    br: 0.5,
    dist(x, y, z) {
      // the mantle: behind, above a hem that dips in the middle of the back, and not past the shoulder's end
      const mantle = Math.max(1.01 + 1.6 * z * z - y, x - 0.02, Math.abs(z) - 0.215)
      let bands = Infinity
      for (const s of SIDES) {
        const { a, b } = BAND(s)
        bands = Math.min(bands, Math.max(segDist(y, z, a, b) - 0.05, -0.03 - x))
        // the end: on down from the band's foot, widening a little
        const ze = b[1] * (1 + 0.4 * (b[0] - y))
        bands = Math.min(bands, Math.max(Math.abs(z - ze) - 0.05 - 0.02 * (b[0] - y), y - b[0], 0.665 - y, 0.05 - x))
      }
      return Math.min(mantle, bands)
    },
    info: NO_INFO,
  }
  const under = unionOf('reb', [...BLOUSE(G), grown(sash, 0.012), grown(skirt, 0.014)])
  const reb: Part = { ...within(under, region), bc: [0.0, 1.0, 0], br: 0.43 }
  const rebGeo = K.cloth('rebozo', meshOf([reb], { h: 0.007, holes: [neckHole(1.275, 0.084)], holeK: 0.01 }), TORSO)
  const rose = hex('#c42a74')
  K.fringe('rebozoEnds', 'pelvis', { width: 0.006, length: 0.075, curl: 0.06, silhouette: null }, hangingFringe(rebGeo, 18000, (p, n) => (p[1] < 0.69 && p[0] > 0.12 && n[0] > 0.45 ? rose : null), 0.06, 13))

  // huaraches: a sole and woven straps following the foot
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
    K.cloth('sole', meshOf(sandal, { h: 0.0048 }), side(s, 'foot', 'toes'))
  }
}

// ── props ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** where a held thing sits in the fist (rest space), per side: inside the curled fingers */
export function fist(s: number) {
  const { e1, e2, e3, c } = handFrame(s)
  return { at: add(add(c, e1, 0.052), e3, 0.03), e1, e2, e3 }
}

/** a leaf blade: a pointed oval, bent a little along its length, lying in its (along, across) plane */
function leaf(len: number, wid: number, bend: number) {
  const sh = new THREE.Shape()
  sh.moveTo(0, 0)
  sh.bezierCurveTo(wid * 0.7, len * 0.15, wid * 0.55, len * 0.75, 0, len)
  sh.bezierCurveTo(-wid * 0.55, len * 0.75, -wid * 0.7, len * 0.15, 0, 0)
  const g = new THREE.ShapeGeometry(sh, 6)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / len
    const x = pos.getX(i) / wid
    // droop along, cup across
    pos.setZ(i, bend * len * y * y + 0.12 * wid * x * x)
  }
  g.computeVertexNormals()
  return g
}

/** the way the herbs point out of the right fist, at rest (forward and a little up) */
export function herbDir(): V3 {
  const { e1, e2 } = fist(1)
  return norm(add(e2, e1, -0.45))
}

function herbs(K: Kit) {
  // the ramo: a tied bundle of stems through the right fist, a spray of leaves out past the thumb
  const { at, e1 } = fist(1)
  const sd = herbDir()
  const rand = seeded(31)
  const stems: V3[][] = []
  const tips: V3[] = []
  const up = norm(cross(sd, e1))
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2
    const off = add(add([0, 0, 0], up, Math.cos(a) * 0.007), e1, Math.sin(a) * 0.007)
    const base = add(add(at, sd, -0.05 - rand() * 0.012), off)
    const mid = add(add(at, sd, 0.06), off, 1.4)
    const fan = add(add([0, 0, 0], up, (rand() - 0.5) * 0.09), e1, (rand() - 0.5) * 0.08)
    const tip = add(add(at, sd, 0.14 + rand() * 0.04), add(off, fan, 3))
    stems.push([base, mid, tip])
    tips.push(tip)
  }
  K.rigid('stem', keepUv(mergeGeos(stems.map((p) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), 6, 0.0042, 5, false)))), 'handR')
  // the tie: a red thread wound round the bundle just past the thumb
  K.rigid('tie', placed(new THREE.CylinderGeometry(0.017, 0.017, 0.018, 20), add(at, sd, 0.045), sd), 'handR')
  // leaves: along the upper stems and in a spray at their tips, pointing outward
  const leaves: THREE.BufferGeometry[] = []
  const Y = new THREE.Vector3()
  const Z = new THREE.Vector3()
  const X = new THREE.Vector3()
  const m = new THREE.Matrix4()
  const spray = add(at, sd, 0.12)
  for (let i = 0; i < 46; i++) {
    const st = stems[i % stems.length]!
    const t = i < 18 ? 1 : 0.45 + rand() * 0.5
    const root = t === 1 ? st[2]! : lerp3(st[1]!, st[2]!, (t - 0.45) / 0.55)
    const outward = norm(add(sub(root, spray), [rand() - 0.5, rand() - 0.5, rand() - 0.5], 0.03))
    const dir = norm(add(add(outward, sd, 0.9), [rand() - 0.5, rand() - 0.5, rand() - 0.5], 0.6))
    Y.set(...dir)
    Z.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(Y).normalize()
    X.crossVectors(Y, Z)
    const g = leaf(0.042 + rand() * 0.022, 0.018 + rand() * 0.01, 0.15 + rand() * 0.2)
    g.applyMatrix4(m.makeBasis(X, Y, Z).setPosition(...root))
    leaves.push(g)
  }
  K.rigid('leaf', keepUv(mergeGeos(leaves)), 'handR')
}

function sahumerio(K: Kit) {
  // a clay incense cup on a short handle, held level in the left fist, a bed of embers and a wisp of copal smoke
  const { at, e2 } = fist(-1)
  const fwd = norm([e2[0], 0, e2[2]])
  const cup: V3 = add(add(at, fwd, 0.14), [0, 0.035, 0])
  K.rigid('clay', meshOf([tube('handle', [add(at, fwd, -0.035), add(add(at, fwd, 0.1), [0, 0.018, 0])], [0.011, 0.013], 0)], { h: 0.003 }), 'handL')
  // lathed bottom to top: foot, outer wall to a rolled rim, then down the inner wall
  const prof = [
    [0.0, -0.045],
    [0.028, -0.045],
    [0.03, -0.04],
    [0.02, -0.032],
    [0.034, -0.02],
    [0.05, 0.0],
    [0.057, 0.02],
    [0.06, 0.028],
    [0.054, 0.03],
    [0.05, 0.018],
    [0.036, 0.0],
    [0.0, -0.005],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  K.rigid('clay', placed(new THREE.LatheGeometry(prof, 26), cup), 'handL')
  K.rigid('ember', placed(new THREE.CylinderGeometry(0.043, 0.043, 0.012, 22), add(cup, [0, 0.008, 0])), 'handL')
  // copal smoke: soft puffs blended into one rising, curling wisp
  const puffs: Part[] = []
  for (let i = 0; i < 12; i++) {
    const t = i / 11
    const c = add(cup, [0.022 * Math.sin(t * 6) - 0.015 * t, 0.03 + t * 0.26, 0.026 * Math.cos(t * 5) - 0.02])
    const r = 0.008 + 0.012 * t
    puffs.push(ellipsoid('puff', c, [r, r * 1.5, r], 0.02))
  }
  K.rigid('smoke', meshOf(puffs, { h: 0.004 }), 'handL')
}

/** thinned before Kit's own pass (a rigid piece, so its weights don't care) */
function lean(geo: THREE.BufferGeometry, error: number, normal: number) {
  const out = simplifyMesh(geo, { error, weights: { normal } })
  if (out !== geo) geo.dispose()
  return out
}

/** thin some pieces further than Kit does (hidden, or broad and smooth): the figure stays near ~30k triangles */
function thinner(K: Kit, error: Record<string, number | [number, number]>) {
  for (const p of K.pieces) {
    const e = error[p.key]
    if (e === undefined || !p.geo.index || p.geo.attributes.uv) continue
    // [error, normal weight]: a lighter normal weight where the piece is smooth and its vertex normals carry the shading
    const [err, normal] = typeof e === 'number' ? [e, SIMPLIFY.weights.normal!] : e
    const out = simplifyMesh(p.geo, { error: err, weights: { ...SIMPLIFY.weights, normal } })
    if (out !== p.geo) p.geo.dispose()
    p.geo = out
  }
}

export function buildCurandera(): Figure<string> {
  const K = new Kit()
  // skin only below the elbow sleeves
  K.bareArms(SLEEVE_UNTIL)
  // bare legs only below the calf (the enredo hides the rest), fine enough for the toes
  for (const s of SIDES) {
    const j = joints(s)
    K.add('skin', meshOf([cut(tube('shin', [j.ankle, j.calf, j.knee], [0.033, 0.047, 0.043], 0), [0, 0.34, 0], [0, 1, 0]), ...footParts(s)], { h: 0.0033 }), side(s, 'shin', 'foot', 'toes'))
  }
  K.neck()
  clothes(K)
  hair(K)
  mask(K)
  herbs(K)
  sahumerio(K)
  thinner(K, { skin: 0.0045, mask: 0.004, moon: [0.0045, 1.5], sleeve: [0.005, 1.5], hair: [0.006, 1.2], skirt: [0.0055, 1.0], sole: [0.007, 1.5], rebozo: [0.0065, 1.2], faja: [0.0065, 1.2], blouse: [0.0055, 1.5], clay: 0.005, smoke: [0.007, 1.2] })
  return K.done('curandera')
}
