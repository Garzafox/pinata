// PROTOTYPE — garden trees, variant D: die-cut paper leaves. Each canopy is hundreds of real leaf silhouettes cut from
// paper, each folded a little down its midrib, shingled over a dark tile-mosaic core like scales (all pointing down and
// outward), so the core shows only in the gaps. Trunk and limbs are tile-mosaic bark over blended tubes. Each kind has
// its own cut: the sabino's drooping needle sprays, the encino's small dark ovals, the anacahuita's big soft grey-green
// leaves with white paper trumpets, and the palo verde's leaflets on green wire twigs in a haze of yellow stars.
// Leaves, sprays, twigs and flowers are one merged, vertex-coloured mesh per tree.
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, tube } from '../../paper/sdf'
import { sampleSurface, seeded } from '../../paper/flaps'
import type { TreeBuilt, TreeKind, TreePart, TreeVariant } from '../types'
import { DEEP, cell, mosaic, type Mosaic } from './d/mosaic'
import { type Cut, Sheet, bloomMaterial, paperMaterial } from './d/sheet'

type Rand = () => number
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)
const DOWN = V(0, -1, 0)
const colors = (...hexes: string[]) => hexes.map((h) => new THREE.Color(h))
const pick = <T,>(xs: T[], r: Rand) => xs[Math.floor(r() * xs.length)]!
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** a palette colour, its value nudged ±`spread` */
const tint = (xs: THREE.Color[], r: Rand, spread = 0.12) => pick(xs, r).clone().multiplyScalar(1 - spread + r() * spread * 2)

// ── the cuts ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** encino: a small oval, widest a little below the middle */
const OVAL: Cut = [
  [0.28, 0.95],
  [0.66, 0.72],
]
/** anacahuita: big and round, a blunt tip */
const ROUND: Cut = [
  [0.16, 0.78],
  [0.45, 1],
  [0.8, 0.72],
]
/** palo verde: a tiny leaflet, a narrow diamond */
const LEAFLET: Cut = [[0.45, 1]]

// ── shingling ─────────────────────────────────────────────────────────────────────────────────────────────────────

interface ShingleOpts {
  /** leaves per m² of core */
  density: number
  /** how far each points outward as well as down (0 = straight down the surface) */
  out: number
  /** how far each lifts off the surface (rad) */
  lift: [number, number]
  /** how deep its stalk tucks into the core (m) */
  tuck: number
  /** random turn about the surface normal (rad) */
  jitter: number
  /** how much bigger the leaves on top are (+`top` where the core faces straight up): they lie flat there, and are
   * what's seen from above */
  top: number
  /** the share of leaves kept where the core faces straight down (rarely seen) */
  under: number
  /** lays one leaf: stalk b, direction d, right s, face normal n, its size scale k */
  lay: (b: THREE.Vector3, d: THREE.Vector3, s: THREE.Vector3, n: THREE.Vector3, r: Rand, k: number) => void
}

/** Scatters leaves over a core's surface, each pointing down and outward from the trunk's axis, lifted like a scale. */
function shingle(core: THREE.BufferGeometry, rand: Rand, o: ShingleOpts) {
  const radial = V()
  const t = V()
  for (const { p: pp, n: nn } of sampleSurface(core, o.density, rand)) {
    const p = V(...pp)
    const n = V(...nn)
    if (n.y < 0 && rand() > 1 + (o.under - 1) * -n.y) continue
    radial.set(p.x, 0, p.z)
    if (radial.lengthSq() < 1e-4) radial.set(rand() - 0.5, 0, rand() - 0.5)
    radial.normalize()
    t.copy(DOWN).addScaledVector(radial, o.out)
    t.addScaledVector(n, -t.dot(n))
    if (t.lengthSq() < 0.04) t.copy(radial).addScaledVector(n, -radial.dot(n))
    t.normalize().applyAxisAngle(n, (rand() - 0.5) * 2 * o.jitter)
    // on top they lie flatter, like roof scales; on the sides they stand off more
    const lift = lerp(o.lift[0], o.lift[1], rand()) * (1 - 0.45 * Math.max(0, n.y))
    const d = t.clone().multiplyScalar(Math.cos(lift)).addScaledVector(n, Math.sin(lift))
    const ln = n.clone().multiplyScalar(Math.cos(lift)).addScaledVector(t, -Math.sin(lift))
    const s = V().crossVectors(d, ln).normalize()
    o.lay(p.addScaledVector(n, -o.tuck), d, s, ln, rand, 1 + o.top * Math.max(0, n.y))
  }
}

// ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────

const barkRegion = (fx: number, fy: number) => (x: number, y: number, z: number) => {
  const c = cell(Math.floor(x / fx), Math.floor(y / fy), Math.floor(z / fx))
  return c < 0.5 ? 0 : c < 0.82 ? 1 : 2
}
const coreRegion = (x: number, y: number, z: number) => {
  const c = cell(Math.floor(x / 0.3), Math.floor(y / 0.3), Math.floor(z / 0.3))
  return c < 0.55 ? 0 : c < 0.85 ? 1 : 2
}

function core(parts: Part[], min: V3, max: V3, greens: string[]): Mosaic {
  return mosaic(parts, min, max, 0.13, 0.09, { colors: greens, tileW: 0.12, tileH: 0.09, vox: 0.1 }, coreRegion, DEEP)
}

type Piece = Mosaic | { geometry: THREE.BufferGeometry; material: THREE.Material; triangles: number }

/** the meshes, each tagged with what it is (for the animations): trunk and limbs, canopy (core and leaves), flowers */
function built(parts: Partial<Record<TreePart, Piece[]>>): TreeBuilt {
  const all = (['trunk', 'canopy', 'flowers'] as const).flatMap((part) => (parts[part] ?? []).map((p) => ({ ...p, part })))
  return {
    meshes: all.map(({ geometry, material, part }) => ({ geometry, material, part })),
    triangles: all.reduce((n, p) => n + p.triangles, 0),
  }
}

function sheetPart(sheet: Sheet, glow = 0) {
  return { geometry: sheet.geometry(), material: glow > 0 ? bloomMaterial(glow) : paperMaterial(), triangles: sheet.triangles }
}

// ── sabino ────────────────────────────────────────────────────────────────────────────────────────────────────────

