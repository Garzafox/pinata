// PROTOTYPE — garden trees, variant A: "Flecos de crepé". A tile-mosaic SDF trunk whose limbs you can see, each limb
// ending in a CLUMP covered in rows of cut crepe fringe glued round it from the top down, each row hanging over the one
// below like a piñata's ruffles; the clumps sit apart, so the limbs, their forks and the trunk show between them, and
// each clump's dark core only shows through the gaps in its own fringe. The fringe's length, width, density and fall,
// and how the limbs grow, make each kind:
//   sabino       a fluted, buttressed trunk and a leader, long limbs arching out and down round it in a spiral, each
//                dropping a clump of long blue-green curtains: a tall drooping column
//   encino       a stout gnarled trunk splitting low into thick crooked limbs, each carrying a clump of short dense
//                dark-green ruffles: a broad spreading dome of seven
//   anacahuita   a short trunk forking into four stems, four soft grey-green clumps in a small round crown, dotted with
//                white paper trumpets
//   palo verde   no crown at all: sparse yellow-green fringe glued along green zig-zag twigs, with yellow tufts
import * as THREE from 'three'
import { type Field, type Part, type V3, ellipsoid, gradient, tube } from '../../paper/sdf'
import type { TreeBuilt, TreeKind, TreePart, TreeVariant } from '../types'
import { type Blob, FringeBuilder, type Mesh, type SkirtLook, cell, cores, fastField, fluted, papered, rng, skirts, trumpet, tris, tuft } from './a/kit'

/** the meshes, each tagged with what it is (for the animations): trunk and limbs, canopy (cores and fringe), flowers */
const built = (parts: Partial<Record<TreePart, Mesh[]>>): TreeBuilt => {
  const meshes = (['trunk', 'canopy', 'flowers'] as const).flatMap((part) => (parts[part] ?? []).map((m) => ({ ...m, part })))
  return { meshes, triangles: meshes.reduce((n, m) => n + tris(m.geometry), 0) }
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** the box round some blobs, padded */
function boxOf(blobs: Blob[], pad: number): [V3, V3] {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const b of blobs)
    for (let a = 0; a < 3; a++) {
      min[a] = Math.min(min[a]!, b.c[a]! - b.r[a]! - pad)
      max[a] = Math.max(max[a]!, b.c[a]! + b.r[a]! + pad)
    }
  return [min, max]
}

/**
 * A clump: its main blob and `n` smaller lobes pushed out round its sides and hanging below it, so its underside is
 * lumpy, never a flat cap. `away` (unit, horizontal) biases the lobes outward, away from the trunk.
 */
function clump(c: V3, r: V3, n: number, rand: () => number, away: V3 = [0, 0, 0], drop = 0.35): Blob[] {
  const out: Blob[] = [{ c, r }]
  const a0 = rand() * Math.PI * 2
  for (let j = 0; j < n; j++) {
    const a = a0 + (j / n) * Math.PI * 2 + (rand() - 0.5) * 0.8
    const s = 0.55 + rand() * 0.15
    const dx = Math.cos(a) * 0.5 + away[0] * 0.35
    const dz = Math.sin(a) * 0.5 + away[2] * 0.35
    out.push({
      c: [c[0] + dx * r[0], c[1] - r[1] * (drop * 0.4 + rand() * drop), c[2] + dz * r[2]],
      r: [r[0] * s, r[1] * (s + 0.1), r[2] * s],
    })
  }
  return out
}

/**
 * The canopy: the clumps' blended field (for rooting the fringe), their dark cores and their fringe, all one mesh.
 * Strands on a clump's inner side (facing the trunk, seen only through the gaps) are thinned to `inner`.
 */
function canopy(blobs: Blob[], k: number, dark: string, look: SkirtLook, rand: () => number, inner = 0.55, roots?: V3[]) {
  const [min, max] = boxOf(blobs, 0.5)
  const f: Field = fastField(blobs.map((b, i) => ellipsoid(`c${i}`, b.c, b.r, k)), min, max, 0.5, 0.5)
  const fb = new FringeBuilder()
  cores(fb, blobs, new THREE.Color(dark))
  const keep = (p: V3, n: V3) => {
    // n · (the way out from the trunk's axis): < 0 faces in
    const h = Math.hypot(p[0], p[2]) || 1
    const out = (n[0] * p[0] + n[2] * p[2]) / h
    return out > -0.35 || rand() < inner
  }
  skirts(fb, blobs, f, { ...look, keep: look.keep ?? keep }, rand, roots)
  return { mesh: fb.build(), f }
}

