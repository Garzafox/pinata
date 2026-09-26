// PROTOTYPE — throwaway look test on the prototype/pinata-animals branch: a mariachi in the piñata garden, wearing a
// turquoise-mosaic Tlaloc mask (the rain god: ring goggles, a lip bar with fangs, ear spools) under a charro sombrero.
// Built on the humans' body kit (../humano/body.ts, docs/pinata-humans.md): a traje de charro — a short open jacket,
// fitted trousers with a row of silver conchos down the seam, a moño, a belt, pointed botines — and a guitar on a
// strap, slung in front or on the back (see GUITAR_BONE). Picked from three looks (A Mosaico over B Madera, a painted
// wood mask with a trumpet, and C Vasija, the Templo Mayor jar with a guitarrón); all three are in commit 1c309d1.
// Poses and clips: ./pose.ts (the play clip reaches the guitar with a two-bone IK). Node-safe: baked on the dev
// server (see ../paper/bake.ts).
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../paper/sdf'
import {
  type BoneDef,
  BELLY,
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
  joints,
  meshOf,
  neckHole,
  norm,
  rbox,
  ringY,
  shoulders,
  side,
  strands,
  sub,
  unionOf,
} from '../humano/body'

/** one look now (the others are in the history, see the header); kept as a variant so pages that list variants still work */
export type MariachiVariant = 'A'

export const VARIANTS: { key: MariachiVariant; name: string }[] = [{ key: 'A', name: 'Mosaico · turquoise, sombrero, guitar' }]

export type Mariachi = Figure<MariachiVariant>

// ── shapes ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** a three.js primitive laid in place: axis y of the primitive → dir, centred at c */
function placed(geo: THREE.BufferGeometry, c: V3, dir: V3 = [0, 1, 0]) {
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(dir))))
  geo.translate(...c)
  return geo
}

/** thin tubes (strings, threads, a tassel), kept as they are: Kit thins only meshes without uvs */
function fine(paths: V3[][], r: number) {
  const g = strands(paths, r)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2))
  return g
}

/** points of a curve pushed onto a surface and lifted off it by `lift` */
function onSurface(f: (x: number, y: number, z: number) => number, pts: V3[], from: V3, lift: number): V3[] {
  return pts.map((p) => {
    const d = norm(sub(p, from))
    const { p: q, n } = hitSurface(f, add(from, d, 1.2), [-d[0], -d[1], -d[2]], 1.4)
    return add(q, n, lift)
  })
}

// ── the traje de charro ──────────────────────────────────────────────────────────────────────────────────────────
/** the jacket's front opening: half-width at height y (a V from the collar to the hem) */
export const OPEN_W = (y: number) => 0.03 + 0.3 * Math.max(0, 1.22 - y)
/** the jacket's hem (it stops at the waist, over the belt) */
export const JACKET_HEM = 0.905
/** the jacket sleeves run to here on the forearm (see sleeve in ../humano/body.ts) */
export const SLEEVE_UNTIL = 0.9