function sabino(): TreeBuilt {
  const rand = seeded(11)
  // a fluted column: a ring of tubes twisting a little round the trunk, flaring into buttresses at the foot
  const parts: Part[] = [tube('trunk', [[0, -0.2, 0], [0, 1.5, 0], [0.05, 3.2, 0.02], [0.1, 5.4, 0.05]], [0.62, 0.52, 0.4, 0.26], 0)]
  const FLUTES = 8
  for (let i = 0; i < FLUTES; i++) {
    const a = (i / FLUTES) * Math.PI * 2 + rand() * 0.2
    const at = (r: number, y: number, tw: number): V3 => [Math.cos(a + tw) * r, y, Math.sin(a + tw) * r]
    const flare = 1.05 + rand() * 0.3
    parts.push(tube(`flute${i}`, [at(flare, -0.15, 0), at(0.72, 0.35, 0.05), at(0.52, 1.4, 0.15), at(0.38, 2.6, 0.25), at(0.22, 3.8, 0.35)], [0.26, 0.25, 0.21, 0.17, 0.12], 0.14))
  }
  // heavy limbs leaving the column into the crown, a couple low and drooping
  const LIMBS: [number, number, number, number][] = [
    [0.3, 2.4, 1.9, -0.3],
    [2.4, 2.8, 1.7, 0.1],
    [4.3, 3.2, 1.8, 0.4],
    [1.3, 3.9, 1.6, 0.6],
    [3.4, 4.4, 1.5, 0.7],
    [5.4, 4.8, 1.4, 0.8],
  ]
  for (const [i, [a, y, reach, rise]] of LIMBS.entries()) {
    const c = Math.cos(a)
    const s = Math.sin(a)
    parts.push(
      tube(`limb${i}`, [[c * 0.2, y, s * 0.2], [c * reach * 0.55, y + 0.25 + rise * 0.5, s * reach * 0.55], [c * reach, y + rise, s * reach]], [0.2, 0.14, 0.08], 0.12),
    )
  }
  const wood = mosaic(
    parts,
    [-1.7, -0.2, -1.7],
    [1.7, 5.7, 1.7],
    0.08,
    0.05,
    { colors: ['#7b5641', '#5f412f', '#95705a'], tileW: 0.13, tileH: 0.1, vox: 0.05 },
    // fibrous bark: long vertical strips, round the column
    (x, y, z) => {
      const a = Math.atan2(z, x) / (Math.PI * 2)
      const strip = Math.floor(a * 30 + cell(Math.floor(y / 0.6), 0, 0) * 0.6)
      const c = cell(strip, Math.floor(y / 0.7), 3)
      return c < 0.5 ? 0 : c < 0.8 ? 1 : 2
    },
  )
  // the crown: a broad, lumpy column
  const blobs: [V3, V3][] = [
    [[0, 3.4, 0], [2.3, 1.0, 2.2]],
    [[0.2, 4.6, -0.1], [2.5, 1.2, 2.35]],
    [[-0.1, 5.9, 0.1], [2.35, 1.2, 2.2]],
    [[0.1, 7.1, 0], [1.85, 1.0, 1.8]],
    [[0, 8.0, 0.05], [1.15, 0.72, 1.1]],
    [[0.2, 8.45, -0.1], [0.75, 0.5, 0.75]],
    [[1.55, 5.2, 1.1], [1.15, 1.1, 1.15]],
    [[-1.7, 4.2, -0.6], [1.1, 1.0, 1.1]],
    [[-0.8, 6.6, 1.45], [1.0, 1.0, 1.0]],
    [[1.2, 3.6, -1.4], [1.0, 0.85, 1.0]],
    [[1.35, 6.9, -0.9], [0.9, 0.9, 0.9]],
    [[-1.4, 7.4, -0.5], [0.8, 0.8, 0.8]],
  ]
  const crown = core(
    blobs.map(([c, r], i) => ellipsoid(`c${i}`, c, r, 0.7)),
    [-3.3, 2.0, -3.3],
    [3.3, 9.0, 3.3],
    ['#1d4036', '#244b3f', '#17362d'],
  )
  const sheet = new Sheet()
  const pal = colors('#6f9f8e', '#5f9082', '#80b09a', '#557f73', '#8cb9a4', '#6aa296')
  const tipC = new THREE.Color('#b7d6bf')
  shingle(crown.geometry, rand, {
    density: 10.5,
    out: 0.35,
    lift: [0.35, 0.85],
    tuck: 0.06,
    jitter: 0.45,
    top: 0.3,
    under: 0.7,
    lay: (b, d, s, n, r, k) => {
      const c = tint(pal, r)
      const len = (0.6 + r() * 0.3) * k
      sheet.spray(b, d, s, n, len, len * 0.26, 0.22 + r() * 0.25, 4, c.clone().multiplyScalar(0.62), c, c.clone().lerp(tipC, 0.35))
    },
  })
  return built({ trunk: [wood], canopy: [crown, sheetPart(sheet)] })
}

// ── encino ────────────────────────────────────────────────────────────────────────────────────────────────────────

