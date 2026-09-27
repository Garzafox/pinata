// PROTOTYPE — garden trees, variant D: die-cut paper leaves. Each crown is several separate clumps, each at the end of a
// real limb, with gaps between them where the tile-mosaic limbs and forks show. A clump is a dark tile-mosaic core (a
// main lobe and two smaller ones, so no two undersides are alike) shingled with real leaf silhouettes cut from paper,
// each folded a little down its midrib, like scales (all pointing down and out from the clump's centre), so the core
// shows only in the gaps and underneath, where the limb goes in. Each kind has its own cut: the sabino's drooping needle
// sprays, the encino's small dark ovals, the anacahuita's big soft grey-green leaves with white paper trumpets, and the
// palo verde's leaflets on green wire twigs in a haze of yellow stars. Leaves, sprays, twigs and flowers are one merged,
// vertex-coloured mesh per tree.
import * as THREE from 'three'
import { type Part, type V3, tube } from '../../paper/sdf'
import { sampleSurface, seeded } from '../../paper/flaps'
import type { TreeBuilt, TreeKind, TreePart, TreeVariant } from '../types'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DEEP, cell, mosaic, mosaicGroups, papered, type Mosaic } from './d/mosaic'
import { type Cut, Sheet, bloomMaterial, paperMaterial } from './d/sheet'

type Rand = () => number
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)
const DOWN = V(0, -1, 0)
const TAU = Math.PI * 2
const colors = (...hexes: string[]) => hexes.map((h) => new THREE.Color(h))
const pick = <T,>(xs: T[], r: Rand) => xs[Math.floor(r() * xs.length)]!
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** a palette colour, its value nudged ±`spread` */
const tint = (xs: THREE.Color[], r: Rand, spread = 0.12) => pick(xs, r).clone().multiplyScalar(1 - spread + r() * spread * 2)
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
/** a point `r` out from the axis at azimuth `az`, height y */
const polar = (az: number, r: number, y: number): V3 => [Math.cos(az) * r, y, Math.sin(az) * r]
/** a random nudge, up to `k` each way */
const jig = (k: number, r: Rand): V3 => [(r() - 0.5) * 2 * k, (r() - 0.5) * 2 * k, (r() - 0.5) * 2 * k]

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

// ── clumps ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** one clump of foliage: its centre and radii (m) */
interface Clump {
  c: V3
  r: V3
}

/** a lobe of a clump: its centre (from the clump's) and radii */
interface Lobe {
  o: V3
  r: V3
}

/**
 * A clump's lobes: the main one, a smaller one sagging below it to one side (so the underside is never a flat cap), and
 * one riding up on the other side.
 */
function lobesOf({ r }: Clump, rand: Rand): Lobe[] {
  const a = rand() * TAU
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  return [
    { o: [0, 0, 0], r },
    { o: [ca * r[0] * 0.4, -r[1] * 0.6, sa * r[2] * 0.4], r: scale(r, 0.56) },
    { o: [-ca * r[0] * 0.38, r[1] * 0.28, -sa * r[2] * 0.38], r: scale(r, 0.6) },
  ]
}

/** how far out along the unit ray u (from the clump's centre) the lobe's far side is (0 if the ray misses it) */
function reach(u: THREE.Vector3, { o, r }: Lobe) {
  const ux = u.x / r[0]
  const uy = u.y / r[1]
  const uz = u.z / r[2]
  const ox = o[0] / r[0]
  const oy = o[1] / r[1]
  const oz = o[2] / r[2]
  const a = ux * ux + uy * uy + uz * uz
  const b = -2 * (ux * ox + uy * oy + uz * oz)
  const c = ox * ox + oy * oy + oz * oz - 1
  const disc = b * b - 4 * a * c
  return disc < 0 ? 0 : Math.max(0, (-b + Math.sqrt(disc)) / (2 * a))
}

/** a smooth maximum (blend width k) */
const smax = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.max(a, b) + h * h * k * 0.25
}

/** the sphere every core is pushed out from: 42 points, 80 faces */
let ico: THREE.BufferGeometry | null = null

/**
 * The clumps' dark cores, one mesh: each a sphere pushed out to its lobes (and crumpled a little), so they're separate,
 * and cheap (no field to mesh).
 */
