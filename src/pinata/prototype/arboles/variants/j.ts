// PROTOTYPE — garden trees, variant J: "Serpentinas y borlas". Each tree is dressed for a fiesta: a tile-mosaic trunk
// and limbs (one implicit surface, blended tubes, like the piñatas' bodies) branch into a visible crown frame of thin
// papered twigs, and the foliage hangs off that frame as paper: curled crepe streamers (serpentinas) and tissue tassels
// (borlas: cut strips gathered and tied at the top, hung by a string).
//   sabino      long blue-green serpentina curtains from arching limbs, nearly to the ground; a fluted, buttressed trunk
//   encino      short dark-green tassels, thickly clustered into a broad dome over a stout trunk of a few gnarled limbs
//   anacahuita  big soft grey-green tassels with white flower tassels (yellow tied throats) among them, on a low shrub
//   palo verde  green zig-zag limbs, sparse yellow-green serpentinas and bright yellow tassels round the twig tips
import * as THREE from 'three'
import { seeded } from '../../paper/flaps'
import { type Part, type V3, fieldOf, surfaceNets, tube } from '../../paper/sdf'
import { simplifyMesh } from '../../paper/simplify'
import { type Paper, RELIEF, type TileLook, type Tiles, tileMaterial } from '../../paper/tileMaterial'
import { HEIGHT, type TreeBuilt, type TreeKind, type TreeVariant } from '../types'
import { Strips, Tubes, add, len, lerp3, mergeBark, mul, norm, stripMaterial, streamer, sub, tassel } from './j/geom'

const LOOK: TileLook = { shingle: 0.7, value: 0.2, tilt: 0.25, roughness: 1, ...RELIEF }

/** '#rrggbb' → the paper's sRGB bytes */
const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const cols = (...h: string[]) => h.map((c) => new THREE.Color(c))
const cell = (x: number, y: number, z: number) => {
  const h = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453
  return h - Math.floor(h)
}

interface Branch {
  pts: V3[]
  r: number[]
}

/** the crown's envelope: an ellipsoid; twigs reach its surface (where its direction's y ≥ minY) */
interface Crown {
  c: V3
  r: V3
  minY: number
}

interface Frame {
  /** meshed: the trunk and the big limbs, blended (k: blend radius with those before) */
  sdf: (Branch & { k: number })[]
  /** swept: the secondary branches */
  tubes: Branch[]
  crown: Crown
  twigs: number
  twigStyle: 'arch' | 'gnarl' | 'zig'
  twigR: [number, number]
  /** mesher cell (m) */
  h: number
  bark: Record<string, string>
  regionOf: (p: V3) => string
}

// ── the frame: trunk, limbs, twigs ──────────────────────────────────────────────────────────────────────────────────

/** A limb from `from`, heading out at azimuth `az` with `out` metres of reach and `rise` of climb, bent through `bend`
 * (a lift at mid-length, negative droops) and jittered by `gnarl`. */
function limb(from: V3, az: number, out: number, rise: number, n: number, radii: [number, number], rand: () => number, bend = 0, gnarl = 0): Branch {
  const pts: V3[] = []
  const r: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const wob = i === 0 ? 0 : gnarl
    const reach = out * t
    pts.push([
      from[0] + Math.cos(az) * reach + (rand() - 0.5) * wob,
      from[1] + rise * t + bend * Math.sin(Math.PI * t) + (rand() - 0.5) * wob * 0.5,
      from[2] + Math.sin(az) * reach + (rand() - 0.5) * wob,
    ])
    r.push(radii[0] + (radii[1] - radii[0]) * t)
  }
  return { pts, r }
}

/** points every `step` metres along branches, with their radius (where twigs may start) */
function samples(branches: Branch[], step: number) {
  const out: { p: V3; r: number }[] = []
  for (const b of branches)
    for (let i = 0; i < b.pts.length - 1; i++) {
      const a = b.pts[i]!
      const c = b.pts[i + 1]!
      const n = Math.max(1, Math.round(len(sub(c, a)) / step))
      for (let k = 0; k < n; k++) out.push({ p: lerp3(a, c, k / n), r: b.r[i]! + (b.r[i + 1]! - b.r[i]!) * (k / n) })
    }
  return out
}