function encino(): TreeBuilt {
  const rand = seeded(23)
  const parts: Part[] = [tube('trunk', [[0, -0.2, 0], [0.06, 0.7, 0.03], [-0.06, 1.35, 0.1], [0.02, 1.85, 0.02]], [0.5, 0.4, 0.37, 0.36], 0)]
  // root flare
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.4
    parts.push(tube(`root${i}`, [[0, 0.45, 0], [Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55], [Math.cos(a) * 0.9, -0.15, Math.sin(a) * 0.9]], [0.2, 0.14, 0.07], 0.18))
  }
  // a few thick, crooked limbs, spreading
  const LIMBS: [number, number, number][] = [
    [0.2, 2.2, 3.5],
    [1.75, 2.0, 3.7],
    [3.3, 2.3, 3.4],
    [4.7, 1.9, 3.8],
  ]
  for (const [i, [a, reach, y]] of LIMBS.entries()) {
    const c = Math.cos(a)
    const s = Math.sin(a)
    const k = Math.cos(a + 1.3) * 0.25
    const l = Math.sin(a + 1.3) * 0.25
    parts.push(
      tube(
        `limb${i}`,
        [[0, 1.6, 0], [c * 0.55 + k, 2.2, s * 0.55 + l], [c * reach * 0.6 - k, 2.75, s * reach * 0.6 - l], [c * reach, y, s * reach]],
        [0.3, 0.24, 0.16, 0.09],
        0.2,
      ),
    )
  }
  parts.push(tube('leader', [[0, 1.7, 0], [0.25, 2.8, -0.15], [0.05, 4.0, 0.1]], [0.26, 0.17, 0.1], 0.2))
  const wood = mosaic(
    parts,
    [-2.5, -0.25, -2.5],
    [2.5, 4.2, 2.5],
    0.08,
    0.05,
    { colors: ['#5d4a3d', '#4a3a30', '#6e5a4b'], tileW: 0.12, tileH: 0.09, vox: 0.05 },
    barkRegion(0.14, 0.32),
  )
  const blobs: [V3, V3][] = [
    [[0, 4.0, 0], [2.9, 1.45, 2.75]],
    [[2.0, 3.55, 0.6], [1.35, 1.0, 1.35]],
    [[-1.9, 3.65, -0.8], [1.35, 1.05, 1.35]],
    [[0.4, 3.45, 2.0], [1.3, 0.95, 1.3]],
    [[-0.6, 3.55, -2.0], [1.3, 0.95, 1.3]],
    [[-1.3, 3.5, 1.4], [1.1, 0.9, 1.1]],
    [[1.5, 3.6, -1.5], [1.1, 0.9, 1.1]],
    [[1.0, 4.85, -0.8], [1.25, 0.9, 1.25]],
    [[-0.9, 4.95, 0.8], [1.2, 0.85, 1.2]],
    [[0.15, 5.1, 0.1], [1.6, 0.75, 1.5]],
  ]
  const crown = core(
    blobs.map(([c, r], i) => ellipsoid(`c${i}`, c, r, 0.7)),
    [-3.6, 2.0, -3.6],
    [3.6, 6.1, 3.6],
    ['#15301a', '#1a3920', '#112a16'],
  )
  const sheet = new Sheet()
  const pal = colors('#2f6d36', '#3a7c3d', '#285c2f', '#4a8b45', '#21522a', '#3f8440')
  const light = new THREE.Color('#7fb35a')
  shingle(crown.geometry, rand, {
    density: 27,
    out: 0.7,
    lift: [0.15, 0.5],
    tuck: 0.03,
    jitter: 0.6,
    top: 0.4,
    under: 0.6,
    lay: (b, d, s, n, r, k) => {
      const c = tint(pal, r)
      const len = (0.3 + r() * 0.1) * k
      sheet.leaf(b, d, s, n, len, len * 0.3, 0.35, OVAL, c.clone().multiplyScalar(0.6), c, c.clone().lerp(light, 0.25))
    },
  })
  return built({ trunk: [wood], canopy: [crown, sheetPart(sheet)] })
}

// ── anacahuita ────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): TreeBuilt {
  const rand = seeded(37)
  // shrubby: a short foot splitting into three stems
  const parts: Part[] = [tube('foot', [[0, -0.15, 0], [0.03, 0.4, 0]], [0.22, 0.17], 0)]
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5
    const c = Math.cos(a)
    const s = Math.sin(a)
    parts.push(tube(`stem${i}`, [[0, 0.35, 0], [c * 0.35, 0.95, s * 0.35 + 0.05], [c * 0.62, 1.55, s * 0.62], [c * 0.72, 1.85, s * 0.72]], [0.14, 0.11, 0.08, 0.05], 0.12))
  }
  const wood = mosaic(
    parts,
    [-1.1, -0.2, -1.1],
    [1.1, 2.2, 1.1],
    0.045,
    0.022,
    { colors: ['#7b6a58', '#675646', '#8e7d69'], tileW: 0.08, tileH: 0.06, vox: 0.035 },
    barkRegion(0.1, 0.22),
  )
  const blobs: [V3, V3][] = [
    [[0, 2.4, 0], [1.75, 1.15, 1.7]],
    [[0.95, 2.55, 0.55], [0.95, 0.85, 0.95]],
    [[-0.95, 2.4, -0.5], [0.95, 0.85, 0.95]],
    [[0.25, 3.0, -0.3], [1.1, 0.7, 1.0]],
    [[-0.35, 2.05, 1.05], [0.85, 0.75, 0.85]],
    [[0.5, 2.0, -1.0], [0.8, 0.7, 0.8]],
  ]
  const crown = core(
    blobs.map(([c, r], i) => ellipsoid(`c${i}`, c, r, 0.5)),
    [-2.4, 1.0, -2.4],
    [2.4, 4.0, 2.4],
    ['#3b5539', '#45603f', '#324a31'],
  )
  const sheet = new Sheet()
  const pal = colors('#86a57f', '#77976f', '#94ae8a', '#6b8a64', '#8aa580')
  const pale = new THREE.Color('#c9d6bf')
  shingle(crown.geometry, rand, {
    density: 21,
    out: 0.6,
    lift: [0.12, 0.45],
    tuck: 0.04,
    jitter: 0.6,
    top: 0.3,
    under: 0.6,
    lay: (b, d, s, n, r, k) => {
      const c = tint(pal, r, 0.1)
      const len = (0.4 + r() * 0.12) * k
      sheet.leaf(b, d, s, n, len, len * 0.38, 0.22, ROUND, c.clone().multiplyScalar(0.62), c, c.clone().lerp(pale, 0.3))
    },
  })
  // white trumpets in clusters over the crown, standing out of the leaves
  const calyx = new THREE.Color('#b9c79a')
  const whites = colors('#fbf8ef', '#f4f0e4', '#fffdf6')
  const throat = new THREE.Color('#f3bf2c')
  const bloom = new Sheet()
  const clusters = sampleSurface(crown.geometry, 2.6, rand).filter(({ n }) => n[1] > -0.25)
  const ax = V()
  for (const { p, n } of clusters) {
    const at = V(...p).addScaledVector(V(...n), 0.1)
    const count = 3 + Math.floor(rand() * 3)
    for (let k = 0; k < count; k++) {
      ax.set(n[0] + (rand() - 0.5) * 1.1, n[1] + 0.35 + (rand() - 0.5) * 0.8, n[2] + (rand() - 0.5) * 1.1).normalize()
      const base = at.clone().addScaledVector(ax, 0.02 + rand() * 0.04)
      base.x += (rand() - 0.5) * 0.12
      base.z += (rand() - 0.5) * 0.12
      bloom.trumpet(base, ax, 0.22 + rand() * 0.05, 0.1 + rand() * 0.025, rand() * 6.3, calyx, pick(whites, rand), throat)
    }
  }
  return built({ trunk: [wood], canopy: [crown, sheetPart(sheet)], flowers: [sheetPart(bloom, 0.22)] })
}