function cores(clumps: Clump[], rand: Rand, greens: string[]): Mosaic {
  ico ??= mergeVertices(new THREE.IcosahedronGeometry(1, 1).deleteAttribute('normal').deleteAttribute('uv'))
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  const u = V()
  const geos = clumps.map((cl) => {
    const g = ico!.clone()
    const pos = g.attributes.position as THREE.BufferAttribute
    const lobes = lobesOf(cl, rand)
    for (let i = 0; i < pos.count; i++) {
      u.fromBufferAttribute(pos, i).normalize()
      let d = reach(u, lobes[0]!)
      for (let k = 1; k < lobes.length; k++) d = smax(d, reach(u, lobes[k]!), 0.25)
      d *= 0.96 + rand() * 0.08
      pos.setXYZ(i, cl.c[0] + u.x * d, cl.c[1] + u.y * d, cl.c[2] + u.z * d)
    }
    g.computeVertexNormals()
    g.computeBoundingBox()
    const { min: a, max: b } = g.boundingBox!
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k]!, a.getComponent(k) - 0.1)
      max[k] = Math.max(max[k]!, b.getComponent(k) + 0.1)
    }
    return g
  })
  const geometry = mergeGeometries(geos)!
  for (const g of geos) g.dispose()
  return papered(geometry, min, max, { colors: greens, tileW: 0.12, tileH: 0.09, vox: 0.1 }, coreRegion, DEEP)
}

/** the centre of the clump nearest p (the leaves there point out from it) */
const nearest = (clumps: Clump[]) => (p: THREE.Vector3, out: THREE.Vector3) => {
  let best = clumps[0]!
  let bd = Infinity
  for (const cl of clumps) {
    const d = (p.x - cl.c[0]) ** 2 / cl.r[0] ** 2 + (p.y - cl.c[1]) ** 2 / cl.r[1] ** 2 + (p.z - cl.c[2]) ** 2 / cl.r[2] ** 2
    if (d < bd) {
      bd = d
      best = cl
    }
  }
  return out.set(...best.c)
}

/** a limb through `pts` (the inner ones knocked aside by up to `gnarl`), tapering along `radii` */
function limb(name: string, pts: V3[], radii: number[], gnarl: number, rand: Rand, k = 0.12): Part {
  return tube(
    name,
    pts.map((p, i) => (i > 0 && i < pts.length - 1 ? add(p, jig(gnarl, rand)) : p)),
    radii,
    k,
  )
}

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
  /** the share of leaves kept where the core faces straight down (the dark core shows there, round the limb) */
  under: number
  /** the share kept where it faces sideways (1 if omitted): less where long leaves hanging from above cover it anyway */
  side?: number
  /** the centre the leaves point out from, for a point on the core */
  centre: (p: THREE.Vector3, out: THREE.Vector3) => THREE.Vector3
  /** lays one leaf: stalk b, direction d, right s, face normal n, its size scale k */
  lay: (b: THREE.Vector3, d: THREE.Vector3, s: THREE.Vector3, n: THREE.Vector3, r: Rand, k: number) => void
}

/**
 * Points over a surface about evenly spaced (`density` per m²): random candidates, each kept only if none kept yet is
 * within the spacing, so the leaves cover the core without the clusters and bald patches of plain random points.
 */
