// PROTOTYPE — throwaway look test (see ./frida.ts): Frida's hair. Parted in the middle and drawn back smooth over the
// head to a knot at the nape (a thin layer on the scalp that thins to nothing at the hairline, as F3's does, so it
// grows out of the skin rather than sitting on it like a helmet, and sleek shallow locks over it from the part back),
// and her two braids wound up from the nape round the head and over the top as a crown. In the crown, crepe-paper
// flowers (petals as paper flaps, see ../../paper/flaps.ts). Shaded anime-style by vertex like F3's locks:
// blue-black, darker in the creases, a cool shine band across the top. OBJ units (x across, her right at −x; y up;
// z forward), made kit units by K and S, as in ../leafos.
import * as THREE from 'three'
import { SIMPLIFY, smax } from '../../humano/body'
import type { Flap, FlapLook } from '../../paper/flaps'
import { seeded } from '../../paper/flaps'
import { type Part, type V3, ellipsoid, hitSurface, smin, surfaceNets } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import { SKULL, SKULL_R, Tn, smooth } from '../leafos/bare'
import { E, K, S } from '../leafos/frame'
import type { FridaDress } from './frida'

type Field = (x: number, y: number, z: number) => number
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
const nrm = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const addv = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const crossv = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** the face left open: a rounded window (its half-width, top, half-height, squareness), dipping a touch at the part */
const OPEN = { w: 4.1, top: 44.2, h: 6.3, p: 2.2, dip: 0.3 }
function faceOf(ox: number, oy: number, oz: number) {
  const dy = oy + OPEN.dip * Math.max(0, 1 - Math.abs(ox) / 0.9) * smooth(OPEN.top - 2, OPEN.top, oy) - (OPEN.top - OPEN.h)
  const se = (Math.abs(ox) / OPEN.w) ** OPEN.p + (Math.abs(dy) / OPEN.h) ** OPEN.p
  return Math.max((se ** (1 / OPEN.p) - 1) * Math.min(OPEN.w, OPEN.h * 0.6), 0.9 - oz)
}

/** a point on the skull along direction d (OBJ, from its centre), lifted `lift` off it */
function onSkull(d: V3, lift: number): V3 {
  const [cx, cy, cz] = SKULL
  const [rx, ry, rz] = SKULL_R
  const u = nrm(d)
  // where the ray from the centre meets the ellipsoid
  const t = 1 / Math.hypot(u[0] / rx, u[1] / ry, u[2] / rz)
  const p: V3 = [cx + u[0] * t, cy + u[1] * t, cz + u[2] * t]
  const n = nrm([(p[0] - cx) / rx ** 2, (p[1] - cy) / ry ** 2, (p[2] - cz) / rz ** 2])
  return addv(p, n, lift)
}

/** the braids' crown: a ring tilted back round the head, over the top behind the hairline and down behind the ears to
 * the nape (its centre, half-sizes across and along, the in-plane up direction); the braids lie either side of it */
const CROWN = { c: [0, 41.9, -1.65] as V3, a: 5.0, b: 4.8, up: nrm([0, 0.833, 0.552]), gap: 0.82, r: 0.86 }
const crownAt = (phi: number): V3 => addv(addv(CROWN.c, [1, 0, 0], CROWN.a * Math.sin(phi)), CROWN.up, CROWN.b * Math.cos(phi))
/** the crown ring's normal: forward and down */
const CROWN_N = nrm(crossv([1, 0, 0], CROWN.up))

/** the hair under the braids: the scalp layer, the sleek locks, the knot at the nape (OBJ-unit field) */
function baseHair(): { f: (ox: number, oy: number, oz: number) => number; locks: Part[] } {
  const scalp = E('scalp', SKULL, SKULL_R, 0)
  const locks: Part[] = []
  for (const s of [1, -1]) {
    // from roots along the part (front to back of the crown) sweeping out over the side and back to the nape
    const roots = [-0.62, -0.36, -0.1, 0.16, 0.42, 0.68]
    roots.forEach((sig, k) => {
      const dS: V3 = [s * 0.04, Math.cos(sig), -Math.sin(sig) + 0.0]
      const phiM = s * (1.28 + 0.28 * k)
      const thM = 1.22 + 0.05 * k
      const dM: V3 = [Math.sin(thM) * Math.sin(phiM), Math.cos(thM), Math.sin(thM) * Math.cos(phiM)]
      const dE: V3 = nrm([s * (0.34 - 0.04 * k), -0.5, -0.8])
      const ctrl = addv(addv(dM, dM), addv(dS, dE), -0.5)
      const n = 8
      const rs = [0.42, 0.58, 0.66, 0.68, 0.64, 0.56, 0.46, 0.34]
      const pts: V3[] = []
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        const d = nrm(addv(addv(dS.map((x) => x * (1 - t) ** 2) as V3, ctrl, 2 * t * (1 - t)), dE, t * t))
        pts.push(onSkull(d, 0.72 - rs[i]!))
      }
      locks.push(Tn(`lock${k}`, pts, rs, 0.3))
    })
  }
  const knot = E('knot', [0, 37.5, -3.7], [2.0, 1.35, 1.15], 0.5)
  const f = (ox: number, oy: number, oz: number) => {
    const [x, y, z] = K(ox, oy, oz)
    const face = faceOf(ox, oy, oz)
    // the layer, thinning to nothing at the opening's edge; down to the jaw at the sides, the nape behind
    let d = scalp.dist(x, y, z) / S - (0.06 + 0.46 * smooth(-0.1, 1.2, -face))
    const bottom = 36.3 + 2.2 * smooth(-3, 2.5, oz)
    d = smax(d, bottom - oy, 0.3)
    for (const l of locks) d = smin(d, l.dist(x, y, z) / S, 0.3)
    d = smin(d, knot.dist(x, y, z) / S, 0.5)
    // the face kept clear
    return smax(d, -face, 0.2)
  }
  return { f, locks }
}

