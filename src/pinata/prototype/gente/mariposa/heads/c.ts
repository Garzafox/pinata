// PROTOTYPE — throwaway look test (see ./index.ts): Mariposa's head option C, "Alebrije", in three variations. The
// garden's human formula taken literally: the whole head is a carved and painted copal-wood monarch, a creature
// helmet-mask in the Oaxacan alebrije manner (see ./c.paint.ts). A big round black head, two round compound-eye domes
// set in turquoise rims (painted pupils that glance and blink), a small curled proboscis between them, two long
// club-tipped antennae on the 'antR' / 'antL' bones, short dark braids with orange bows peeking out at the back.
// The user liked it and asked for variations: the eyes closer together, a shorter neck, a smaller necklace. So in all
// three the domes face forward with a narrow gap, the helmet sits low on her neck, and the collar is slim:
//   C1 · faithful fix     the head as it was with only those three changes; a slim fuzzy dotted ruff
//   C2 · round and cute   a rounder helmet, bigger domes nearly touching, an orange face plate; a string of beads
//   C3 · shows her face   a smaller helmet like a hood, the domes big goggles over her eyes, her cheeks, nose, smile
//                         and chin below; a slim piped collar
// Node-safe: baked on the dev server.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, hitSurface, squashed, tube } from '../../../paper/sdf'
import { NO_INFO, SIDES, add, cross, lerp3, meshOf, mergeGeos, norm, sub, vnoise } from '../../../humano/body'
import { simplifyMesh } from '../../../paper/simplify'
import type { Kit } from '../../../humano/body'
import type { MariposaHead } from './index'

const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const smax = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.max(a, b) + h * h * k * 0.25
}

/** thinned harder than Kit's own pass: the helmet is a big smooth shell and all its pattern is painted */
function lean(geo: THREE.BufferGeometry, error: number) {
  const out = simplifyMesh(geo, { error, weights: { normal: 1.8 } })
  if (out !== geo) geo.dispose()
  return out
}
/** three.js primitives merged, tagged with uvs so Kit leaves them as they are */
function kept(geos: THREE.BufferGeometry[]) {
  const g = mergeGeos(geos)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2))
  return g
}

// ── the variations' measurements (./c.paint.ts paints from them) ──────────────────────────────────────────────────
export type CKey = 'C1' | 'C2' | 'C3'
export interface CSpec {
  /** piece-key prefix: 'c1' → c1Mask, c1Eye… */
  pre: string
  name: string
  helm: {
    c: V3
    r: V3
    /** the lower edge: low round the back, riding up in front */
    back: number
    front: number
    /** where along x the edge rises */
    rise: [number, number]
  }
  eye: {
    R: number
    /** the dome's direction from the helmet's centre (right side; z mirrored) */
    dir: V3
    /** how deep the sphere's centre sits under the helmet's surface */
    sink: number
    /** the carved rim's tube radius */
    rim: number
  }
  /** the proboscis: its height, coil radius and wire radius */
  coil: { y: number; R: number; r: number }
  /** the girl's face under the front edge: the chin (C1, C2) or her whole lower face (C3, with a nose and cheeks) */
  face: { c: V3; r: V3; mouth: number; smile: number; nose?: { c: V3; r: V3 } }
  /** the neck's collar */
  collar: { kind: 'ruff' | 'beads' | 'band'; y: number; R: number; r: number; n?: number }
  /** the antennae's roots: the direction from the helmet's centre (right side) */
  ant: V3
  /** the braids: moved down by dy */
  braid: { dy: number }
}

