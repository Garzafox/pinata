// PROTOTYPE — throwaway look test (see ./index.ts): Mariposa's head option C, "Alebrije". The garden's human formula
// taken literally: the whole head is a carved and painted copal-wood monarch, a creature helmet-mask in the Oaxacan
// alebrije manner (see ./c.paint.ts). A big round black head, two huge round compound-eye domes set in turquoise rims
// (painted pupils that glance and blink), a small curled proboscis between them, two long club-tipped antennae on the
// 'antR' / 'antL' bones. The helmet's front edge rides up so the girl's own chin and small smile show under it; two
// short dark braids with orange bows on their fronts peek out at the back. Node-safe: baked on the dev server.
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

// ── the measurements (./c.paint.ts paints from them) ─────────────────────────────────────────────────────────────
export const C_HELM = {
  c: [0.035, 1.548, 0] as V3,
  r: [0.195, 0.2, 0.207] as V3,
  /** the lower edge: low round the back and sides, riding up in front over the chin */
  back: 1.356,
  front: 1.452,
  /** where along x the edge rises */
  rise: [0.0, 0.2] as [number, number],
}
export const cEdge = (x: number) => C_HELM.back + (C_HELM.front - C_HELM.back) * smooth(C_HELM.rise[0], C_HELM.rise[1], x)

const HELM_CORE: Part = ellipsoid('cHelm', C_HELM.c, C_HELM.r, 0)
const PLAIN = fieldOf([HELM_CORE])

/** the compound-eye domes: a sphere set into the helmet each side, facing out and forward (s = +1 the figure's right) */
export const C_EYE_R = 0.094
export const C_EYES = SIDES.map((s) => {
  const dir = norm([0.74, 0.1, s * 0.66])
  const { p, n } = hitSurface(PLAIN, add(C_HELM.c, dir, 0.5), [-dir[0], -dir[1], -dir[2]])
  return { s, p, n, c: add(p, n, -0.036) }
})

/** the proboscis: a flat coil on the face's front between the eyes' lower halves */
export const C_COIL = { c: [0, 1.472, 0] as V3, R: 0.023, r: 0.0062 }
{
  const { p } = hitSurface(PLAIN, [0.6, C_COIL.c[1], 0], [-1, 0, 0])
  C_COIL.c = [p[0] + 0.004, C_COIL.c[1], 0]
}

/** the girl's chin under the helmet's front edge, with her smile on it */
export const C_CHIN = { c: [0.078, 1.44, 0] as V3, r: [0.094, 0.078, 0.098] as V3, mouth: 1.409 }

/** the fuzzy collar round her neck (the monarch's furry thorax), riding the neck */
export const C_RUFF = { c: [0.004, 1.322, 0] as V3, R: 0.068, r: 0.036 }

/** the antennae: roots on the crown, clubs at the tips; each rides its own bone */
export function cAntennaPath(s: number): V3[] {
  const { p } = hitSurface(PLAIN, add(C_HELM.c, norm([0.3, 1, s * 0.34]), 0.5), norm([-0.3, -1, -s * 0.34]))
  const r0 = p
  const o = (dx: number, dy: number, dz: number): V3 => add(r0, [dx, dy, s * dz])
  return [o(-0.004, -0.012, -0.004), o(0.004, 0.06, 0.02), o(0.018, 0.14, 0.055), o(0.04, 0.205, 0.1), o(0.07, 0.25, 0.15), o(0.1, 0.27, 0.19)]
}
export const C_ANT_R = 0.0085
export const C_CLUB = { len: 0.036, r: 0.021 }