/** Twigs from the frame out to the crown's surface: Fibonacci points on the envelope, each reached from a nearby point
 * of the limbs (favouring ones level with it, so the twigs arch out rather than stand up) by a curved rib that climbs to
 * the envelope and bends over and down past it. Returns the twigs (for the bark) with points along them to tie paper. */
function twigs(f: Frame, skeleton: Branch[], rand: () => number) {
  const { c, r, minY } = f.crown
  const from = samples(skeleton, 0.25)
  const out: { branch: Branch; along: V3[]; tip: V3 }[] = []
  const N = f.twigs
  // spread over only the part of the sphere with y ≥ minY
  for (let i = 0; i < N; i++) {
    const y = 1 - ((i + 0.5) / N) * (1 - minY)
    const rr = Math.sqrt(Math.max(0, 1 - y * y))
    const th = i * 2.399963 + rand() * 0.3
    const d: V3 = [Math.cos(th) * rr, y, Math.sin(th) * rr]
    const depth = 0.8 + rand() * 0.14
    const target: V3 = [c[0] + d[0] * r[0] * depth, c[1] + d[1] * r[1] * depth, c[2] + d[2] * r[2] * depth]
    let best = from[0]!
    let bd = Infinity
    for (const s of from) {
      const dd = len(sub(s.p, target)) + s.r * 2 + Math.max(0, target[1] - s.p[1]) * 0.4
      if (dd < bd) {
        bd = dd
        best = s
      }
    }
    const start = best.p
    const span = len(sub(target, start))
    // which way is out here (for a twig climbing straight up the middle, the envelope's own direction)
    let outward: V3 = [target[0] - start[0], 0, target[2] - start[2]]
    if (len(outward) < 0.25 * span) outward = Math.hypot(d[0], d[2]) > 0.1 ? [d[0], 0, d[2]] : [Math.cos(th), 0, Math.sin(th)]
    outward = norm(outward)
    let pts: V3[]
    if (f.twigStyle === 'zig') {
      const side = norm([-(target[2] - start[2]), 0, target[0] - start[0]])
      pts = [start, add(lerp3(start, target, 0.33), mul(side, span * 0.13)), add(lerp3(start, target, 0.66), mul(side, -span * 0.13)), target]
    } else {
      const droop = f.twigStyle === 'arch' ? 0.5 : 0.28
      // (the crown's crest arches lower, so the top reads as a dome, not a row of tent poles)
      const lift = span * 0.35 * (1 - 0.55 * Math.max(0, d[1]))
      const ctrl = add(target, [-outward[0] * span * 0.12, lift, -outward[2] * span * 0.12])
      const end = add(target, [outward[0] * span * 0.3, -span * droop, outward[2] * span * 0.3])
      const g = f.twigStyle === 'gnarl' ? span * 0.07 : 0
      pts = [0, 0.4, 0.72, 1].map((t, k) => {
        const p = add(add(mul(start, (1 - t) * (1 - t)), mul(ctrl, 2 * (1 - t) * t)), mul(end, t * t))
        return k === 0 || k === 3 ? p : add(p, [(rand() - 0.5) * g, (rand() - 0.5) * g, (rand() - 0.5) * g])
      })
    }
    const r0 = Math.min(best.r * 0.8, f.twigR[0])
    const radii = pts.map((_, k) => r0 + (f.twigR[1] - r0) * (k / (pts.length - 1)))
    const branch = { pts, r: radii }
    // where paper can hang: from a quarter of the way out to the tip, every 5 cm
    const sm = samples([branch], 0.05)
    const along = sm.slice(Math.floor(sm.length * 0.25)).map((s) => s.p)
    const tip = pts[pts.length - 1]!
    along.push(tip)
    out.push({ branch, along, tip })
  }
  return out
}

/** points along a twig about `spacing` apart (jittered), always including the tip; with `spread`, each point is paired
 * with a sideways reach (m), alternately left and right of the twig, so what's tied there hangs in two rows */