function suit(K: Kit) {
  K.bareArms()
  K.neck()

  // the white shirt: only its front shows, in the jacket's opening, with a rolled collar
  const shirt: Part[] = [CHEST(0.012), BELLY(0.01), ...shoulders(0.012), ringY('collar', [0.014, 1.235, 0], 0.057, 0.016, 0.012, 0.95)]
  K.cloth('shirt', meshOf(shirt, { h: 0.0085 }), TORSO)

  // the chaquetilla: short, fitted, open down the front in a V, grown from the same union as the shirt (shoulders too)
  const jacket = cut(unionOf('jacket', [CHEST(0.03), BELLY(0.026), ...shoulders(0.03)]), [0, JACKET_HEM, 0], [0, -1, 0])
  const opening: Part = { name: 'opening', k: 0, bc: [0.15, 1.05, 0], br: 0.4, dist: (x, y, z) => Math.max(0.03 - x, Math.abs(z) - OPEN_W(y)), info: NO_INFO }
  K.cloth('jacket', meshOf([jacket], { h: 0.0075, holes: [opening, neckHole(1.265, 0.07)], holeK: 0.012 }), TORSO)
  K.sleeves('sleeve', SLEEVE_UNTIL, [0.064, 0.052, 0.047])

  // fitted trousers in one piece, to the boots (so the seat and the crotch never split); legs blended small
  const waistTop = cut(BELLY(0.022), [0, 0.905, 0], [0, 1, 0])
  const trousers: Part[] = [HIPS(0.02), waistTop]
  for (const s of SIDES) {
    const j = joints(s)
    trousers.push(cut(tube('leg', [j.hip, j.knee, [0.002, 0.1, s * 0.1]], [0.078, 0.061, 0.064], 0.02), [0, 0.118, 0], [0, -1, 0]))
  }
  K.cloth('pants', meshOf(trousers, { h: 0.0075 }), ['pelvis', 'spine', ...both('thigh', 'shin')])

  // the piteado belt: a band standing clear of the waist, a buckle, and its tongue hanging at the left
  const waist = unionOf('waist', [HIPS(0.02), waistTop])
  const band = cut(cut(grown(waist, 0.013), [0, 0.9, 0], [0, 1, 0]), [0, 0.853, 0], [0, -1, 0])
  const front = hitSurface(fieldWith([band]), [0.5, 0.877, 0], [-1, 0, 0])
  const tongueTop = add(front.p, [0, -0.004, -0.045])
  const tongue = squashed(tube('tongue', [tongueTop, add(tongueTop, [0.006, -0.05, -0.008]), add(tongueTop, [0.004, -0.085, -0.004])], [0.012, 0.012, 0.011], 0.006), add(tongueTop, [0, -0.05, 0]), [1, 0, 0], 0.35)
  K.cloth('belt', meshOf([band, tongue], { h: 0.005 }), ['pelvis', 'spine'])
  K.cloth('buckle', meshOf([rbox('buckle', add(front.p, front.n, 0.004), [0.008, 0.027, 0.034], 0.006, 0)], { h: 0.003 }), ['pelvis', 'spine'])

  // the moño: a wide floppy bow at the collar with two tails lying on the shirt
  const bow: Part[] = [
    ellipsoid('knot', [0.098, 1.214, 0], [0.018, 0.021, 0.022], 0),
    ...SIDES.map((s) => ellipsoid('lobe', [0.092, 1.216, s * 0.058], [0.017, 0.036, 0.048], 0.012, [[1, 0, 0], norm([0, 1, s * 0.25]), norm([0, -s * 0.25, 1])])),
    ...SIDES.map((s) => squashed(tube('tail', [[0.1, 1.205, s * 0.01], [0.13, 1.16, s * 0.03], [0.15, 1.115, s * 0.046]], [0.013, 0.018, 0.021], 0.01), [0.13, 1.16, s * 0.03], [1, 0.3, 0], 0.4)),
  ]
  K.cloth('bow', meshOf(bow, { h: 0.0035 }), ['chest', 'neck'])

  // pointed botines: a heel, a vamp running to a pointed toe, a shaft under the trousers, a sole and a stacked heel
  for (const s of SIDES) {
    const z = s * 0.1
    const boot: Part[] = [
      ellipsoid('heel', [-0.03, 0.056, z], [0.05, 0.05, 0.056], 0),
      ellipsoid('vamp', [0.045, 0.05, z], [0.095, 0.045, 0.058], 0.04),
      squashed(tube('toe', [[0.08, 0.045, z], [0.2, 0.032, z + s * 0.004]], [0.052, 0.014], 0.03), [0.14, 0.04, z], [0, 1, 0], 0.62),
      tube('shaft', [[0, 0.07, z], [0.002, 0.2, z]], [0.058, 0.06], 0.04),
      ellipsoid('sole', [0.07, 0.016, z], [0.15, 0.01, 0.062], 0.01),
      rbox('stack', [-0.045, 0.02, z], [0.036, 0.02, 0.042], 0.006, 0.008),
    ]
    K.cloth('boot', meshOf(boot, { h: 0.0045 }), side(s, 'shin', 'foot'))
  }
}

// ── the eyes: whites in carved sockets, painted irises that glance and blink (see ./paint.ts) ─────────────────────
/** where the eyes sit on every mask: height and half-spacing (the paint reads these) */
export const EYE_Y = 1.6
export const EYE_Z = 0.074
export const EYE_R = 0.034

function eyeballs(K: Kit, eyes: { p: V3; n: V3 }[]) {
  for (const e of eyes) K.rigid('eye', placed(new THREE.SphereGeometry(EYE_R, 32, 20), add(e.p, e.n, -0.012)))
}

// ── the mask and the sombrero ──────────────────────────────────────────────────────────────────────────────────────────────────
/** A's sombrero: the brim's height and the crown's axis */
export const HAT: V3 = [0.04, 1.705, 0]