export const C_SPECS: Record<CKey, CSpec> = {
  C1: {
    pre: 'c1',
    name: 'C1 · faithful fix',
    helm: { c: [0.035, 1.488, 0], r: [0.195, 0.2, 0.207], back: 1.296, front: 1.39, rise: [0.0, 0.2] },
    eye: { R: 0.092, dir: [0.845, 0.1, 0.525], sink: 0.036, rim: 0.0085 },
    coil: { y: 1.41, R: 0.022, r: 0.006 },
    face: { c: [0.078, 1.378, 0], r: [0.094, 0.078, 0.098], mouth: 1.347, smile: 22 },
    collar: { kind: 'ruff', y: 1.276, R: 0.058, r: 0.0145 },
    ant: [0.28, 1, 0.3],
    braid: { dy: -0.056 },
  },
  C2: {
    pre: 'c2',
    name: 'C2 · round and cute',
    helm: { c: [0.03, 1.5, 0], r: [0.212, 0.212, 0.216], back: 1.296, front: 1.393, rise: [0.0, 0.2] },
    eye: { R: 0.106, dir: [0.87, 0.13, 0.5], sink: 0.042, rim: 0.0085 },
    coil: { y: 1.408, R: 0.021, r: 0.0058 },
    face: { c: [0.086, 1.383, 0], r: [0.096, 0.08, 0.1], mouth: 1.35, smile: 20 },
    collar: { kind: 'beads', y: 1.274, R: 0.063, r: 0.0105, n: 18 },
    ant: [0.26, 1, 0.3],
    braid: { dy: -0.054 },
  },
  C3: {
    pre: 'c3',
    name: 'C3 · shows her face',
    helm: { c: [0.02, 1.54, 0], r: [0.185, 0.178, 0.196], back: 1.37, front: 1.49, rise: [-0.04, 0.11] },
    eye: { R: 0.084, dir: [0.87, -0.12, 0.5], sink: 0.03, rim: 0.0078 },
    coil: { y: 1.61, R: 0.0, r: 0.0 },
    face: { c: [0.042, 1.418, 0], r: [0.155, 0.128, 0.152], mouth: 1.366, smile: 16, nose: { c: [0.196, 1.422, 0], r: [0.022, 0.018, 0.024] } },
    collar: { kind: 'band', y: 1.276, R: 0.06, r: 0.0105 },
    ant: [0.2, 1, 0.3],
    braid: { dy: -0.03 },
  },
}

/** everything measured off a variation's helmet: its edge, the domes, the proboscis, the antennae */
function measure(S: CSpec) {
  const H = S.helm
  const edge = (x: number) => H.back + (H.front - H.back) * smooth(H.rise[0], H.rise[1], x)
  const core: Part = ellipsoid('cHelm', H.c, H.r, 0)
  const plain = fieldOf([core])
  const eyes = SIDES.map((s) => {
    const dir = norm([S.eye.dir[0], S.eye.dir[1], s * S.eye.dir[2]])
    const { p, n } = hitSurface(plain, add(H.c, dir, 0.5), [-dir[0], -dir[1], -dir[2]])
    return { s, p, n, c: add(p, n, -S.eye.sink) }
  })
  const coilHit = hitSurface(plain, [0.6, S.coil.y, 0], [-1, 0, 0]).p
  const coil: V3 = [coilHit[0] + 0.004, S.coil.y, 0]
  const antPath = (s: number): V3[] => {
    const d = norm([S.ant[0], S.ant[1], s * S.ant[2]])
    const { p: r0 } = hitSurface(plain, add(H.c, d, 0.5), [-d[0], -d[1], -d[2]])
    const o = (dx: number, dy: number, dz: number): V3 => add(r0, [dx, dy, s * dz])
    return [o(-0.004, -0.012, -0.004), o(0.004, 0.06, 0.02), o(0.018, 0.14, 0.055), o(0.04, 0.205, 0.1), o(0.07, 0.25, 0.15), o(0.1, 0.27, 0.19)]
  }
  return { S, core, edge, eyes, coil, antPath }
}
export type CGeo = ReturnType<typeof measure>
export const C_GEO: Record<CKey, CGeo> = { C1: measure(C_SPECS.C1), C2: measure(C_SPECS.C2), C3: measure(C_SPECS.C3) }

export const C_ANT_R = 0.0085
export const C_CLUB = { len: 0.036, r: 0.021 }