function ties(along: V3[], spacing: number, rand: () => number, spread = 0) {
  const step = Math.max(1, Math.round(spacing / 0.05))
  const idx: number[] = []
  for (let k = Math.floor(rand() * step); k < along.length - step / 2; k += step)
    idx.push(Math.max(0, Math.min(along.length - 1, k + Math.floor((rand() - 0.5) * step * 0.6))))
  idx.push(along.length - 1)
  return idx.map((j, n) => {
    const a = along[Math.max(0, j - 1)]!
    const b = along[Math.min(along.length - 1, j + 1)]!
    const side = norm([-(b[2] - a[2]), 0, b[0] - a[0]])
    const k = n === idx.length - 1 ? 0 : (n % 2 ? 1 : -1) * spread * (0.6 + rand() * 0.5)
    return { p: along[j]!, reach: mul(side, k) }
  })
}

/** Meshes the frame: the blended trunk and limbs, simplified, plus the swept branches and twigs, in one tile mosaic. */
function bark(f: Frame, twigBranches: Branch[]) {
  const all = [...f.tubes, ...twigBranches]
  const lo: V3 = [Infinity, Infinity, Infinity]
  const hi: V3 = [-Infinity, -Infinity, -Infinity]
  for (const b of f.sdf)
    b.pts.forEach((p, k) => {
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i]!, p[i]! - b.r[k]! - b.k * 0.5)
        hi[i] = Math.max(hi[i]!, p[i]! + b.r[k]! + b.k * 0.5)
      }
    })
  const min: V3 = [lo[0] - 0.05, Math.max(-0.2, lo[1] - 0.05), lo[2] - 0.05]
  const max: V3 = [hi[0] + 0.05, hi[1] + 0.05, hi[2] + 0.05]
  const parts: Part[] = f.sdf.map((b, i) => tube(`part${i}`, b.pts, b.r, b.k))
  const fine = surfaceNets(fieldOf(parts), min, max, f.h)
  const meshed = simplifyMesh(fine, { error: f.h * 0.55, weights: { normal: 1.5 } })
  const tubes = new Tubes()
  for (const b of all) tubes.add(b.pts, b.r, b.r[0]! > 0.045 ? 5 : b.r[0]! > 0.022 ? 4 : 3)
  const geometry = mergeBark(meshed, tubes)
  // the region grid covers everything (twigs too), coarse: colours come per tile anyway
  geometry.computeBoundingBox()
  const bb = geometry.boundingBox!
  const vox = 0.07
  const gmin: V3 = [bb.min.x - 0.1, bb.min.y - 0.1, bb.min.z - 0.1]
  const gmax: V3 = [bb.max.x + 0.1, bb.max.y + 0.1, bb.max.z + 0.1]
  const regions = Object.keys(f.bark)
  const dims: V3 = [Math.ceil((gmax[0] - gmin[0]) / vox) + 1, Math.ceil((gmax[1] - gmin[1]) / vox) + 1, Math.ceil((gmax[2] - gmin[2]) / vox) + 1]
  const data = new Uint8Array(dims[0] * dims[1] * dims[2])
  for (let k = 0; k < dims[2]; k++)
    for (let j = 0; j < dims[1]; j++)
      for (let i = 0; i < dims[0]; i++) {
        const p: V3 = [gmin[0] + (i + 0.5) * vox, gmin[1] + (j + 0.5) * vox, gmin[2] + (k + 0.5) * vox]
        data[i + dims[0] * (j + dims[1] * k)] = Math.max(0, regions.indexOf(f.regionOf(p)))
      }
  const tiles: Tiles = { data, min: gmin, dims }
  const paper: Paper = { colors: regions.map((r) => hex(f.bark[r]!)), tileW: 0.11, tileH: 0.085, vox }
  const material = tileMaterial(tiles, LOOK, paper).material
  const triangles = geometry.index!.count / 3
  return { mesh: { geometry, material }, triangles }
}

const T = (pts: V3[], r: number[], k: number) => ({ pts, r, k })
const ring = (y: number, rad: number, a: number): V3 => [Math.cos(a) * rad, y, Math.sin(a) * rad]

// ── the four trees ──────────────────────────────────────────────────────────────────────────────────────────────────