function sombrero(): THREE.BufferGeometry {
  // one closed profile turned about the axis: crown top, crown, the brim rising to a rolled edge, and back underneath
  const pts: [number, number][] = [
    [0, 0.235],
    [0.07, 0.23],
    [0.115, 0.22],
    [0.138, 0.195],
    [0.156, 0.11],
    [0.175, 0.03],
    [0.2, 0.012],
  ]
  for (let i = 1; i <= 10; i++) {
    const r = 0.2 + i * 0.022
    pts.push([r, 0.012 + 0.07 * (i / 10) ** 2.2])
  }
  pts.push([0.432, 0.1], [0.44, 0.096], [0.442, 0.078], [0.432, 0.07])
  for (let i = 10; i >= 0; i--) {
    const r = 0.2 + i * 0.022
    pts.push([r - 0.004, -0.002 + 0.066 * (i / 10) ** 2.2])
  }
  pts.push([0.19, -0.006], [0.0, -0.006])
  // three.js turns the profile with its faces outward when it runs bottom to top (as a vase's does): written from
  // the crown down, it came out inside-out, and from above the crown was see-through
  const geo = new THREE.LatheGeometry(
    pts.reverse().map(([r, y]) => new THREE.Vector2(r, y)),
    72,
  )
  geo.translate(...HAT)
  return geo
}

function build(): Mariachi {
  const K = new Kit([GUITAR_BONE, TONGUE_BONE])
  suit(K)

  // a carved block, flat-faced, with square tabs behind the ear spools; the nose is part of the mosaic
  const C0: V3 = [0.04, 1.54, 0]
  const core: Part[] = [rbox('head', C0, [0.15, 0.215, 0.158], 0.08, 0), ...SIDES.map((s) => rbox('tab', [0.005, 1.47, s * 0.148], [0.06, 0.085, 0.03], 0.012, 0.02))]
  const plain = fieldOf(core)
  core.push(tube('nose', [[0.186, 1.58, 0], [0.198, 1.525, 0], [0.206, 1.49, 0]], [0.016, 0.02, 0.024], 0.016))
  core.push(ellipsoid('nostrils', [0.206, 1.482, 0], [0.018, 0.016, 0.034], 0.012))
  const eyes = SIDES.map((s) => hitSurface(plain, [0.6, EYE_Y, s * EYE_Z], [-1, 0, 0]))
  const mouth = rbox('mouth', [0.2, 1.405, 0], [0.05, 0.03, 0.084], 0.012, 0)
  const sockets = eyes.map((e) => ellipsoid('socket', add(e.p, e.n, 0.008), [0.042, 0.042, 0.042], 0))
  K.rigid('mask', meshOf(core, { h: 0.006, holes: [...sockets, mouth], holeK: 0.006 }))
  eyeballs(K, eyes)

  // orange goggles round the eyes
  for (const e of eyes) K.rigid('goggle', placed(new THREE.TorusGeometry(0.05, 0.015, 14, 48).rotateX(Math.PI / 2), add(e.p, e.n, 0.003), e.n))

  // the lip bar, curling up at the ends like a moustache, over a row of teeth with the fangs at the corners
  const lip: V3[] = [[0.165, 1.5, -0.135], [0.196, 1.468, -0.112], [0.214, 1.453, -0.055], [0.218, 1.45, 0], [0.214, 1.453, 0.055], [0.196, 1.468, 0.112], [0.165, 1.5, 0.135]]
  K.rigid('lip', meshOf([tube('lip', lip, lip.map(() => 0.02), 0)], { h: 0.004 }))
  const teeth: Part[] = []
  for (const s of SIDES) {
    teeth.push(tube('fang', [[0.205, 1.44, s * 0.074], [0.212, 1.4, s * 0.073], [0.2, 1.358, s * 0.068]], [0.013, 0.009, 0.0025], 0))
    teeth.push(tube('tooth', [[0.206, 1.44, s * 0.024], [0.208, 1.415, s * 0.024]], [0.011, 0.0095], 0))
  }
  K.rigid('tooth', meshOf(teeth, { h: 0.003 }))
  // two small lower teeth, pointing up, spread wider than the upper incisors
  const lower = SIDES.map((s) => tube('low', [[0.2, 1.372, s * 0.045], [0.203, 1.392, s * 0.045]], [0.009, 0.0025], 0))
  K.rigid('tooth', meshOf(lower, { h: 0.003 }))
  // a tongue lying in the carved mouth, on its own bone: the mask stays still, and this moves as he sings
  // (behind the incisors, so its tip never goes through them)
  const tongue = squashed(tube('tongue', [[0.148, 1.383, 0], [0.164, 1.386, 0], [0.176, 1.384, 0]], [0.028, 0.031, 0.02], 0), [0.163, 1.385, 0], [0, 1, 0], 0.4)
  K.rigid('tongue', meshOf([tongue], { h: 0.003 }), TONGUE_BONE.name)

  // ear spools: a disc with a rim and a boss, on each tab
  for (const s of SIDES) {
    const at: V3 = [0.02, 1.48, s * 0.19]
    K.rigid('spool', placed(new THREE.CylinderGeometry(0.056, 0.056, 0.016, 40), at, [0, 0, s]))
    K.rigid('spool', placed(new THREE.TorusGeometry(0.056, 0.009, 10, 40).rotateX(Math.PI / 2), add(at, [0, 0, s * 0.008]), [0, 0, s]))
    K.rigid('goggle', placed(new THREE.CylinderGeometry(0.02, 0.024, 0.03, 24), add(at, [0, 0, s * 0.012]), [0, 0, s]))
  }

  // the topper: a charro sombrero on the crown
  K.rigid('hat', sombrero())
  guitar(K, GUITAR)
  return K.done('A' as const)
}