// ── sabino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function sabino(): TreeBuilt {
  const rand = rng(11)
  const parts: Part[] = [
    fluted('trunk', [0, -0.3, 0], [0.12, 4.4, 0.06], 0.56, 0.36, 8, 0.17, 0.95, 0),
    // the leader, up through the column
    tube('leader', [[0.12, 4.2, 0.06], [0.2, 5.8, 0.1], [0.05, 7.2, 0], [0, 8.1, 0.02]], [0.3, 0.21, 0.14, 0.08], 0.3),
  ]
  const blobs: Blob[] = []
  // limbs in a spiral up the column: out and up, then arching over and down into a hanging clump; widest through the
  // middle of the column
  const reach = (y: number) => 1.25 + 0.75 * Math.sin(Math.min(1, Math.max(0, (y - 2.2) / 5.6)) * Math.PI) ** 0.7
  let az = 0.7
  for (let y = 2.8; y < 7.6; y += 0.5) {
    az += 2.399963
    const d: V3 = [Math.cos(az), 0, Math.sin(az)]
    const L = reach(y) * (0.92 + rand() * 0.16)
    const s: V3 = [0.1 + d[0] * 0.15, y, 0.05 + d[2] * 0.15]
    const end = add(s, [d[0] * L, 0.15, d[2] * L])
    const r0 = 0.17 - (y - 2.8) * 0.012
    parts.push(
      tube('limb', [s, add(s, [d[0] * L * 0.35, 0.5, d[2] * L * 0.35]), add(s, [d[0] * L * 0.72, 0.55, d[2] * L * 0.72]), end], [r0, r0 * 0.75, r0 * 0.6, r0 * 0.45], 0.2),
    )
    // the clump hangs from the limb's end: the limb dives into its top
    const sz = 0.82 + 0.22 * (reach(y) - 1.25) / 0.75 + rand() * 0.1
    blobs.push(...clump(add(end, [d[0] * 0.1, -0.3, d[2] * 0.1]), [0.68 * sz, 0.78 * sz, 0.68 * sz], 1, rand, d, 0.8))
  }
  // the crown's top, on the leader
  blobs.push(...clump([0.02, 8.05, 0.02], [0.72, 0.62, 0.72], 2, rand, [0, 0, 0], 0.5))
  const f = fastField(parts, [-2.6, -0.1, -2.6], [2.6, 8.6, 2.6])
  const trunk = papered(f, {
    min: [-2.4, -0.05, -2.4],
    max: [2.4, 8.4, 2.4],
    h: 0.075,
    error: 0.06,
    normalW: 0.8,
    vox: 0.06,
    colors: ['#7b4a32', '#94603f', '#5e3826', '#a8744c'],
    regionOf: ([x, y, z]) => {
      // fibrous bark: long vertical strips, round the trunk; the limbs mottled
      const a = Math.atan2(z, x)
      if (Math.hypot(x, z) > 0.62 && y > 2.6) return cell(Math.floor(x / 0.25), Math.floor(y / 0.25), Math.floor(z / 0.25)) < 0.6 ? 0 : 2
      const strip = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 18)
      const v = cell(strip, Math.floor(y / 1.6 + strip * 0.37), 3)
      return v < 0.45 ? 0 : v < 0.78 ? 1 : v < 0.93 ? 2 : 3
    },
    tileW: 0.13,
    tileH: 0.1,
  })
  const c = canopy(blobs, 0.25, '#20413c', {
    rowGap: 0.44,
    wid: 0.16,
    spacing: 1.18,
    len: [0.8, 1.2],
    lift: [0.02, 0.18],
    droop: 0.95,
    skip: 0,
    rolls: ['#6aa596', '#57928a', '#7cb6a4', '#4c857e'],
    root: 0.5,
    tipB: 1.12,
    shadeY: [2.5, 9],
    hugY: 0.35,
    topStiff: 0.1,
  }, rand, 0.5)
  return built({ trunk: [trunk.mesh], canopy: [c.mesh] })
}

