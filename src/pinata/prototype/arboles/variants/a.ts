// PROTOTYPE — garden trees, variant A: "Flecos de crepé". The jardín tree's own idea pushed all the way: a tile-mosaic
// SDF trunk and limbs, and a canopy COVERED in rows of cut crepe fringe glued round it from the crown down, each row
// hanging over the one below like a piñata's ruffles, so the fringe is the canopy's surface and its dark papered core
// only shows through in the gaps. The fringe's length, width, density and fall make each kind:
//   sabino       long drooping blue-green curtains round a broad column, on a fluted, buttressed trunk
//   encino       short, dense dark-green ruffles on a broad lumpy dome, a stout gnarled trunk splitting into limbs
//   anacahuita   soft wide grey-green fringe on a small round crown, dotted with white paper trumpets
//   palo verde   no crown at all: sparse yellow-green fringe glued along green zig-zag twigs, with yellow tufts
import * as THREE from 'three'
import { type Part, type V3, ellipsoid, fieldOf, gradient, tube } from '../../paper/sdf'
import type { TreeBuilt, TreeKind, TreePart, TreeVariant } from '../types'
import { type Blob, FringeBuilder, type Mesh, cell, fluted, papered, rng, skirts, trumpet, tris, tuft } from './a/kit'

/** the meshes, each tagged with what it is (for the animations): trunk and limbs, canopy (core and fringe), flowers */
const built = (parts: Partial<Record<TreePart, Mesh[]>>): TreeBuilt => {
  const meshes = (['trunk', 'canopy', 'flowers'] as const).flatMap((part) => (parts[part] ?? []).map((m) => ({ ...m, part })))
  return { meshes, triangles: meshes.reduce((n, m) => n + tris(m.geometry), 0) }
}

/** a papered canopy core: the blobs blended, pulled in a little under the fringe, coarse (it barely shows) */
function core(blobs: Blob[], k: number, colors: string[], min: V3, max: V3) {
  const parts = blobs.map((b, i) => ellipsoid(`c${i}`, b.c, b.r, k))
  const f = fieldOf(parts)
  const inset = (x: number, y: number, z: number) => f(x, y, z) + 0.05
  const { mesh } = papered(inset, {
    min,
    max,
    h: 0.2,
    error: 0.08,
    vox: 0.12,
    colors,
    regionOf: (p) => (cell(Math.floor(p[0] / 0.4), Math.floor(p[1] / 0.4), Math.floor(p[2] / 0.4)) < 0.55 ? 0 : 1),
    tileW: 0.16,
    tileH: 0.12,
  })
  return { mesh, f }
}

// ── sabino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function sabino(): TreeBuilt {
  const rand = rng(11)
  const parts: Part[] = [
    fluted('trunk', [0, -0.3, 0], [0.12, 4.4, 0.06], 0.56, 0.36, 8, 0.17, 0.95, 0),
    tube('limb', [[0.1, 2.9, 0], [0.9, 3.8, 0.35], [1.35, 4.8, 0.45]], [0.24, 0.16, 0.11], 0.3),
    tube('limb', [[0.05, 3.1, 0], [-0.8, 3.9, -0.4], [-1.25, 4.9, -0.7]], [0.23, 0.15, 0.1], 0.3),
    tube('limb', [[0.08, 3.3, 0], [-0.4, 4.1, 0.85], [-0.55, 5.1, 1.3]], [0.2, 0.14, 0.1], 0.3),
    tube('limb', [[0.1, 3.5, 0.05], [0.55, 4.3, -0.9], [0.7, 5.3, -1.25]], [0.2, 0.14, 0.1], 0.3),
    tube('limb', [[0.12, 4.2, 0.06], [0.2, 5.6, 0.1], [0.1, 7.0, 0]], [0.28, 0.2, 0.12], 0.3),
  ]
  const f = fieldOf(parts)
  const trunk = papered(f, {
    // the limbs above this are deep inside the crown's core
    min: [-1.9, -0.05, -1.9],
    max: [1.9, 4.7, 1.9],
    h: 0.065,
    error: 0.04,
    vox: 0.06,
    colors: ['#7b4a32', '#94603f', '#5e3826', '#a8744c'],
    regionOf: ([x, y, z]) => {
      // fibrous bark: long vertical strips, round the trunk
      const a = Math.atan2(z, x)
      const strip = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 18)
      const v = cell(strip, Math.floor(y / 1.6 + strip * 0.37), 3)
      return v < 0.45 ? 0 : v < 0.78 ? 1 : v < 0.93 ? 2 : 3
    },
    tileW: 0.13,
    tileH: 0.1,
  })
  // the column: stacked lumpy tiers, broad and soft
  const blobs: Blob[] = [
    { c: [0.1, 4.1, 0], r: [2.25, 1.05, 2.15] },
    { c: [-0.15, 5.3, 0.1], r: [2.35, 1.1, 2.3] },
    { c: [0.15, 6.5, -0.05], r: [2.2, 1.1, 2.15] },
    { c: [0, 7.6, 0.1], r: [1.85, 1.0, 1.8] },
    { c: [0.1, 8.35, 0], r: [1.2, 0.65, 1.15] },
    // soft sprays pushing out of the column
    { c: [1.7, 5.0, 0.9], r: [0.95, 0.8, 0.95] },
    { c: [-1.7, 6.1, -0.8], r: [0.95, 0.85, 0.95] },
    { c: [-0.6, 4.6, -1.8], r: [0.95, 0.75, 0.9] },
    { c: [0.8, 6.9, 1.5], r: [0.85, 0.75, 0.85] },
  ]
  const c = core(blobs, 0.7, ['#244a44', '#2d5a50'], [-3.2, 2.7, -3.2], [3.2, 9.2, 3.2])
  const fb = new FringeBuilder()
  skirts(fb, blobs, c.f, {
    rowGap: 0.46,
    wid: 0.15,
    spacing: 1.22,
    len: [0.85, 1.25],
    lift: [0.02, 0.18],
    droop: 0.95,
    skip: 0,
    rolls: ['#6aa596', '#57928a', '#7cb6a4', '#4c857e'],
    root: 0.5,
    tipB: 1.12,
    shadeY: [3, 9],
  }, rand)
  return built({ trunk: [trunk.mesh], canopy: [c.mesh, fb.build()] })
}