/** the braids: each a chain of lobes along its path, leaning alternately left and right (a herringbone) */
function braidParts(base: (ox: number, oy: number, oz: number) => number): { parts: Part[]; paths: V3[][] } {
  const baseK: Field = (x, y, z) => base(-z / S, y / S, x / S) * S
  const parts: Part[] = []
  const paths: V3[][] = []
  for (const side of [1, -1]) {
    // along the ring, from the nape round to the nape; each braid sits on the hair under it
    const path: V3[] = []
    const phis: number[] = []
    const M = 240
    for (let i = 0; i <= M; i++) {
      const phi = -2.72 + (5.44 * i) / M
      const q = addv(crownAt(phi), CROWN_N, side * CROWN.gap)
      const dir = nrm([q[0] - SKULL[0], q[1] - SKULL[1], q[2] - SKULL[2]])
      const hit = hitSurface(baseK, K(...addv(SKULL, dir, 12)), K(-dir[0], -dir[1], -dir[2]), 12 * S)
      const p: V3 = [-hit.p[2] / S, hit.p[1] / S, hit.p[0] / S]
      path.push(addv(p, dir, CROWN.r * 0.72))
      phis.push(phi)
    }
    paths.push(path)
    // lobes every STEP along it, overlapping, each leaning the other way from the last (a herringbone)
    const STEP = 0.4
    let run = 0
    let k = 0
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!
      const b = path[i]!
      run += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      if (run < STEP) continue
      run -= STEP
      const tan = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
      const out = nrm([b[0] - SKULL[0], b[1] - SKULL[1], b[2] - SKULL[2]])
      const across = nrm(crossv(tan, out))
      const lr = k % 2 ? 1 : -1
      // (thinner toward the ends, tucked into the knot)
      const r = CROWN.r * (0.72 + 0.28 * smooth(2.72, 2.1, Math.abs(phis[i]!)))
      const e1 = nrm(addv(tan, across, lr * 0.7))
      const e3 = nrm(crossv(e1, out))
      const e2 = crossv(e3, e1)
      const c = addv(b, across, lr * 0.3 * r)
      const toKit = (v: V3): V3 => [v[2], v[1], -v[0]]
      parts.push(ellipsoid('lobe', K(...c), [0.78 * r * S, 0.5 * r * S, 0.48 * r * S], 0.08 * S, [toKit(e1), toKit(e2), toKit(e3)]))
      k++
    }
  }
  return { parts, paths }
}

/** the crepe-paper petals' flap look (kit units): a rounded petal, curling out at the tip */
export const FLOWER_LOOK: FlapLook = { width: 0.03, length: 0.034, curl: 0.35, silhouette: null }