// ── palo verde ────────────────────────────────────────────────────────────────────────────────────────────────────

/** A zig-zag: `segs` legs of about `len`, swinging ±`zig` (rad) either side of a heading that bends slowly upward. */
function zigzag(start: THREE.Vector3, heading: THREE.Vector3, segs: number, len: number, zig: number, rise: number, rand: Rand) {
  const h = heading.clone().normalize()
  const pts = [start.clone()]
  let side = rand() < 0.5 ? 1 : -1
  for (let i = 0; i < segs; i++) {
    const w = V().crossVectors(h, UP)
    if (w.lengthSq() < 1e-4) w.set(1, 0, 0)
    w.normalize()
    const leg = h.clone().applyAxisAngle(V().crossVectors(h, w).normalize(), side * zig * (0.7 + rand() * 0.6))
    pts.push(pts[i]!.clone().addScaledVector(leg, len * (0.8 + rand() * 0.4)))
    side = -side
    h.lerp(UP, rise).normalize()
  }
  return pts
}

function paloVerde(): TreeBuilt {
  const rand = seeded(53)
  const toV3 = (p: THREE.Vector3): V3 => [p.x, p.y, p.z]
  const trunk = [V(0, -0.15, 0), V(0.12, 0.55, 0.03), V(-0.04, 1.15, 0.06)]
  const parts: Part[] = [tube('trunk', trunk.map(toV3), [0.18, 0.15, 0.13], 0)]
  /** where twigs sprout: a point and the branch's heading there */
  const sprouts: { p: THREE.Vector3; h: THREE.Vector3 }[] = []
  const top = trunk[2]!
  // four limbs spreading wide and a leader up the middle (the last), so the crown is a broad, open dome
  const LIMBS = 5
  for (let i = 0; i < LIMBS; i++) {
    const leader = i === LIMBS - 1
    const az = (i / (LIMBS - 1)) * Math.PI * 2 + 0.3 + rand() * 0.5
    const el = leader ? 0.3 : 0.85 + rand() * 0.2
    const heading = V(Math.sin(el) * Math.cos(az), Math.cos(el), Math.sin(el) * Math.sin(az))
    const limb = zigzag(top, heading, 4, leader ? 0.7 : 0.8, 0.45, 0.03, rand)
    parts.push(tube(`limb${i}`, limb.map(toV3), [0.1, 0.088, 0.075, 0.064, 0.054], 0.07))
    sprouts.push({ p: limb[4]!, h: heading.clone() }, { p: limb[3]!, h: heading.clone() })
    for (let j = 1; j <= 3; j++) {
      const bh = heading
        .clone()
        .applyAxisAngle(UP, (j % 2 ? 1 : -1) * (0.6 + rand() * 0.5))
        .lerp(UP, 0.4)
        .normalize()
      const sub = zigzag(limb[j]!, bh, j === 3 ? 2 : 3, 0.62, 0.5, 0.08, rand)
      parts.push(tube(`sub${i}-${j}`, sub.map(toV3), sub.map((_, k) => lerp(0.06, 0.048, k / (sub.length - 1))), 0.05))
      for (let k = 1; k < sub.length; k++) sprouts.push({ p: sub[k]!, h: bh })
    }
  }
  const wood = mosaic(
    parts,
    [-3.4, -0.2, -3.4],
    [3.4, 4.8, 3.4],
    0.055,
    0.05,
    { colors: ['#79a052', '#658d45', '#93b865'], tileW: 0.07, tileH: 0.055, vox: 0.04 },
    barkRegion(0.12, 0.2),
  )
  // green wire twigs off every sprout, each tipped with die-cut sprigs of tiny leaflets and a haze of yellow flowers
  const sheet = new Sheet()
  const bloom = new Sheet()
  // the wire twigs are wood (they stay when the leaves go)
  const wires = new Sheet()
  const twigC = colors('#7fa655', '#8bb35c')
  const leafC = colors('#b3d160', '#c2dc70', '#a4c658', '#cde285')
  const tipC = new THREE.Color('#dfe98a')
  const petals = colors('#ffdc2a', '#ffe23e', '#ffea5c', '#ffd414')
  const eye = new THREE.Color('#ffbe10')
  const nrm = V()
  for (const { p, h } of sprouts) {
    const count = 2 + Math.floor(rand() * 2)
    for (let t = 0; t < count; t++) {
      const th = h
        .clone()
        .applyAxisAngle(UP, (rand() - 0.5) * 2.6)
        .add(V(0, 0.45 + rand() * 0.5, 0))
        .normalize()
      const tw = zigzag(p, th, 2, 0.26, 0.5, 0.1, rand)
      const tc = pick(twigC, rand)
      wires.twig(tw[0]!, tw[1]!, 0.026, 0.018, tc, tc)
      wires.twig(tw[1]!, tw[2]!, 0.018, 0.01, tc, tc)
      // sprigs: pinnate cuts of tiny leaflets fanning off the twig's joint and tip
      const sprigs = 2
      for (let k = 0; k < sprigs; k++) {
        const from = k === 0 ? tw[1]! : tw[2]!
        const d = th
          .clone()
          .applyAxisAngle(UP, (rand() - 0.5) * 2.4)
          .add(V(0, (rand() - 0.75) * 0.9, 0))
          .normalize()
        const sd = V().crossVectors(d, UP)
        if (sd.lengthSq() < 1e-4) sd.set(1, 0, 0)
        sd.normalize()
        const sn = V().crossVectors(sd, d).normalize()
        const c = tint(leafC, rand)
        const len = 0.36 + rand() * 0.16
        sheet.spray(from, d, sd, sn, len, 0.1, 0.12, 4, c.clone().multiplyScalar(0.75), c, c.clone().lerp(tipC, 0.4))
      }
      // flowers: a loose cluster round the twig's outer half
      const flowers = 3 + Math.floor(rand() * 3)
      for (let f = 0; f < flowers; f++) {
        const at = tw[1]!.clone().lerp(tw[2]!, rand())
        nrm.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize()
        at.addScaledVector(nrm, 0.05 + rand() * 0.12)
        nrm.add(V(0, 1.4, 0)).add(V(at.x, 0, at.z).normalize().multiplyScalar(0.5)).normalize()
        bloom.flower(at, nrm, 0.095 + rand() * 0.03, rand() * 6.3, eye, pick(petals, rand))
      }
    }
  }
  return built({ trunk: [wood, sheetPart(wires)], canopy: [sheetPart(sheet)], flowers: [sheetPart(bloom, 0.28)] })
}

const BUILD: Record<TreeKind, () => TreeBuilt> = { sabino, encino, anacahuita, paloVerde }

export default {
  name: 'Hojas troqueladas',
  blurb: 'Hundreds of die-cut paper leaves, each folded down its midrib, shingled like scales over a dark tile-mosaic core; tile-mosaic bark.',
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