// ── encino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function encino(): TreeBuilt {
  const rand = rng(23)
  const parts: Part[] = [
    tube('trunk', [[0, -0.3, 0], [0.1, 0.6, 0.06], [-0.04, 1.2, -0.05], [0.06, 1.55, 0.02]], [0.55, 0.46, 0.42, 0.4], 0),
    ...[0.4, 1.9, 3.3, 4.6, 5.6].map((a, i) =>
      tube('root', [[0, 0.35, 0], [Math.cos(a) * 0.75, 0.02, Math.sin(a) * 0.75]], [0.26 + (i % 2) * 0.05, 0.07], 0.25),
    ),
  ]
  const blobs: Blob[] = []
  // the clumps: a ring of five at different heights, low and wide, and two higher over the middle, a broad lumpy dome
  // open between them; [azimuth, out, height, size]
  const spots: [number, number, number, number][] = [
    [0.35, 2.2, 3.75, 0.98],
    [1.6, 2.5, 4.4, 0.95],
    [2.85, 2.2, 3.95, 1.0],
    [4.1, 2.5, 4.55, 0.94],
    [5.3, 2.25, 4.1, 0.97],
    [1.0, 0.85, 5.05, 0.92],
    [3.9, 0.95, 4.85, 0.9],
  ]
  const centres = spots.map(([a, d, y, r]) => {
    const u: V3 = [Math.cos(a), 0, Math.sin(a)]
    const c: V3 = [u[0] * d, y, u[2] * d]
    blobs.push(...clump(c, d > 1.5 ? [r * 1.05, r * 0.74, r] : [r * 1.05, r * 0.7, r], 2, rand, u, d > 1.5 ? 0.6 : 0.45))
    return { c, u }
  })
  // the trunk splits low in three crooked limbs; each forks again at its knee into the clumps it carries, and every
  // branch sends a twig off into its clump's far lobe
  const fork: V3 = [0.06, 1.45, 0.02]
  for (const group of [[0, 1, 5], [2, 3], [4, 6]]) {
    // the knee: out toward its clumps' middle, a little aside
    const m = group.reduce<V3>((s, i) => add(s, centres[i]!.u), [0, 0, 0])
    const ml = Math.hypot(m[0], m[2]) || 1
    const w: V3 = [m[0] / ml, 0, m[2] / ml]
    const knee: V3 = [w[0] * 1.05 + w[2] * 0.2, 2.55 + rand() * 0.2, w[2] * 1.05 - w[0] * 0.2]
    parts.push(tube('limb', [add(fork, [w[0] * 0.1, 0, w[2] * 0.1]), add(lerp(fork, knee, 0.5), [-w[2] * 0.15, -0.05, w[0] * 0.15]), knee], [0.3, 0.26, 0.22], 0.26))
    for (const i of group) {
      const { c, u } = centres[i]!
      const end = add(c, [-u[0] * 0.2, -0.3, -u[2] * 0.2])
      const crook: V3 = add(lerp(knee, end, 0.5), [(rand() - 0.5) * 0.4, -0.15, (rand() - 0.5) * 0.4])
      parts.push(tube('bough', [knee, crook, end], [0.18, 0.13, 0.09], 0.14))
      const side = (i % 2 ? 1 : -1) * 0.35
      parts.push(tube('twig', [crook, lerp(crook, c, 0.5), add(c, [u[0] * 0.5 + u[2] * side, -0.15, u[2] * 0.5 - u[0] * side])], [0.08, 0.06, 0.045], 0.08))
    }
  }
  const f = fastField(parts, [-3.4, -0.4, -3.4], [3.4, 5.4, 3.4])
  const trunk = papered(f, {
    min: [-3.2, -0.05, -3.2],
    max: [3.2, 5.0, 3.2],
    h: 0.07,
    error: 0.05,
    normalW: 0.8,
    vox: 0.05,
    colors: ['#5a4535', '#6d5643', '#43342a', '#7c6450'],
    regionOf: ([x, y, z]) => {
      // blocky oak bark: plates in rows round the trunk, split by dark furrows
      const a = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 14)
      const row = Math.floor(y / 0.42 + (a % 2) * 0.5)
      const v = cell(a, row, 7)
      return v < 0.16 ? 2 : v < 0.6 ? 0 : v < 0.9 ? 1 : 3
    },
    tileW: 0.1,
    tileH: 0.075,
  })
  const c = canopy(blobs, 0.2, '#1a351b', {
    rowGap: 0.3,
    wid: 0.15,
    spacing: 1.08,
    len: [0.32, 0.46],
    lift: [0.25, 0.55],
    droop: 0.35,
    skip: 0,
    rolls: ['#2f6a30', '#3c7a36', '#275a2a', '#4a8a3c'],
    root: 0.45,
    tipB: 1.15,
    shadeY: [3.0, 6],
    segs: 1,
  }, rand, 0.3)
  return built({ trunk: [trunk.mesh], canopy: [c.mesh] })
}