// ── the guitar: it rides a bone of its own, on the chest ───────────────────────────────────────────────────────
/**
 * The guitar's bone: a child of the chest on the torso's vertical axis. The guitar is built slung in front; turning
 * this bone half round carries it to the back. The stage turns it (see MariachiStage); the strap lies on the jacket,
 * so there is one for each place, riding the chest (see guitar()).
 */
export const GUITAR_BONE: BoneDef = { name: 'guitar', parent: 'chest', pivot: [-0.004, 1.02, 0] }

/** the tongue's bone: hinged at the back of the carved mouth, so turning it about z lifts the tip */
export const TONGUE_BONE: BoneDef = { name: 'tongue', parent: 'head', pivot: [0.146, 1.382, 0] }

export interface GuitarSpec {
  /** the lower bout's radius, the upper's, and how far apart their centres are */
  lower: number
  upper: number
  span: number
  depth: number
  neck: number
  /** where the lower bout's centre sits (the back of the body against the belly), and the neck's direction */
  at: V3
  neckDir: V3
  face: V3
  /** the soundhole's radius */
  hole: number
}

export const GUITAR: GuitarSpec = { lower: 0.135, upper: 0.102, span: 0.168, depth: 0.08, neck: 0.28, at: [0.19, 0.88, 0.07], neckDir: [0.04, 0.52, -0.85], face: [1, 0.12, 0.12], hole: 0.038 }

/** the guitar's frame: local x across the body, y up the neck, z out of the face; origin the lower bout's centre */
export function guitarFrame(g: GuitarSpec) {
  const z = new THREE.Vector3(...norm(g.face))
  const y0 = new THREE.Vector3(...norm(g.neckDir))
  const y = y0.sub(z.clone().multiplyScalar(y0.dot(z))).normalize()
  const x = y.clone().cross(z)
  const m = new THREE.Matrix4().makeBasis(x, y, z)
  m.setPosition(...g.at)
  return m
}

function guitarShape(g: GuitarSpec) {
  // the half-width at each height: two circles, smoothly maxed (the waist between them)
  const w = (y: number) => {
    const a = Math.sqrt(Math.max(0, g.lower ** 2 - y * y))
    const b = Math.sqrt(Math.max(0, g.upper ** 2 - (y - g.span) ** 2))
    const k = 0.03
    const h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.max(a, b) + h * h * k * 0.25
  }
  const y0 = -g.lower
  const y1 = g.span + g.upper
  const N = 48
  const shape = new THREE.Shape()
  const right: [number, number][] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    // denser near the ends, where the outline turns fast
    const y = y0 + (y1 - y0) * (0.5 - 0.5 * Math.cos(t * Math.PI))
    right.push([w(y), y])
  }
  shape.moveTo(0, y0)
  for (const [x, y] of right) shape.lineTo(x, y)
  for (const [x, y] of right.slice().reverse()) shape.lineTo(-x, y)
  return shape
}