// ── encino ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function encino(): TreeBuilt {
  const rand = rng(23)
  const limb = (a: number, rise: number, reach: number, r: number): Part => {
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    // out first, then up: the fork is low and wide, under the crown
    const kink = (t: number, w: number): V3 => [ca * reach * t - sa * w, 1.6 + rise * t ** 1.4, sa * reach * t + ca * w]
    return tube('limb', [[0.05, 1.35, 0], kink(0.3, 0.15), kink(0.6, -0.2), kink(1, 0.1)], [r, r * 0.8, r * 0.6, r * 0.42], 0.28)
  }
  const parts: Part[] = [
    tube('trunk', [[0, -0.3, 0], [0.1, 0.6, 0.06], [-0.04, 1.2, -0.05], [0.06, 1.6, 0.02]], [0.55, 0.46, 0.42, 0.38], 0),
    ...[0.4, 1.9, 3.3, 4.6, 5.6].map((a, i) =>
      tube('root', [[0, 0.35, 0], [Math.cos(a) * 0.75, 0.02, Math.sin(a) * 0.75]], [0.26 + (i % 2) * 0.05, 0.07], 0.25),
    ),
    limb(0.3, 2.1, 2.0, 0.28),
    limb(2.2, 2.3, 1.8, 0.26),
    limb(4.1, 2.0, 2.1, 0.27),
    limb(5.3, 2.6, 1.2, 0.23),
  ]
  const f = fieldOf(parts)
  const trunk = papered(f, {
    min: [-2.4, -0.05, -2.4],
    max: [2.4, 4.6, 2.4],
    h: 0.055,
    error: 0.035,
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
  const blobs: Blob[] = [
    { c: [0, 4.5, 0], r: [2.7, 1.25, 2.55] },
    { c: [0.3, 5.15, -0.2], r: [1.7, 0.85, 1.6] },
    { c: [2.25, 4.3, 0.6], r: [1.35, 1.0, 1.35] },
    { c: [-2.15, 4.4, 0.5], r: [1.35, 1.05, 1.4] },
    { c: [-0.5, 4.2, 2.15], r: [1.4, 0.95, 1.3] },
    { c: [0.7, 4.45, -2.15], r: [1.4, 1.0, 1.35] },
    { c: [-1.3, 5.0, -1.2], r: [1.2, 0.9, 1.2] },
    { c: [1.4, 5.0, 1.5], r: [1.1, 0.85, 1.1] },
  ]
  const c = core(blobs, 0.55, ['#1d3a1e', '#264826'], [-3.9, 2.6, -3.9], [3.9, 6.2, 3.9])
  const fb = new FringeBuilder()
  skirts(fb, blobs, c.f, {
    rowGap: 0.24,
    wid: 0.11,
    spacing: 1.05,
    len: [0.3, 0.42],
    lift: [0.25, 0.55],
    droop: 0.35,
    skip: 0,
    rolls: ['#2f6a30', '#3c7a36', '#275a2a', '#4a8a3c'],
    root: 0.45,
    tipB: 1.15,
    shadeY: [3.2, 6],
    segs: 1,
  }, rand)
  return built({ trunk: [trunk.mesh], canopy: [c.mesh, fb.build()] })
}

// ── anacahuita ─────────────────────────────────────────────────────────────────────────────────────────────────────

function anacahuita(): TreeBuilt {
  const rand = rng(37)
  const stem = (a: number, lean: number, r: number): Part => {
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    return tube('stem', [[0, 0.45, 0], [ca * lean * 0.5, 1.2, sa * lean * 0.5], [ca * lean * 0.8 + sa * 0.1, 1.9, sa * lean * 0.8 - ca * 0.1], [ca * lean, 2.6, sa * lean]], [r, r * 0.85, r * 0.7, r * 0.5], 0.12)
  }
  const parts: Part[] = [
    tube('trunk', [[0, -0.3, 0], [0.04, 0.3, 0.02], [0.02, 0.6, 0]], [0.2, 0.17, 0.15], 0),
    stem(0.5, 0.75, 0.12),
    stem(2.6, 0.7, 0.11),
    stem(4.4, 0.8, 0.12),
    stem(3.5, 0.2, 0.1),
  ]
  const f = fieldOf(parts)
  const trunk = papered(f, {
    min: [-1.2, -0.05, -1.2],
    max: [1.2, 2.9, 1.2],
    h: 0.035,
    error: 0.02,
    vox: 0.035,
    colors: ['#7b6f63', '#8d8173', '#625850'],
    regionOf: ([x, y, z]) => {
      const v = cell(Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 6), Math.floor(y / 0.3), 5)
      return v < 0.55 ? 0 : v < 0.85 ? 1 : 2
    },
    tileW: 0.06,
    tileH: 0.045,
  })
  const blobs: Blob[] = [
    { c: [0, 2.6, 0], r: [1.65, 1.1, 1.55] },
    { c: [0.2, 3.3, -0.1], r: [1.05, 0.7, 1.0] },
    { c: [1.1, 2.35, 0.55], r: [0.85, 0.8, 0.85] },
    { c: [-1.0, 2.45, -0.5], r: [0.85, 0.8, 0.85] },
    { c: [-0.35, 2.3, 1.1], r: [0.8, 0.75, 0.8] },
    { c: [0.55, 2.5, -1.05], r: [0.8, 0.75, 0.8] },
  ]
  const c = core(blobs, 0.45, ['#4a5a44', '#56674f'], [-2.3, 1.2, -2.3], [2.3, 4.2, 2.3])
  const fb = new FringeBuilder()
  const roots: V3[] = []
  skirts(fb, blobs, c.f, {
    rowGap: 0.22,
    wid: 0.16,
    spacing: 1.02,
    len: [0.34, 0.5],
    lift: [0.25, 0.7],
    droop: 0.5,
    twist: 1.4,
    skip: 0,
    rolls: ['#98ab8d', '#869a7d', '#a8b99b', '#7a8f71'],
    root: 0.5,
    tipB: 1.12,
    shadeY: [1.6, 4],
  }, rand, roots)
  // white trumpets with yellow throats, in little clusters over the crown
  const white = new THREE.Color('#fbf8ef')
  const throat = new THREE.Color('#f4c63a')
  const up = roots.filter((p) => p[1] > 2.1)
  const blooms = new FringeBuilder()
  for (let i = 0; i < 26; i++) {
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
  return built({ trunk: [trunk.mesh], canopy: [c.mesh, fb.build()], flowers: [blooms.build()] })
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
  const f = fieldOf(parts)
  const trunk = papered(f, {
    min: [-3.3, -0.05, -3.3],
    max: [3.3, 4.5, 3.3],
    h: 0.04,
    error: 0.04,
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
    twigsB.twig(t.pts, t.r, t.r * 0.55, green)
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
      if (rand() < 0.7) {
        const q = a.clone().lerp(b, 0.3 + rand() * 0.5)
        tuft(blooms, [q.x, q.y + 0.05, q.z], 0.14, 9, yellow, rand)
      }
    }
    const end = t.pts[t.pts.length - 1]!
    tuft(blooms, [end.x, end.y + 0.04, end.z], 0.15, 10, yellow, rand)
  }
  return built({ trunk: [trunk.mesh, twigsB.build()], canopy: [fb.build()], flowers: [blooms.build()] })
}

const BUILD: Record<TreeKind, () => TreeBuilt> = { sabino, encino, anacahuita, paloVerde }

export default {
  name: 'Flecos de crepé',
  blurb: 'Tile-mosaic trunks under canopies covered in rows of hanging crepe fringe, glued crown-down like piñata ruffles.',
  build: (kind) => BUILD[kind](),
} satisfies TreeVariant