// ── the braids ───────────────────────────────────────────────────────────────────────────────────────────────────
function braidParts(): { hair: Part[]; bows: Part[] } {
  const hair: Part[] = []
  const bows: Part[] = []
  for (const s of SIDES) {
    const path: V3[] = [[-0.05, 1.395, s * 0.1], [-0.08, 1.335, s * 0.135], [-0.105, 1.285, s * 0.152], [-0.125, 1.235, s * 0.16]]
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
function build(K: Kit) {
  // the helmet: a round head, its lower edge rounded off, riding up in front
  const helm: Part = {
    ...HELM_CORE,
    br: HELM_CORE.br + 0.02,
    dist: (x, y, z) => smax(HELM_CORE.dist(x, y, z), cEdge(x) - y, 0.014),
  }
  K.rigid('cMask', lean(meshOf([helm], { h: 0.0055 }), 0.0035))

  // the eye domes and their carved rims
  const domes: THREE.BufferGeometry[] = []
  const rims: THREE.BufferGeometry[] = []
  for (const e of C_EYES) {
    domes.push(new THREE.SphereGeometry(C_EYE_R, 28, 20).translate(...e.c))
    // the rim sits where the sphere meets the helmet: a circle of radius √(R² − d²) at d from its centre
    const d = 0.036
    const rr = Math.sqrt(C_EYE_R * C_EYE_R - d * d)
    const ring = new THREE.TorusGeometry(rr + 0.003, 0.0085, 7, 36)
    ring.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...e.n)))
    ring.translate(...add(e.p, e.n, -0.004))
    rims.push(ring)
  }
  K.rigid('cEye', kept(domes))
  K.rigid('cRim', kept(rims))

  // the proboscis: a watch-spring coil in the face's plane, its outer end rising into the face
  const coil: V3[] = []
  const N = 40
  const turns = 1.75
  for (let i = 0; i <= N; i++) {
    const f = i / N
    const a = Math.PI / 2 + f * turns * Math.PI * 2
    const R = C_COIL.R * (1 - 0.72 * f)
    coil.push(add(C_COIL.c, [0.002 * (1 - f), R * Math.sin(a) * 1.0 + 0.004, R * Math.cos(a)]))
  }
  coil.unshift(add(coil[0]!, [-0.012, 0.01, 0]))
  const coilGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil.map((p) => new THREE.Vector3(...p))), 48, C_COIL.r, 6, false)
  K.rigid('cCoil', coilGeo)

  // the girl's chin under the front edge
  K.rigid('cFace', meshOf([ellipsoid('chin', C_CHIN.c, C_CHIN.r, 0)], { h: 0.004 }))

  // the fuzzy collar round her neck: a lumpy ring of fur, on the neck's bone
  const { c: rc, R: rR, r: rr } = C_RUFF
  const ruff: Part = {
    name: 'ruff',
    k: 0,
    bc: rc,
    br: rR + rr + 0.01,
    dist: (x, y, z) => Math.hypot(Math.hypot((x - rc[0]) / 0.95, z - rc[2]) - rR, (y - rc[1]) * 1.25) - rr,
    info: NO_INFO,
  }
  const fuzz = (x: number, y: number, z: number) => 0.004 - 0.012 * vnoise(x * 60, y * 60, z * 60)
  K.rigid('cRuff', lean(meshOf([ruff], { h: 0.0045, bumps: fuzz }), 0.0032), 'neck')

  // the antennae, each on its bone: a stalk, a socket at the root, a long club at the tip
  for (const s of SIDES) {
    const pts = cAntennaPath(s)
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
    const stalk = new THREE.TubeGeometry(curve, 30, C_ANT_R, 8, false)
    const tip = curve.getPoint(1)
    const tdir = curve.getTangent(1).normalize()
    const club = new THREE.SphereGeometry(1, 16, 12).scale(C_CLUB.r, C_CLUB.len, C_CLUB.r)
    club.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tdir))
    club.translate(tip.x + tdir.x * C_CLUB.len * 0.6, tip.y + tdir.y * C_CLUB.len * 0.6, tip.z + tdir.z * C_CLUB.len * 0.6)
    const boss = new THREE.SphereGeometry(0.02, 12, 8).scale(1, 0.55, 1)
    const up = new THREE.Vector3(...norm(sub(pts[1]!, pts[0]!)))
    boss.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up))
    boss.translate(...pts[0]!).translate(up.x * 0.006, up.y * 0.006, up.z * 0.006)
    K.rigid('cAntenna', kept([stalk, club, boss]), s > 0 ? 'antR' : 'antL')
  }

  // two short braids peeking out under the back, orange bows on their fronts (they barely bend: thinned first)
  const { hair, bows } = braidParts()
  K.cloth('cHair', lean(meshOf(hair, { h: 0.0045 }), 0.004), ['head', 'neck', 'chest'])
  K.cloth('cBow', meshOf(bows, { h: 0.0035 }), ['head', 'neck', 'chest'])
}

export const HEAD: MariposaHead = { name: 'Alebrije · monarch creature mask', build }