function guitar(K: Kit, g: GuitarSpec) {
  const m = guitarFrame(g)
  const put = (key: string, geo: THREE.BufferGeometry) => {
    geo.applyMatrix4(m)
    K.rigid(key, geo, GUITAR_BONE.name)
  }
  const shape = guitarShape(g)
  const bevel = 0.008
  put('instWood', new THREE.ExtrudeGeometry(shape, { depth: g.depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: 0.006, bevelSegments: 3, curveSegments: 8 }).translate(0, 0, bevel))
  const face = g.depth + 2 * bevel
  put('instTop', new THREE.ShapeGeometry(shape).translate(0, 0, face + 0.0006))
  const holeY = g.span * 0.72
  put('instHole', new THREE.CircleGeometry(g.hole, 40).translate(0, holeY, face + 0.0012))
  put('instInlay', new THREE.RingGeometry(g.hole + 0.002, g.hole + 0.011, 48).translate(0, holeY, face + 0.0012))
  const bridgeY = -g.lower * 0.45
  put('instBoard', new THREE.BoxGeometry(g.lower * 0.75, 0.016, 0.008).translate(0, bridgeY, face + 0.004))
  // the neck from the upper bout, the fretboard on it, the headstock tilted back
  const top = g.span + g.upper
  const neckLen = g.neck
  put('instWood', new THREE.BoxGeometry(0.042, neckLen + 0.02, 0.026).translate(0, top + neckLen / 2 - 0.01, face - 0.016))
  put('instBoard', new THREE.BoxGeometry(0.046, neckLen + g.upper * 0.6, 0.007).translate(0, top + (neckLen - g.upper * 0.6) / 2, face + 0.0035))
  const head = new THREE.BoxGeometry(0.058, 0.075, 0.016)
  head.rotateX(-0.25)
  put('instWood', head.translate(0, top + neckLen + 0.035, face - 0.02))
  // six strings from the bridge to the headstock
  const strs: V3[][] = []
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.0065
    const a = new THREE.Vector3(x * 1.3, bridgeY, face + 0.009).applyMatrix4(m)
    const b = new THREE.Vector3(x, top + neckLen, face + 0.009).applyMatrix4(m)
    strs.push([a.toArray() as V3, b.toArray() as V3])
  }
  K.rigid('instString', fine(strs, 0.0011), GUITAR_BONE.name)

  // The strap lies on the jacket, so it can't turn with the guitar: one for each place, riding the chest (the stage
  // shows the one that matches, swapping them as the guitar passes the side). Slung in front, it runs from the neck's
  // heel over the left shoulder, down the back and round the right side to the tail; on the back, the guitar turned
  // half round (see GUITAR_BONE), from the heel over the right shoulder, across the chest clear of the moño, round the
  // left side to the tail.
  const heel = new THREE.Vector3(0, top, g.depth / 2).applyMatrix4(m).toArray() as V3
  const tail = new THREE.Vector3(0, -g.lower - 0.004, g.depth / 2).applyMatrix4(m).toArray() as V3
  const behind = (p: V3): V3 => [2 * GUITAR_BONE.pivot[0] - p[0], p[1], 2 * GUITAR_BONE.pivot[2] - p[2]]
  const jacket = fieldOf([CHEST(0.03), BELLY(0.026), ...shoulders(0.03), HIPS(0.034)])
  const strap = (key: string, ends: [V3, V3], via: V3[]) => {
    const pts = [ends[0], ...onSurface(jacket, via, [0, 1.02, 0], 0.014), ends[1]]
    K.rigid(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 90, 0.009, 8, false), 'chest')
  }
  strap('instStrap', [heel, tail], [[0.1, 1.2, -0.13], [0.0, 1.29, -0.12], [-0.1, 1.2, -0.08], [-0.14, 1.04, 0.0], [-0.12, 0.9, 0.09], [-0.02, 0.86, 0.16], [0.1, 0.85, 0.14]])
  strap('instStrapBack', [behind(heel), behind(tail)], [[-0.1, 1.2, 0.12], [-0.01, 1.29, 0.13], [0.08, 1.21, 0.14], [0.14, 1.1, 0.07], [0.15, 0.98, -0.02], [0.12, 0.89, -0.1], [0.02, 0.86, -0.16], [-0.1, 0.85, -0.14]])
}

export function buildMariachi(_variant: MariachiVariant = 'A'): Mariachi {
  return build()
}