function sabino(rand: () => number) {
  const H = HEIGHT.sabino
  const sdf: Frame['sdf'] = [T([[0, -0.15, 0], [0.02, 1.2, 0], [0.06, 3, 0.03], [0.1, 5.5, 0.05], [0.04, 7.5, 0], [0, H - 0.5, 0]], [0.62, 0.48, 0.4, 0.28, 0.15, 0.07], 0)]
  // buttresses spreading at the foot, and flutes running up the lower trunk
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand() * 0.3
    sdf.push(T([ring(1.7, 0.1, a), ring(0.5, 0.55, a), ring(-0.1, 1.05 + rand() * 0.25, a)], [0.16, 0.2, 0.12], 0.3))
    sdf.push(T([ring(-0.1, 0.45, a + 0.45), ring(1.4, 0.36, a + 0.5), ring(3.2, 0.25, a + 0.6)], [0.16, 0.13, 0.06], 0.12))
  }
  // arching limbs, a column of them spiralling up the trunk, longest at mid height
  const limbs: Branch[] = []
  for (let i = 0; i < 14; i++) {
    const y = 2.4 + (i / 13) * 5.6
    const u = (y - 5.3) / 3.7
    const reach = 2.1 * Math.sqrt(Math.max(0.08, 1 - u * u)) * (0.85 + rand() * 0.2)
    const a = i * 2.399963 + rand() * 0.4
    const b = limb(ring(y, 0.05, a), a, reach, 0.35, 3, [Math.max(0.07, 0.15 - i * 0.006), 0.05], rand, 0.3, 0.1)
    limbs.push(b)
    // the low, thick ones grow out of the trunk's surface; the rest are swept (cheaper, and thin enough not to show it)
    if (i < 6) sdf.push(T(b.pts, b.r, 0.14))
  }
  const f: Frame = {
    sdf,
    tubes: limbs.slice(6),
    crown: { c: [0, 5.3, 0], r: [2.35, 3.7, 2.35], minY: -0.72 },
    twigs: 56,
    twigStyle: 'arch',
    twigR: [0.04, 0.014],
    h: 0.09,
    bark: { bark: '#7b4a30', bark2: '#5f3524', bark3: '#93603f' },
    regionOf: ([x, y, z]) => {
      // flutes: stripes by angle, wobbling up the trunk
      const a = Math.atan2(z, x) + y * 0.08
      const s = Math.floor(((a / (Math.PI * 2) + 1) * 22) % 3)
      if (cell(Math.floor(x / 0.3), Math.floor(y / 0.3), Math.floor(z / 0.3)) < 0.12) return 'bark3'
      return s === 0 ? 'bark2' : 'bark'
    },
  }
  const tw = twigs(f, [{ pts: [[0, 0, 0], [0, H - 0.5, 0]], r: [0.3, 0.07] }, ...limbs], rand)
  const built = bark(
    f,
    tw.map((t) => t.branch),
  )
  const crepe = new Strips()
  const blues = cols('#4f9486', '#5fa594', '#3e7e74', '#78b6a2', '#4a8a8e', '#90c2ad')
  for (const t of tw) {
    for (const { p } of ties(t.along, 0.36, rand)) {
      const top: V3 = [p[0], p[1] - 0.02, p[2]]
      const radial = Math.hypot(p[0], p[2])
      // the outer ones fall in curtains nearly to the ground, the inner ones shorter
      const floor = radial > 1.4 ? 0.35 + rand() * 1.3 : top[1] - (1.2 + rand() * 1.6)
      const length = Math.max(0.8, Math.min(top[1] - floor, 4.6))
      streamer(crepe, top, {
        length,
        coil: 0.06 + rand() * 0.05,
        pitch: 0.9 + rand() * 0.5,
        width: 0.1,
        color: blues[Math.floor(rand() * blues.length)]!,
        phase: rand() * Math.PI * 2,
        drift: [p[0] * 0.06, p[2] * 0.06],
      })
    }
  }
  return { built, crepe, tissue: null as Strips | null }
}