function spread(geo: THREE.BufferGeometry, density: number, rand: Rand) {
  const gap = Math.sqrt(0.55 / density)
  const cells = new Map<string, V3[]>()
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`
  const out: { p: V3; n: V3 }[] = []
  for (const smp of sampleSurface(geo, density * 4, rand)) {
    const [x, y, z] = smp.p
    const i = Math.floor(x / gap)
    const j = Math.floor(y / gap)
    const k = Math.floor(z / gap)
    let clear = true
    for (let a = -1; a <= 1 && clear; a++)
      for (let b = -1; b <= 1 && clear; b++)
        for (let c = -1; c <= 1 && clear; c++)
          for (const q of cells.get(key(i + a, j + b, k + c)) ?? [])
            if ((q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2 < gap * gap) {
              clear = false
              break
            }
    if (!clear) continue
    const at = key(i, j, k)
    const list = cells.get(at)
    if (list) list.push(smp.p)
    else cells.set(at, [smp.p])
    out.push(smp)
  }
  return out
}

/** Scatters leaves over a core's surface, each pointing down and outward from its clump's centre, lifted like a scale. */
function shingle(core: THREE.BufferGeometry, rand: Rand, o: ShingleOpts) {
  const radial = V()
  const t = V()
  const c = V()
  for (const { p: pp, n: nn } of spread(core, o.density, rand)) {
    const p = V(...pp)
    const n = V(...nn)
    const side = o.side ?? 1
    if (rand() > (n.y < 0 ? lerp(side, o.under, -n.y) : lerp(side, 1, n.y))) continue
    o.centre(p, c)
    radial.set(p.x - c.x, 0, p.z - c.z)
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

/** a leaf's stalk set back up the slope a little (more on top), so it covers the point it grew from: without it the
 * top of each clump, where every leaf points away, is bald */
const back = (b: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, len: number) => b.addScaledVector(d, -len * (0.2 + 0.3 * Math.max(0, n.y)))

// ── the parts ─────────────────────────────────────────────────────────────────────────────────────────────────────

const barkRegion = (fx: number, fy: number) => (x: number, y: number, z: number) => {
  const c = cell(Math.floor(x / fx), Math.floor(y / fy), Math.floor(z / fx))
  return c < 0.5 ? 0 : c < 0.82 ? 1 : 2
}
const coreRegion = (x: number, y: number, z: number) => {
  const c = cell(Math.floor(x / 0.3), Math.floor(y / 0.3), Math.floor(z / 0.3))
  return c < 0.55 ? 0 : c < 0.85 ? 1 : 2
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
  // a fluted column up to the crown's top, flaring into buttresses at the foot
  const parts: Part[] = [tube('trunk', [[0, -0.2, 0], [0, 1.5, 0], [0.05, 3.2, 0.02], [0.1, 5.4, 0.05], [0.05, 7.9, 0]], [0.62, 0.52, 0.4, 0.27, 0.13], 0)]
  const FLUTES = 8
  for (let i = 0; i < FLUTES; i++) {
    const a = (i / FLUTES) * TAU + rand() * 0.2
    const at = (r: number, y: number, tw: number): V3 => [Math.cos(a + tw) * r, y, Math.sin(a + tw) * r]
    const flare = 1.05 + rand() * 0.3
    parts.push(tube(`flute${i}`, [at(flare, -0.15, 0), at(0.72, 0.35, 0.05), at(0.52, 1.4, 0.15), at(0.38, 2.6, 0.25), at(0.22, 3.6, 0.35)], [0.26, 0.25, 0.21, 0.17, 0.12], 0.14))
  }
  // long limbs spiralling up the column, each rising, running out and arching down at its end, where a clump hangs
  const clumps: Clump[] = []
  const N = 10
  let az = 0.4
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1)
    const y = lerp(3.0, 7.2, f)
    const reach = lerp(2.2, 1.3, f) * (0.92 + rand() * 0.16)
    az += 2.399963
    const at = (k: number, dy: number) => polar(az, reach * k, y + dy)
    const end = at(1, -0.05)
    parts.push(limb(`limb${i}`, [polar(az, 0.12, y - 0.1), at(0.4, 0.42), at(0.78, 0.36), end], [lerp(0.19, 0.15, f), 0.14, 0.11, 0.09], 0.08, rand))
    const k = lerp(1.05, 0.82, f)
    clumps.push({ c: add(end, [Math.cos(az) * 0.08, -0.45 * k, Math.sin(az) * 0.08]), r: [0.56 * k, 0.86 * k, 0.56 * k] })
  }
  // the crown's top, round the leader
  clumps.push({ c: [0.05, 8.2, 0], r: [0.58, 0.58, 0.58] })
  const wood = mosaic(
    parts,
    [-2.6, -0.2, -2.6],
    [2.6, 8.1, 2.6],
    0.09,
    0.07,
    { colors: ['#7b5641', '#5f412f', '#95705a'], tileW: 0.13, tileH: 0.1, vox: 0.065 },
    // fibrous bark: long vertical strips, round the column
    (x, y, z) => {
      const a = Math.atan2(z, x) / TAU
      const strip = Math.floor(a * 30 + cell(Math.floor(y / 0.6), 0, 0) * 0.6)
      const c = cell(strip, Math.floor(y / 0.7), 3)
      return c < 0.5 ? 0 : c < 0.8 ? 1 : 2
    },
  )
  const crown = cores(clumps, rand, ['#46796a', '#4e8272', '#3d6d5f'])
  const sheet = new Sheet()
  const pal = colors('#6f9f8e', '#5f9082', '#80b09a', '#557f73', '#8cb9a4', '#6aa296')
  const tipC = new THREE.Color('#b7d6bf')
  shingle(crown.geometry, rand, {
    density: 15,
    out: 0.35,
    lift: [0.45, 1.0],
    tuck: 0.06,
    jitter: 0.45,
    top: 0.8,
    under: 0.3,
    side: 0.75,
    centre: nearest(clumps),
    lay: (b, d, s, n, r, k) => {
      const c = tint(pal, r)
      const len = (0.78 + r() * 0.34) * k
      back(b, d, n, len)
      sheet.spray(b, d, s, n, len, len * 0.3, 0.24 + r() * 0.25, 4, c.clone().multiplyScalar(0.62), c, c.clone().lerp(tipC, 0.35))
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
    const a = (i / 5) * TAU + 0.4
    parts.push(tube(`root${i}`, [[0, 0.45, 0], [Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55], [Math.cos(a) * 0.9, -0.15, Math.sin(a) * 0.9]], [0.2, 0.14, 0.07], 0.18))
  }
  // three thick, crooked limbs spreading low and wide, each forking in two, a clump at the end of each fork; a leader
  // up the middle forking into the two clumps on top
  const clumps: Clump[] = []
  const az0 = 0.3
  for (let i = 0; i < 3; i++) {
    const az = az0 + (i / 3) * TAU + (rand() - 0.5) * 0.3
    const fork = polar(az, 1.3, 2.55)
    parts.push(limb(`limb${i}`, [[0, 1.55, 0], polar(az + 0.25, 0.55, 2.05), polar(az - 0.15, 0.98, 2.35), fork], [0.3, 0.25, 0.21, 0.18], 0.1, rand, 0.2))
    for (const side of [-1, 1]) {
      const a = az + side * (0.5 + rand() * 0.12)
      const R = 2.55 + rand() * 0.25
      const c = polar(a, R, 3.85 + (rand() - 0.5) * 0.4)
      const k = 0.9 + rand() * 0.16
      clumps.push({ c, r: [0.96 * k, 0.8 * k, 0.96 * k] })
      // the fork runs out and up into the clump from under its inner side
      parts.push(limb(`fork${i}${side}`, [fork, polar(a - side * 0.12, R * 0.62, 3.05), polar(a, R * 0.9, 3.55)], [0.16, 0.12, 0.085], 0.1, rand, 0.12))
    }
  }
  const lead = polar(az0 + 0.5, 0.2, 3.55)
  parts.push(limb('leader', [[0, 1.7, 0], [0.22, 2.6, -0.12], lead], [0.25, 0.19, 0.14], 0.08, rand, 0.2))
  for (const j of [0, 1]) {
    const a = az0 + j * Math.PI + (rand() - 0.5) * 0.3
    const c = polar(a, 1.1, 4.95 + j * 0.12)
    clumps.push({ c, r: [1.08, 0.86, 1.08] })
    parts.push(limb(`crown${j}`, [lead, polar(a, 0.55, 4.05), polar(a, 0.95, 4.45)], [0.13, 0.1, 0.075], 0.06, rand))
  }
  const wood = mosaic(
    parts,
    [-3.0, -0.25, -3.0],
    [3.0, 4.8, 3.0],
    0.08,
    0.075,
    { colors: ['#5d4a3d', '#4a3a30', '#6e5a4b'], tileW: 0.12, tileH: 0.09, vox: 0.06 },
    barkRegion(0.14, 0.32),
  )
  const crown = cores(clumps, rand, ['#15301a', '#1a3920', '#112a16'])
  const sheet = new Sheet()
  const pal = colors('#2f6d36', '#3a7c3d', '#285c2f', '#4a8b45', '#21522a', '#3f8440')
  const light = new THREE.Color('#7fb35a')
  shingle(crown.geometry, rand, {
    density: 18,
    out: 0.7,
    lift: [0.15, 0.5],
    tuck: 0.03,
    jitter: 0.6,
    top: 0.3,
    under: 0.55,
    centre: nearest(clumps),
    lay: (b, d, s, n, r, k) => {
      const c = tint(pal, r)
      const len = (0.4 + r() * 0.12) * k
      back(b, d, n, len)
      sheet.leaf(b, d, s, n, len, len * 0.36, 0.35, OVAL, c.clone().multiplyScalar(0.6), c, c.clone().lerp(light, 0.25))
    },
  })
  return built({ trunk: [wood], canopy: [crown, sheetPart(sheet)] })
}

// ── anacahuita ────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): TreeBuilt {
  const rand = seeded(37)
  // shrubby: a short foot splitting into three stems out to the side clumps, and one up the middle to the top one
  const parts: Part[] = [tube('foot', [[0, -0.15, 0], [0.03, 0.4, 0]], [0.22, 0.17], 0)]
  const clumps: Clump[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5 + (rand() - 0.5) * 0.3
    const R = 1.12 + rand() * 0.12
    const c = polar(a, R, 2.2 + (rand() - 0.5) * 0.25)
    const k = 0.92 + rand() * 0.16
    clumps.push({ c, r: [0.8 * k, 0.66 * k, 0.8 * k] })
    parts.push(limb(`stem${i}`, [[0, 0.35, 0], polar(a, 0.32, 0.95), polar(a, 0.72, 1.5), polar(a, R * 0.92, 1.95)], [0.14, 0.11, 0.08, 0.06], 0.05, rand))
  }
  const top: V3 = [0.08, 3.3, -0.05]
  clumps.push({ c: top, r: [0.82, 0.6, 0.82] })
  parts.push(limb('leader', [[0, 0.38, 0], [0.08, 1.3, -0.06], [0.02, 2.2, 0.04], add(top, [0, -0.3, 0])], [0.13, 0.1, 0.075, 0.06], 0.05, rand))
  const wood = mosaic(
    parts,
    [-1.6, -0.2, -1.6],
    [1.6, 3.1, 1.6],
    0.045,
    0.025,
    { colors: ['#7b6a58', '#675646', '#8e7d69'], tileW: 0.08, tileH: 0.06, vox: 0.04 },
    barkRegion(0.1, 0.22),
  )
  const crown = cores(clumps, rand, ['#3b5539', '#45603f', '#324a31'])
  const sheet = new Sheet()
  const pal = colors('#86a57f', '#77976f', '#94ae8a', '#6b8a64', '#8aa580')
  const pale = new THREE.Color('#c9d6bf')
  shingle(crown.geometry, rand, {
    density: 19,
    out: 0.6,
    lift: [0.12, 0.45],
    tuck: 0.04,
    jitter: 0.6,
    top: 0.3,
    under: 0.4,
    centre: nearest(clumps),
    lay: (b, d, s, n, r, k) => {
      const c = tint(pal, r, 0.1)
      const len = (0.4 + r() * 0.12) * k
      back(b, d, n, len)
      sheet.leaf(b, d, s, n, len, len * 0.38, 0.22, ROUND, c.clone().multiplyScalar(0.62), c, c.clone().lerp(pale, 0.3))
    },
  })
  // white trumpets in clusters over the clumps' upper sides, standing out of the leaves
  const calyx = new THREE.Color('#b9c79a')
  const whites = colors('#fbf8ef', '#f4f0e4', '#fffdf6')
  const throat = new THREE.Color('#f3bf2c')
  const bloom = new Sheet()
  const clusters = sampleSurface(crown.geometry, 1.5, rand).filter(({ n }) => n[1] > -0.15)
  const ax = V()
  for (const { p, n } of clusters) {
    const at = V(...p).addScaledVector(V(...n), 0.1)
    const count = 3 + Math.floor(rand() * 2)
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
  // each limb and its side branches meshed on its own (the first with the trunk)
  const groups: Part[][] = [[tube('trunk', trunk.map(toV3), [0.18, 0.15, 0.13], 0)]]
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
    if (i > 0) groups.push([])
    const parts = groups[groups.length - 1]!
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
  const wood = mosaicGroups(
    groups,
    0.06,
    0.085,
    { colors: ['#79a052', '#658d45', '#93b865'], tileW: 0.07, tileH: 0.055, vox: 0.055 },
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
    const count = rand() < 0.3 ? 3 : 2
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
      const flowers = 2 + Math.floor(rand() * 3)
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
  blurb: 'Die-cut paper leaves, each folded down its midrib, shingled like scales over separate clumps at the ends of tile-mosaic limbs.',
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