interface Bloom {
  /** where along the front braid (ring angle), how far along the ring's normal, radius (OBJ) */
  phi: number
  off: number
  rad: number
  kind: 'rose' | 'pom' | 'bract'
  colors: string[]
  core: string
}
/** per variant, the flowers in the crown */
const BLOOMS: Record<FridaDress, Bloom[]> = {
  A: [
    { phi: -0.62, off: 0.35, rad: 1.35, kind: 'rose', colors: ['#c8102e', '#a50d26'], core: '#6e0716' },
    { phi: 0.0, off: 0.55, rad: 1.7, kind: 'rose', colors: ['#d7152f', '#b01028'], core: '#72081a' },
    { phi: 0.62, off: 0.35, rad: 1.35, kind: 'rose', colors: ['#c8102e', '#a50d26'], core: '#6e0716' },
    { phi: -1.12, off: 0.1, rad: 0.8, kind: 'pom', colors: ['#ffc629', '#f9a825'], core: '#e07b00' },
    { phi: 1.12, off: 0.1, rad: 0.8, kind: 'pom', colors: ['#ffc629', '#f9a825'], core: '#e07b00' },
  ],
  B: [
    { phi: -0.75, off: 0.3, rad: 1.3, kind: 'pom', colors: ['#d81b8c', '#c2187a', '#e8409f'], core: '#8a0f52' },
    { phi: -0.1, off: 0.5, rad: 1.55, kind: 'pom', colors: ['#d81b8c', '#c2187a', '#e8409f'], core: '#8a0f52' },
    { phi: 0.55, off: 0.35, rad: 1.3, kind: 'pom', colors: ['#d81b8c', '#c2187a', '#e8409f'], core: '#8a0f52' },
    { phi: -1.25, off: 0.05, rad: 1.0, kind: 'pom', colors: ['#ff8f00', '#f57c00'], core: '#e65100' },
    { phi: 1.15, off: 0.1, rad: 1.05, kind: 'pom', colors: ['#ff8f00', '#f57c00'], core: '#e65100' },
  ],
  C: [
    { phi: -1.05, off: 0.2, rad: 1.05, kind: 'pom', colors: ['#ffc629', '#f9a825'], core: '#e07b00' },
    { phi: -0.52, off: 0.4, rad: 1.35, kind: 'rose', colors: ['#f06292', '#ec407a'], core: '#ad1457' },
    { phi: 0.05, off: 0.55, rad: 1.65, kind: 'rose', colors: ['#d7152f', '#b01028'], core: '#72081a' },
    { phi: 0.6, off: 0.4, rad: 1.3, kind: 'pom', colors: ['#ab47bc', '#8e24aa', '#ba68c8'], core: '#5e1a78' },
    { phi: 1.1, off: 0.2, rad: 1.0, kind: 'rose', colors: ['#ff7043', '#f4511e'], core: '#bf360c' },
  ],
}

/** a colour as linear rgb (vertex colours) */
const rgb = (hex: string): V3 => {
  const c = new THREE.Color(hex)
  return [c.r, c.g, c.b]
}
/** a colour as sRGB bytes (the paper flaps' colours) */
const bytes = (hex: string): V3 => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as V3

/** kit-units bounds of a box given in OBJ units */
export function boxK(lo: V3, hi: V3): [V3, V3] {
  const a = K(...lo)
  const b = K(...hi)
  return [a.map((v, i) => Math.min(v, b[i]!)) as V3, a.map((v, i) => Math.max(v, b[i]!)) as V3]
}

/** the smooth union of many parts, skipping those whose bounding sphere is too far to change it */
function unionCulled(parts: Part[], k: number): Field {
  return (x, y, z) => {
    let d = Infinity
    for (const p of parts) {
      const lb = Math.hypot(x - p.bc[0], y - p.bc[1], z - p.bc[2]) - p.br
      if (lb > d + k) continue
      d = smin(d, p.dist(x, y, z), k)
    }
    return d
  }
}

/** a crepe-paper flower at c (OBJ) facing `up`: petals in rings (inner upright … outer open), a bud of paper at its heart */
function flower(b: Bloom, c: V3, up: V3, rand: () => number, petals: Flap[], cores: Part[], coreColor: V3[]) {
  const t1 = nrm(crossv(up, Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
  const t2 = crossv(up, t1)
  const rings =
    b.kind === 'rose'
      ? [
          { n: 5, r: 0.12, lift: 1.3, scale: 0.5 },
          { n: 7, r: 0.3, lift: 1.0, scale: 0.72 },
          { n: 10, r: 0.5, lift: 0.62, scale: 0.92 },
          { n: 13, r: 0.66, lift: 0.3, scale: 1.05 },
        ]
      : b.kind === 'pom'
        ? [
            { n: 8, r: 0.1, lift: 1.4, scale: 0.55 },
            { n: 12, r: 0.28, lift: 1.1, scale: 0.7 },
            { n: 16, r: 0.46, lift: 0.8, scale: 0.8 },
            { n: 20, r: 0.62, lift: 0.45, scale: 0.85 },
          ]
        : // bougainvillea: a few broad papery bracts in clusters of three, lying open
          [
            { n: 3, r: 0.05, lift: 1.0, scale: 0.9 },
            { n: 6, r: 0.4, lift: 0.55, scale: 1.1 },
            { n: 8, r: 0.72, lift: 0.3, scale: 1.0 },
          ]
  const k = b.rad / 1.5
  rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.n; i++) {
      const a = ((i + (ri % 2) * 0.5) / ring.n) * Math.PI * 2 + rand() * 0.3
      const rad = addv(t1.map((x) => x * Math.cos(a)) as V3, t2, Math.sin(a))
      const p = addv(c, rad, ring.r * b.rad)
      const col = bytes(b.colors[Math.floor(rand() * b.colors.length)]!)
      // the inner rings a touch darker
      const v = (0.84 + 0.2 * rand()) * (0.82 + 0.18 * (ri / (rings.length - 1)))
      petals.push({
        p: K(...p),
        n: nrm(K(...up)),
        dir: nrm(K(...rad)),
        lift: ring.lift + (rand() - 0.5) * 0.2,
        color: [col[0] * v, col[1] * v, col[2] * v],
        scale: ring.scale * k * (0.9 + 0.2 * rand()),
      })
    }
  })
  const core = ellipsoid('core', K(...addv(c, up, 0.08 * b.rad)), [0.24 * b.rad * S, 0.24 * b.rad * S, 0.24 * b.rad * S], 0)
  cores.push(core)
  coreColor.push(rgb(b.core))
}