function encino(rand: () => number) {
  const sdf: Frame['sdf'] = [T([[0, -0.15, 0], [0.05, 0.7, 0.03], [-0.04, 1.3, 0.06], [0.02, 1.85, 0]], [0.5, 0.38, 0.35, 0.33], 0)]
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rand() * 0.5
    sdf.push(T([ring(0.8, 0.12, a), ring(-0.1, 0.72 + rand() * 0.2, a)], [0.17, 0.11], 0.25))
  }
  const limbs: Branch[] = []
  const az0 = rand() * 6
  for (let i = 0; i < 4; i++) {
    const a = az0 + (i / 4) * Math.PI * 2 + (rand() - 0.5) * 0.5
    const b = limb([0, 1.75, 0], a, 2.1 + rand() * 0.4, 1.7 + rand() * 0.4, 4, [0.26, 0.1], rand, 0.2, 0.28)
    limbs.push(b)
    sdf.push(T(b.pts, b.r, 0.2))
  }
  const leader = limb([0, 1.75, 0], rand() * 6, 0.35, 2.3, 3, [0.24, 0.1], rand, 0, 0.2)
  limbs.push(leader)
  sdf.push(T(leader.pts, leader.r, 0.2))
  // secondary branches off the limbs, climbing into the dome
  const tubes: Branch[] = []
  for (const b of limbs) {
    for (let k = 0; k < 2; k++) {
      const from = b.pts[2 + k]!
      const a = Math.atan2(from[2], from[0]) + (rand() - 0.5) * 1.8
      tubes.push(limb(from, a, 0.8 + rand() * 0.5, 0.7 + rand() * 0.5, 2, [0.08, 0.045], rand, 0.1, 0.12))
    }
  }
  const f: Frame = {
    sdf,
    tubes,
    crown: { c: [0, 4.05, 0], r: [3.1, 1.95, 3.1], minY: -0.45 },
    twigs: 56,
    twigStyle: 'gnarl',
    twigR: [0.032, 0.012],
    h: 0.085,
    bark: { bark: '#5d4535', bark2: '#4a372a', bark3: '#76604c' },
    regionOf: ([x, y, z]) => {
      const n = cell(Math.floor(x / 0.25), Math.floor(y / 0.18), Math.floor(z / 0.25))
      return n < 0.2 ? 'bark3' : n < 0.55 ? 'bark2' : 'bark'
    },
  }
  const tw = twigs(f, [...limbs, ...tubes], rand)
  const built = bark(
    f,
    tw.map((t) => t.branch),
  )
  const tissue = new Strips()
  const greens = cols('#2f6a36', '#3d7a3a', '#2a5a2f', '#4f8a3e', '#36693a')
  const neck = new THREE.Color('#203d21')
  const tie = new THREE.Color('#c8962e')
  for (const t of tw) {
    for (const { p, reach } of ties(t.along, 0.28, rand, 0.2))
      tassel(tissue, [p[0], p[1] - 0.02, p[2]], {
        reach,
        length: 0.4 + rand() * 0.16,
        strips: 4,
        width: 0.18,
        flare: 0.22,
        cuts: 4,
        color: greens,
        neck,
        tie,
        string: 0.06 + rand() * 0.1,
        phase: rand() * Math.PI * 2,
        rand,
      })
  }
  // an inner layer, hung straight off the limbs and branches, so the dome doesn't show daylight through its middle
  for (const { p, r } of samples([...limbs, ...tubes], 0.42))
    if (p[1] > 2.7)
      tassel(tissue, [p[0], p[1] - r, p[2]], {
        length: 0.45 + rand() * 0.15,
        strips: 4,
        width: 0.18,
        flare: 0.24,
        cuts: 4,
        color: greens,
        neck,
        tie,
        string: 0.03,
        phase: rand() * Math.PI * 2,
        rand,
      })
  return { built, crepe: null as Strips | null, tissue }
}