// ── the braids ───────────────────────────────────────────────────────────────────────────────────────────────────
function braidParts(dy: number): { hair: Part[]; bows: Part[] } {
  const hair: Part[] = []
  const bows: Part[] = []
  for (const s of SIDES) {
    const path: V3[] = ([[-0.05, 1.395, s * 0.1], [-0.08, 1.335, s * 0.135], [-0.105, 1.285, s * 0.152], [-0.125, 1.235, s * 0.16]] as V3[]).map((p) => add(p, [0, dy, 0]))
    let prev = path[0]!
    let n = 0
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!
      const b = path[i]!
      const steps = Math.ceil(Math.hypot(...sub(b, a)) / 0.021)
      for (let k = 1; k <= steps; k++) {
        const p = lerp3(a, b, k / steps)
        const lr = n++ % 2 ? 1 : -1
        const dir = norm(sub(p, prev))
        const sd = norm(cross(dir, [1, 0, 0]))
        const r = 0.021 - 0.005 * ((i - 1 + k / steps) / (path.length - 1))
        const q = add(p, sd, lr * 0.0045)
        hair.push(squashed(ellipsoid('lobe', q, [r, r, r], 0.005), q, dir, 0.8))
        prev = p
      }
    }
    const end = path[path.length - 1]!
    const dir = norm(sub(end, path[path.length - 2]!))
    hair.push(tube('tuft', [end, add(end, dir, 0.036)], [0.015, 0.005], 0.01))
    const tie = add(end, dir, -0.006)
    hair.push(ellipsoid('tie', tie, [0.013, 0.013, 0.013], 0.005))
    // the bow on the braid's front (toward +x)
    let out = norm(cross(dir, [0, 0, 1]))
    if (out[0] < 0) out = [-out[0], -out[1], -out[2]]
    const at = add(tie, out, 0.016)
    bows.push(ellipsoid('knot', at, [0.008, 0.009, 0.009], 0.004))
    for (const w of [1, -1]) {
      const lobe = add(at, [0, 0.004, w * 0.019])
      bows.push(ellipsoid('loop', lobe, [0.007, 0.012, 0.016], 0.006, [[1, 0, 0], norm([0, 1, w * 0.35]), norm([0, -w * 0.35, 1])]))
    }
  }
  return { hair, bows }
}