// ── anacahuita ─────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): TreeBuilt {
  const rand = rng(37)
  const parts: Part[] = [tube('trunk', [[0, -0.3, 0], [0.04, 0.3, 0.02], [0.02, 0.7, 0]], [0.2, 0.17, 0.15], 0)]
  const blobs: Blob[] = []
  // three clumps round the crown and one on top, each on its own stem from the fork
  const spots: [number, number, number, number][] = [
    // azimuth, out, height, size
    [0.5, 1.2, 2.3, 0.72],
    [2.6, 1.15, 2.5, 0.7],
    [4.4, 1.25, 2.2, 0.72],
    [3.5, 0.2, 3.25, 0.68],
  ]
  for (const [a, out, y, s] of spots) {
    const u: V3 = [Math.cos(a), 0, Math.sin(a)]
    const c: V3 = [u[0] * out, y, u[2] * out]
    blobs.push(...clump(c, [s, s * 0.8, s * 0.95], 2, rand, u, 0.4))
    const end = add(c, [0, -0.2, 0])
    const kneeA = a + 0.35
    parts.push(
      tube('stem', [[0.02, 0.6, 0], [u[0] * out * 0.4, 1.25, u[2] * out * 0.4], [u[0] * out * 0.75 + Math.cos(kneeA) * 0.08, 1.8 + (y - 2.2) * 0.5, u[2] * out * 0.75 + Math.sin(kneeA) * 0.08], end], [0.12, 0.1, 0.08, 0.06], 0.12),
    )
  }
  const f = fastField(parts, [-1.6, -0.4, -1.6], [1.6, 3.2, 1.6])
  const trunk = papered(f, {
    min: [-1.4, -0.05, -1.4],
    max: [1.4, 3.1, 1.4],
    h: 0.035,
    error: 0.025,
    vox: 0.035,
    colors: ['#7b6f63', '#8d8173', '#625850'],
    regionOf: ([x, y, z]) => {
      const v = cell(Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 6), Math.floor(y / 0.3), 5)
      return v < 0.55 ? 0 : v < 0.85 ? 1 : 2
    },
    tileW: 0.06,
    tileH: 0.045,
  })
  const roots: V3[] = []
  const c = canopy(blobs, 0.18, '#43523e', {
    rowGap: 0.24,
    wid: 0.17,
    spacing: 1.04,
    len: [0.34, 0.5],
    lift: [0.25, 0.7],
    droop: 0.5,
    twist: 1.4,
    skip: 0,
    rolls: ['#98ab8d', '#869a7d', '#a8b99b', '#7a8f71'],
    root: 0.5,
    tipB: 1.12,
    shadeY: [1.4, 4],
    hugY: 0.3,
  }, rand, 0.5, roots)
  // white trumpets with yellow throats, in little clusters over the clumps' tops
  const white = new THREE.Color('#fbf8ef')
  const throat = new THREE.Color('#f4c63a')
  const up = roots.filter((p) => gradient(c.f, ...p, 0.02)[1] > 0.1)
  const blooms = new FringeBuilder()
  for (let i = 0; i < 20; i++) {
    const p0 = up[Math.floor(rand() * up.length)]!
    const out = new THREE.Vector3(...gradient(c.f, ...p0, 0.02))
    const k = 3 + Math.floor(rand() * 3)
    for (let j = 0; j < k; j++) {
      const jit = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.28)
      const p = new THREE.Vector3(...p0).add(jit)
      // out through the fringe
      p.addScaledVector(out, 0.1 + rand() * 0.05)
      const dir = out.clone().multiplyScalar(0.9).add(new THREE.Vector3(0, 0.35, 0)).add(jit.clone().multiplyScalar(2))
      trumpet(blooms, p, dir, 0.15 + rand() * 0.04, rand() * 6.28, throat, white)
    }
  }
  return built({ trunk: [trunk.mesh], canopy: [c.mesh], flowers: [blooms.build()] })
}

// ── palo verde ─────────────────────────────────────────────────────────────────────────────────────────────────────