function anacahuita(rand: () => number) {
  const sdf: Frame['sdf'] = [T([[0, -0.12, 0], [0.03, 0.35, 0], [0, 0.7, 0.02]], [0.25, 0.2, 0.19], 0)]
  const limbs: Branch[] = []
  const az0 = rand() * 6
  for (let i = 0; i < 4; i++) {
    const a = az0 + (i / 4) * Math.PI * 2 + (rand() - 0.5) * 0.6
    const b = limb([0, 0.62, 0], a, 1.2 + rand() * 0.3, 1.9 + rand() * 0.4, 3, [0.13, 0.055], rand, 0.15, 0.14)
    limbs.push(b)
    sdf.push(T(b.pts, b.r, 0.12))
  }
  const leader = limb([0, 0.62, 0], rand() * 6, 0.25, 2.5, 3, [0.13, 0.055], rand, 0, 0.12)
  limbs.push(leader)
  sdf.push(T(leader.pts, leader.r, 0.12))
  const f: Frame = {
    sdf,
    tubes: [],
    crown: { c: [0, 2.62, 0], r: [2.0, 1.35, 2.0], minY: -0.55 },
    twigs: 44,
    twigStyle: 'gnarl',
    twigR: [0.03, 0.012],
    h: 0.045,
    bark: { bark: '#8a7866', bark2: '#6f6050', bark3: '#a59482' },
    regionOf: ([x, y, z]) => {
      const n = cell(Math.floor(x / 0.2), Math.floor(y / 0.12), Math.floor(z / 0.2))
      return n < 0.25 ? 'bark3' : n < 0.6 ? 'bark2' : 'bark'
    },
  }
  const tw = twigs(f, limbs, rand)
  const built = bark(
    f,
    tw.map((t) => t.branch),
  )
  const tissue = new Strips()
  const leaves = cols('#8aa487', '#9db597', '#778f73', '#a9bb9f', '#869c7c')
  const whites = cols('#fbf8f0', '#f4efe2', '#ffffff')
  const leafNeck = new THREE.Color('#5d7258')
  const leafTie = new THREE.Color('#efe6cf')
  const throat = new THREE.Color('#f2bd1f')
  const flower = (top: V3, reach: V3) =>
    tassel(tissue, top, {
      reach,
      length: 0.24 + rand() * 0.08,
      strips: 5,
      width: 0.09,
      flare: 0.17,
      cuts: 1,
      bell: true,
      color: whites,
      neck: throat,
      string: 0.015 + rand() * 0.04,
      phase: rand() * Math.PI * 2,
      rand,
    })
  const leaf = (top: V3, reach: V3) =>
    tassel(tissue, top, {
      reach,
      length: 0.42 + rand() * 0.18,
      strips: 5,
      width: 0.15,
      flare: 0.22,
      cuts: 2,
      color: leaves,
      neck: leafNeck,
      tie: leafTie,
      string: 0.02 + rand() * 0.06,
      phase: rand() * Math.PI * 2,
      rand,
    })
  for (const t of tw) {
    // a flower at most twig tips (they bloom at the ends), leaves along, a few more flowers among them
    const at = ties(t.along, 0.2, rand, 0.14)
    at.forEach(({ p, reach }, k) => {
      const end = k >= at.length - 2
      ;(rand() < (end ? 0.85 : 0.3) ? flower : leaf)([p[0], p[1] - 0.02, p[2]], reach)
    })
  }
  return { built, crepe: null as Strips | null, tissue }
}