export interface FridaHair {
  hair: { geo: THREE.BufferGeometry; color: V3[] }
  /** the flowers' hearts, coloured by vertex */
  deco: { geo: THREE.BufferGeometry; color: V3[] }
  petals: Flap[]
}

const H = 0.004

export function fridaHair(dress: FridaDress): FridaHair {
  const base = baseHair()
  const braids = braidParts(base.f)
  const braidF = unionCulled(braids.parts, 0.08 * S)
  const f: Field = (x, y, z) => smin(base.f(-z / S, y / S, x / S) * S, braidF(x, y, z), 0.2 * S)
  const geo = simplifyMesh(surfaceNets(f, ...boxK([-7.2, 33.5, -8.6], [7.2, 48.5, 7.4]), H), { ...SIMPLIFY, error: 0.0042 })
  // shaded by vertex: blue-black, darker in the creases, a cool shine band over the top that zigzags lock by lock
  const baseC = new THREE.Color('#2a2027')
  const crease = new THREE.Color('#0d090c')
  const shine = new THREE.Color('#6f6878')
  const pos = geo.attributes.position as THREE.BufferAttribute
  const nor = geo.attributes.normal as THREE.BufferAttribute
  const color: V3[] = []
  const r = 0.3 * S
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const [nx, ny, nz] = [nor.getX(i), nor.getY(i), nor.getZ(i)]
    const occ = clamp01(1 - f(x + nx * r, y + ny * r, z + nz * r) / r)
    const az = Math.atan2(-z / S - SKULL[0], x / S - SKULL[2])
    const band = SKULL[1] + 3.0 + 0.3 * Math.sin(az * 14)
    const lit = smooth(0.4, 0.2, Math.abs(y / S - band)) * smooth(-0.2, 0.3, ny)
    const c = baseC.clone().lerp(shine, 0.6 * lit).lerp(crease, 0.8 * occ)
    color.push([c.r, c.g, c.b])
  }

  // the flowers: along the front braid's path, set forward off it, facing up and out
  const rand = seeded(dress === 'A' ? 11 : dress === 'B' ? 23 : 37)
  const petals: Flap[] = []
  const cores: Part[] = []
  const coreColor: V3[] = []
  const front = braids.paths[0]!
  const along = (phi: number) => front[Math.round(((phi + 2.72) / 5.44) * (front.length - 1))]!
  for (const b of BLOOMS[dress]) {
    const p = along(b.phi)
    const out = nrm([p[0] - SKULL[0], p[1] - SKULL[1], p[2] - SKULL[2]])
    const up = nrm(addv(out, CROWN_N, 0.45))
    const c = addv(addv(p, CROWN_N, b.off), out, 0.35 + 0.1 * b.rad)
    flower(b, c, up, rand, petals, cores, coreColor)
  }
  // the flowers' hearts as one mesh, each coloured as its flower (no leaves: the user wanted the flowers alone)
  const decoParts = cores
  const decoF: Field = (x, y, z) => {
    let d = Infinity
    for (const p of decoParts) d = smin(d, p.dist(x, y, z), p.k)
    return d
  }
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of decoParts)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i]!, p.bc[i]! - p.br - 0.006)
      hi[i] = Math.max(hi[i]!, p.bc[i]! + p.br + 0.006)
    }
  const deco = simplifyMesh(surfaceNets(decoF, lo, hi, 0.002), { ...SIMPLIFY, error: 0.0025 })
  const dp = deco.attributes.position as THREE.BufferAttribute
  const decoColor: V3[] = []
  for (let i = 0; i < dp.count; i++) {
    const [x, y, z] = [dp.getX(i), dp.getY(i), dp.getZ(i)]
    let best = 0
    let bd = Infinity
    decoParts.forEach((p, j) => {
      const d = p.dist(x, y, z)
      if (d < bd) {
        bd = d
        best = j
      }
    })
    decoColor.push(coreColor[best]!)
  }
  return { hair: { geo, color }, deco: { geo: deco, color: decoColor }, petals }
}