function paloVerde(): TreeBuilt {
  const rand = rng(53)
  const parts: Part[] = [tube('trunk', [[0, -0.3, 0], [0.06, 0.4, 0.03], [-0.03, 0.9, 0]], [0.2, 0.18, 0.16], 0)]
  const twigs: { pts: THREE.Vector3[]; r: number }[] = []
  // zig-zag branches: each is three legs, alternately kinked left and right, forking in two at its end
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const d = dir.clone().normalize()
    const side = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0))
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
    side.normalize()
    const pts = [from.clone()]
    let p = from.clone()
    for (let i = 0; i < 3; i++) {
      const zig = (i % 2 ? -1 : 1) * (0.35 + rand() * 0.15)
      const leg = d.clone().addScaledVector(side, zig).normalize()
      p = p.clone().addScaledVector(leg, len / 3)
      pts.push(p)
    }
    if (r >= 0.05) parts.push(tube('limb', pts.map((q) => q.toArray() as V3), [r, r * 0.9, r * 0.8, r * 0.7], 0.06))
    else twigs.push({ pts, r })
    if (depth > 0) {
      const base = d.clone().add(new THREE.Vector3(0, 0.25, 0)).normalize()
      const roll = rand() * Math.PI
      for (const s of [-1, 1]) {
        // fork in a plane rolled at random about the branch, each child swung ~35° off it
        const axis = side.clone().applyAxisAngle(d, roll)
        const nd = base.clone().applyAxisAngle(axis, s * (0.55 + rand() * 0.25))
        // the crown spreads out: the outer branches lean out and level off
        nd.y *= depth <= 1 ? 0.5 : 0.8
        grow(p, nd, len * 0.74, r * 0.64, depth - 1)
      }
    }
  }
  const top = new THREE.Vector3(-0.03, 0.9, 0)
  ;[0.3, 2.4, 4.3].forEach((a, i) =>
    grow(top, new THREE.Vector3(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55), 1.95 - i * 0.12, 0.14, 4),
  )
  const f = fastField(parts, [-3.5, -0.4, -3.5], [3.5, 4.7, 3.5], 0.3, 0.3)
  const trunk = papered(f, {
    min: [-3.3, -0.05, -3.3],
    max: [3.3, 4.5, 3.3],
    h: 0.042,
    error: 0.05,
    normalW: 0.8,
    vox: 0.04,
    colors: ['#7fae4a', '#6c9a3f', '#95c25a', '#5e8a38'],
    regionOf: ([x, y, z]) => {
      // smooth green bark, with a few paler patches
      const v = cell(Math.floor(x / 0.25), Math.floor(y / 0.35), Math.floor(z / 0.25))
      return v < 0.6 ? 0 : v < 0.85 ? 1 : v < 0.95 ? 2 : 3
    },
    tileW: 0.055,
    tileH: 0.042,
  })
  const fb = new FringeBuilder()
  // the twigs are wood, the yellow tufts flowers: each its own mesh
  const twigsB = new FringeBuilder()
  const blooms = new FringeBuilder()
  const green = new THREE.Color('#79a843')
  const leaf = ['#a8c35a', '#95b54e', '#b9cf6c', '#86a646'].map((c) => new THREE.Color(c))
  const yellow = ['#ffd21f', '#f7bd12', '#ffe14d'].map((c) => new THREE.Color(c))
  for (const t of twigs) {
    twigsB.twig(t.pts, t.r, t.r * 0.55, green, 3)
    // a sparse garland of tiny fringe along the twig, and yellow tufts
    for (let i = 0; i < t.pts.length - 1; i++) {
      const a = t.pts[i]!
      const b = t.pts[i + 1]!
      const L = a.distanceTo(b)
      const n = Math.round(L / 0.07)
      for (let j = 0; j < n; j++) {
        if (rand() < 0.45) continue
        const p = a.clone().lerp(b, (j + rand()) / n)
        const ang = rand() * Math.PI * 2
        const nn: V3 = [Math.cos(ang), 0.5 + rand() * 0.5, Math.sin(ang)]
        fb.strand({
          p: p.toArray() as V3,
          n: nn,
          len: 0.26 + rand() * 0.16,
          wid: 0.06,
          lift: 0.2,
          droop: 0.8,
          color: leaf[Math.floor(rand() * leaf.length)]!.clone().multiplyScalar(0.9 + rand() * 0.2),
          root: 0.6,
          tipB: 1.12,
          twist: (rand() - 0.5) * 1.2,
          segs: 1,
        })
      }
      if (rand() < 0.35) {
        const q = a.clone().lerp(b, 0.3 + rand() * 0.5)
        tuft(blooms, [q.x, q.y + 0.05, q.z], 0.14, 6, yellow, rand)
      }
    }
    const end = t.pts[t.pts.length - 1]!
    tuft(blooms, [end.x, end.y + 0.04, end.z], 0.17, 8, yellow, rand)
  }
  return built({ trunk: [trunk.mesh, twigsB.build()], canopy: [fb.build()], flowers: [blooms.build()] })
}

const BUILD: Record<TreeKind, () => TreeBuilt> = { sabino, encino, anacahuita, paloVerde }

export default {
  name: 'Flecos de crepé',
  blurb: 'Tile-mosaic trunks and limbs, each limb ending in a clump covered in rows of hanging crepe fringe, glued top-down like piñata ruffles.',
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