function paloVerde(rand: () => number) {
  const sdf: Frame['sdf'] = [T([[0, -0.12, 0], [0.04, 0.4, 0.02], [0, 0.75, 0]], [0.21, 0.17, 0.16], 0)]
  // zig-zag stems: straight runs with sharp elbows, each run kinking the other way
  const stems: Branch[] = []
  const elbows: V3[] = []
  const az0 = rand() * 6
  const nStems = 3
  for (let i = 0; i < nStems; i++) {
    const a = az0 + (i / nStems) * Math.PI * 2 + (rand() - 0.5) * 0.5
    const side: V3 = [-Math.sin(a), 0, Math.cos(a)]
    const pts: V3[] = [[0, 0.7, 0]]
    const r: number[] = [0.14]
    let p: V3 = [0, 0.7, 0]
    for (let k = 0; k < 5; k++) {
      const zig = (k % 2 ? 1 : -1) * (0.55 + rand() * 0.25)
      const d = norm(add([Math.cos(a) * (0.55 + k * 0.08), 0.85 - k * 0.1, Math.sin(a) * (0.55 + k * 0.08)], mul(side, zig)))
      p = add(p, mul(d, 0.72 - k * 0.07))
      pts.push(p)
      elbows.push(p)
      r.push(0.125 - k * 0.018)
    }
    stems.push({ pts, r })
    sdf.push(T(pts, r, 0.04))
  }
  // zig-zag side branches off the elbows
  const tubes: Branch[] = []
  for (const st of stems)
    for (const e of [2, 3, 4]) {
      const from = st.pts[e]!
      let p = from
      const pts: V3[] = [p]
      const base = Math.atan2(from[2], from[0]) + (rand() - 0.5) * 2.2
      for (let k = 0; k < 3; k++) {
        const az = base + (k % 2 ? 0.7 : -0.7)
        p = add(p, [Math.cos(az) * 0.42, 0.28 - k * 0.08, Math.sin(az) * 0.42])
        pts.push(p)
        elbows.push(p)
      }
      tubes.push({ pts, r: [0.05, 0.04, 0.03, 0.022] })
    }
  const f: Frame = {
    sdf,
    tubes,
    crown: { c: [0, 3.75, 0], r: [2.7, 1.25, 2.7], minY: -0.35 },
    twigs: 44,
    twigStyle: 'zig',
    twigR: [0.028, 0.012],
    h: 0.045,
    bark: { bark: '#79a83a', bark2: '#8fbd45', bark3: '#5f8a2c', knot: '#b3c77a' },
    regionOf: ([x, y, z]) => {
      // a pale ring of bark at every elbow
      for (const e of elbows) if (Math.hypot(x - e[0], y - e[1], z - e[2]) < 0.1) return 'knot'
      const n = cell(Math.floor(x / 0.2), Math.floor(y / 0.14), Math.floor(z / 0.2))
      return n < 0.3 ? 'bark3' : n < 0.6 ? 'bark2' : 'bark'
    },
  }
  const tw = twigs(f, [...stems, ...tubes], rand)
  const built = bark(
    f,
    tw.map((t) => t.branch),
  )
  const crepe = new Strips()
  const tissue = new Strips()
  const leafy = cols('#a6c24a', '#b8cf5a', '#93b33f')
  const yellows = cols('#ffe02e', '#ffd21a', '#fff06a', '#ffc90f')
  const neck = new THREE.Color('#e8a600')
  for (const t of tw) {
    const al = t.along
    // a haze of small yellow tassels round the tip
    for (const { p } of ties(al.slice(Math.floor(al.length * 0.4)), 0.22, rand)) {
      tassel(tissue, [p[0], p[1] - 0.01, p[2]], {
        length: 0.17 + rand() * 0.1,
        strips: 4,
        width: 0.06,
        flare: 0.1,
        cuts: 2,
        color: yellows,
        neck,
        tie: new THREE.Color('#e2641a'),
        string: 0.015 + rand() * 0.05,
        phase: rand() * Math.PI * 2,
        rand,
      })
    }
    // a sparse, thin serpentina or two
    if (rand() < 0.75) {
      const p = al[Math.floor(rand() * (al.length - 1))]!
      streamer(crepe, [p[0], p[1] - 0.01, p[2]], {
        length: 0.5 + rand() * 1.0,
        coil: 0.035,
        pitch: 0.3 + rand() * 0.15,
        width: 0.05,
        color: leafy[Math.floor(rand() * leafy.length)]!,
        phase: rand() * Math.PI * 2,
      })
    }
  }
  return { built, crepe, tissue }
}

const BUILDERS: Record<TreeKind, (rand: () => number) => { built: { mesh: TreeBuilt['meshes'][number]; triangles: number }; crepe: Strips | null; tissue: Strips | null }> = {
  sabino,
  encino,
  anacahuita,
  paloVerde,
}
const SEEDS: Record<TreeKind, number> = { sabino: 11, encino: 23, anacahuita: 37, paloVerde: 41 }

export default {
  name: 'Serpentinas y borlas',
  blurb: 'A tile-mosaic trunk and twig frame, dressed for a fiesta: curled crepe streamers and tied tissue tassels hang as the leaves',
  build: (kind) => {
    const { built, crepe, tissue } = BUILDERS[kind](seeded(SEEDS[kind]))
    const meshes: TreeBuilt['meshes'] = [built.mesh]
    let triangles = built.triangles
    if (crepe) {
      meshes.push({ geometry: crepe.geometry(), material: stripMaterial('crepe') })
      triangles += crepe.triangles
    }
    if (tissue) {
      meshes.push({ geometry: tissue.geometry(), material: stripMaterial('tissue') })
      triangles += tissue.triangles
    }
    return { meshes, triangles }
  },
} satisfies TreeVariant