// ── the head ─────────────────────────────────────────────────────────────────────────────────────────────────────
function build(G: CGeo, K: Kit) {
  const { S, core, edge } = G
  const key = (k: string) => S.pre + k
  // the helmet: a round head, its lower edge rounded off, riding up in front
  const helm: Part = { ...core, br: core.br + 0.02, dist: (x, y, z) => smax(core.dist(x, y, z), edge(x) - y, 0.014) }
  K.rigid(key('Mask'), lean(meshOf([helm], { h: 0.0055 }), 0.0022))

  // the eye domes and their carved rims
  const domes: THREE.BufferGeometry[] = []
  const rims: THREE.BufferGeometry[] = []
  for (const e of G.eyes) {
    domes.push(new THREE.SphereGeometry(S.eye.R, 26, 18).translate(...e.c))
    // the rim sits where the sphere meets the helmet: a circle of radius √(R² − d²) at d from its centre
    const d = S.eye.sink
    const rr = Math.sqrt(S.eye.R * S.eye.R - d * d)
    const ring = new THREE.TorusGeometry(rr + 0.003, S.eye.rim, 7, 34)
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...e.n)))
    ring.translate(...add(e.p, e.n, -0.004))
    rims.push(ring)
  }
  K.rigid(key('Eye'), kept(domes))
  K.rigid(key('Rim'), kept(rims))

  // the proboscis: a watch-spring coil in the face's plane, its outer end rising into the face (C3 has none: her nose)
  if (S.coil.R > 0) {
    const coil: V3[] = []
    const N = 40
    const turns = 1.75
    for (let i = 0; i <= N; i++) {
      const f = i / N
      const a = Math.PI / 2 + f * turns * Math.PI * 2
      const R = S.coil.R * (1 - 0.72 * f)
      coil.push(add(G.coil, [0.002 * (1 - f), R * Math.sin(a) + 0.004, R * Math.cos(a)]))
    }
    coil.unshift(add(coil[0]!, [-0.012, 0.01, 0]))
    K.rigid(key('Coil'), new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil.map((p) => new THREE.Vector3(...p))), 44, S.coil.r, 6, false))
  }

  // the girl's face under the front edge
  const F = S.face
  const face: Part[] = [ellipsoid('face', F.c, F.r, 0)]
  if (F.nose) face.push(ellipsoid('nose', F.nose.c, F.nose.r, 0.018))
  K.rigid(key('Face'), lean(meshOf(face, { h: 0.004 }), 0.0022))

  // the collar round her neck, on the neck's bone, sitting on the top's neckline
  const C = S.collar
  if (C.kind === 'beads') {
    // a string of round beads, dipping a little in front
    const n = C.n ?? 18
    const beads: THREE.BufferGeometry[] = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const dip = -0.012 * (0.5 + 0.5 * Math.cos(a))
      beads.push(new THREE.SphereGeometry(C.r, 9, 6).translate(0.004 + C.R * Math.cos(a) * 0.96, C.y + dip, C.R * Math.sin(a)))
    }
    K.rigid(key('Collar'), kept(beads), 'neck')
  } else {
    const ring: Part = {
      name: 'collar',
      k: 0,
      bc: [0.004, C.y, 0],
      br: C.R + C.r + 0.02,
      dist: (x, y, z) => {
        const dip = -0.008 * clamp01(0.5 + 0.5 * (x - 0.004) / C.R)
        return Math.hypot(Math.hypot((x - 0.004) / 0.96, z) - C.R, (y - C.y - dip) * (C.kind === 'ruff' ? 1.1 : 0.9)) - C.r
      },
      info: NO_INFO,
    }
    const fuzz = (x: number, y: number, z: number) => 0.002 - 0.006 * vnoise(x * 80, y * 80, z * 80)
    const mesh = C.kind === 'ruff' ? meshOf([ring], { h: 0.0032, bumps: fuzz }) : meshOf([ring], { h: 0.0032 })
    K.rigid(key('Collar'), lean(mesh, 0.0022), 'neck')
  }

  // the antennae, each on its bone: a stalk, a socket at the root, a long club at the tip
  for (const s of SIDES) {
    const pts = G.antPath(s)
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
    const stalk = new THREE.TubeGeometry(curve, 28, C_ANT_R, 8, false)
    const tip = curve.getPoint(1)
    const tdir = curve.getTangent(1).normalize()
    const club = new THREE.SphereGeometry(1, 16, 12).scale(C_CLUB.r, C_CLUB.len, C_CLUB.r)
    club.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tdir))
    club.translate(tip.x + tdir.x * C_CLUB.len * 0.6, tip.y + tdir.y * C_CLUB.len * 0.6, tip.z + tdir.z * C_CLUB.len * 0.6)
    const boss = new THREE.SphereGeometry(0.02, 12, 8).scale(1, 0.55, 1)
    const up = new THREE.Vector3(...norm(sub(pts[1]!, pts[0]!)))
    boss.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up))
    boss.translate(...pts[0]!).translate(up.x * 0.006, up.y * 0.006, up.z * 0.006)
    K.rigid(key('Antenna'), kept([stalk, club, boss]), s > 0 ? 'antR' : 'antL')
  }

  // two short braids peeking out under the back, orange bows on their fronts (they barely bend: thinned first)
  const { hair, bows } = braidParts(S.braid.dy)
  K.cloth(key('Hair'), lean(meshOf(hair, { h: 0.0045 }), 0.004), ['head', 'neck', 'chest'])
  K.cloth(key('Bow'), meshOf(bows, { h: 0.0035 }), ['head', 'neck', 'chest'])
}

/** the three variations of the alebrije head (the user liked it and asked for more) */
export const C_HEADS: Record<CKey, MariposaHead> = {
  C1: { name: C_SPECS.C1.name, build: (K) => build(C_GEO.C1, K) },
  C2: { name: C_SPECS.C2.name, build: (K) => build(C_GEO.C2, K) },
  C3: { name: C_SPECS.C3.name, build: (K) => build(C_GEO.C3, K) },
}
